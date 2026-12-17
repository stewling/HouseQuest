'use strict';

// ============================================================================
// HouseQuest Extras API Module:
// - Shopping Staples ("Usual Shop" 1-tap presets)
// - Weekly Meal Planner + Recipe Library -> 1-Click Send to Shared Shopping List
// - Player-to-Player Card Trading & Gifting (Zero Economy Inflation)
// - Lifetime Set Binder / Pulldex (tracks every card ever pulled across 165 sets)
// - Admin Undo on Recent Chore / Quest Completions
// - Webhook Notification Settings & Test Alert (Discord / ntfy / Pushover / HA)
// - One-Click Full HouseQuest JSON Backup & Restore
// ============================================================================

const { getLevelFromXp, getHouseholdHolidays } = require('./economy');
const { getWebhookConfig, sendWebhookMessage, dispatchWebhookEvent, checkDueSoonAlerts } = require('./webhooks');
const { getHubOverviewSummary } = require('./householdHubRoutes');

const GRADE_RANK = {
  Raw: 0,
  'PSA 9': 1,
  'PSA 10': 2,
  'BGS 10 Black Label': 3,
};

function recordPulldexEntry(db, userId, catalogId, grade = 'Raw', valuePence = 0) {
  if (!userId || !catalogId) return;
  const existing = db.prepare('SELECT * FROM pulldex_entries WHERE user_id = ? AND card_id = ?').get(userId, catalogId);
  if (!existing) {
    db.prepare(`
      INSERT INTO pulldex_entries (user_id, card_id, pull_count, best_grade, best_value_pence)
      VALUES (?, ?, 1, ?, ?)
    `).run(userId, catalogId, grade || 'Raw', Number(valuePence) || 0);
  } else {
    const curRank = GRADE_RANK[existing.best_grade] ?? 0;
    const nextRank = GRADE_RANK[grade] ?? 0;
    const bestGrade = nextRank > curRank ? grade : existing.best_grade;
    const bestVal = Math.max(Number(existing.best_value_pence || 0), Number(valuePence || 0));
    db.prepare(`
      UPDATE pulldex_entries
      SET pull_count = pull_count + 1, best_grade = ?, best_value_pence = ?
      WHERE user_id = ? AND card_id = ?
    `).run(bestGrade, bestVal, userId, catalogId);
  }
}

function addIngredientsToSharedShopping(db, ingredients, addedByUserId, skipPantry = true) {
  const existingRows = db.prepare(`
    SELECT LOWER(TRIM(name)) AS k FROM shopping_items
    WHERE list_scope = 'shared' AND is_checked = 0
  `).all();
  const existingSet = new Set(existingRows.map(r => r.k));
  const pantrySet = new Set();
  if (skipPantry) {
    try {
      const pRows = db.prepare(`SELECT LOWER(TRIM(name)) AS k FROM pantry_items WHERE low_stock = 0`).all();
      for (const r of pRows) pantrySet.add(r.k);
    } catch {}
  }
  const ins = db.prepare(`
    INSERT INTO shopping_items (list_scope, owner_user_id, name, quantity, category, notes, added_by)
    VALUES ('shared', NULL, ?, ?, ?, ?, ?)
  `);

  let added = 0;
  let skipped = 0;
  let skippedPantry = 0;
  for (const ing of ingredients) {
    const name = String(ing?.name || '').trim().slice(0, 120);
    if (!name) continue;
    const key = name.toLowerCase();
    if (existingSet.has(key)) {
      skipped += 1;
      continue;
    }
    if (pantrySet.has(key)) {
      skippedPantry += 1;
      continue;
    }
    existingSet.add(key);
    const qty = String(ing?.quantity || '').trim().slice(0, 40);
    const cat = String(ing?.category || 'Groceries').trim().slice(0, 40) || 'Groceries';
    const notes = String(ing?.notes || '').trim().slice(0, 200);
    ins.run(name, qty, cat, notes, addedByUserId || null);
    added += 1;
  }
  return { added, skipped, skipped_pantry: skippedPantry };
}

function guessIngredientCategory(name) {
  const s = String(name || '').toLowerCase();
  if (/(chicken|beef|pork|lamb|steak|mince|bacon|sausage|turkey|salmon|cod|tuna|prawn|shrimp|fish|ham|duck|chorizo)/.test(s)) return 'Meat & Fish';
  if (/(milk|cheese|butter|cream|yogurt|yoghurt|egg|parmesan|cheddar|mozzarella|feta)/.test(s)) return 'Dairy & Eggs';
  if (/(onion|garlic|tomato|potato|carrot|pepper|spinach|lettuce|broccoli|mushroom|lemon|lime|apple|banana|chilli|chili|ginger|herb|coriander|parsley|basil|celery|leek|courgette|zucchini|pea|bean|cabbage|cucumber|avocado)/.test(s)) return 'Produce';
  if (/(rice|pasta|spaghetti|noodle|flour|sugar|oil|vinegar|sauce|stock|tin|can|spice|cumin|paprika|curry|salt|pepper|bread|tortilla|wrap|lentil|chickpea|coconut)/.test(s)) return 'Pantry';
  return 'Groceries';
}

function pickMealEmoji(title, srcCategory, area) {
  const t = String(title || '').toLowerCase();
  const c = String(srcCategory || '').toLowerCase();
  const a = String(area || '').toLowerCase();
  if (c === 'breakfast' || /pancake|omelette|egg|waffle/.test(t)) return '🍳';
  if (c === 'dessert' || /cake|pie|tart|brownie|pudding|cookie/.test(t)) return '🍰';
  if (c === 'pasta' || /pasta|spaghetti|lasagne|macaroni|penne|risotto/.test(t)) return '🍝';
  if (/curry|tikka|masala|korma|biryani|vindaloo/.test(t) || a === 'indian') return '🍛';
  if (/taco|burrito|fajita|enchilada|quesadilla|chili|chilli/.test(t) || a === 'mexican') return '🌮';
  if (/pizza/.test(t)) return '🍕';
  if (/burger/.test(t)) return '🍔';
  if (/soup|stew|chowder|ramen|broth/.test(t)) return '🍲';
  if (c === 'seafood' || /fish|salmon|prawn|shrimp|cod|tuna/.test(t)) return '🐟';
  if (c === 'vegetarian' || c === 'vegan' || c === 'side' || /salad/.test(t)) return '🥗';
  if (c === 'chicken') return '🍗';
  if (c === 'beef' || c === 'lamb' || c === 'pork') return '🥩';
  return '🍽️';
}

function normalizeMealDbRecipe(m) {
  if (!m || !m.idMeal) return null;
  const ingredients = [];
  for (let i = 1; i <= 20; i++) {
    const rawName = String(m[`strIngredient${i}`] || '').trim();
    if (!rawName) continue;
    const rawQty = String(m[`strMeasure${i}`] || '').trim();
    ingredients.push({
      name: rawName.slice(0, 100),
      quantity: rawQty.slice(0, 40),
      category: guessIngredientCategory(rawName),
    });
  }
  const srcCat = String(m.strCategory || '').trim();
  const area = String(m.strArea || '').trim();
  const hqCategory = srcCat === 'Breakfast' ? 'Breakfast' : srcCat === 'Dessert' ? 'Treat / Takeaway' : 'Dinner';
  const noteParts = [area, srcCat].filter(Boolean);
  return {
    external_id: String(m.idMeal),
    title: String(m.strMeal || '').trim().slice(0, 80),
    icon: pickMealEmoji(m.strMeal, srcCat, area),
    category: hqCategory,
    source_category: srcCat,
    area,
    thumb: String(m.strMealThumb || '').trim(),
    notes: noteParts.join(' • '),
    tags: String(m.strTags || '').trim().slice(0, 120),
    instructions: String(m.strInstructions || '').replace(/\r\n/g, '\n').trim().slice(0, 3000),
    ingredients,
    servings: 4,
    prep_mins: 30,
    needs_lookup: false,
  };
}

function getMondayOfIsoWeek(dateStr) {
  const base = /^\d{4}-\d{2}-\d{2}$/.test(String(dateStr || ''))
    ? new Date(`${dateStr}T00:00:00Z`)
    : new Date();
  const utcDay = (base.getUTCDay() + 6) % 7; // Mon=0..Sun=6
  const mon = new Date(Date.UTC(base.getUTCFullYear(), base.getUTCMonth(), base.getUTCDate() - utcDay));
  return mon.toISOString().slice(0, 10);
}

const BACKUP_TABLES = [
  'settings',
  'users',
  'rooms',
  'chores',
  'todos',
  'holidays',
  'shopping_items',
  'shopping_staples',
  'meal_recipes',
  'meal_plan',
  'shop_rewards',
  'reward_redemptions',
  'pack_configs',
  'volatility_configs',
  'level_milestones',
  'monthly_goal_templates',
  'monthly_goals',
  'monthly_goal_claims',
  'achievement_configs',
  'user_achievements',
  'vault_cards',
  'pulldex_entries',
  'card_trades',
  'activity_log',
  'chore_submissions',
  'activity_cheers',
  'quest_trail_months',
  'casino_history',
  'fridge_notes',
  'bin_schedules',
  'pantry_items',
  'home_vault_items',
  'bills',
  'calendar_events',
  'pets',
  'pet_care_logs',
  'pet_meds',
  'occasions',
  'occasion_gifts',
  'trip_checklists',
  'trip_checklist_items',
];

async function handleExtrasApi({
  req,
  res,
  method,
  pathname,
  urlObj,
  authUser,
  isAdmin,
  db,
  json,
  readJsonBody,
  logActivity,
  formatGbp,
  evaluateMonthlyGoals,
}) {
  // ==========================================================================
  // 1. SHOPPING STAPLES ("USUAL SHOP" 1-TAP PRESETS)
  // ==========================================================================
  if (method === 'GET' && pathname === '/api/shopping/staples') {
    const staples = db.prepare(`SELECT * FROM shopping_staples ORDER BY sort_order ASC, id ASC`).all();
    return json(res, 200, { staples });
  }

  if (method === 'POST' && pathname === '/api/shopping/staples') {
    const body = await readJsonBody(req);
    const name = String(body.name || '').trim().slice(0, 120);
    if (!name) return json(res, 400, { error: 'Staple name is required' });
    const quantity = String(body.quantity || '').trim().slice(0, 40);
    const category = String(body.category || 'Groceries').trim().slice(0, 40) || 'Groceries';
    const notes = String(body.notes || '').trim().slice(0, 200);
    const maxSort = db.prepare('SELECT COALESCE(MAX(sort_order), 0) AS m FROM shopping_staples').get().m;
    const info = db.prepare(`
      INSERT INTO shopping_staples (name, quantity, category, notes, sort_order, created_by)
      VALUES (?, ?, ?, ?, ?, ?)
    `).run(name, quantity, category, notes, maxSort + 1, authUser.id);
    return json(res, 201, { id: Number(info.lastInsertRowid) });
  }

  const stapleAddMatch = pathname.match(/^\/api\/shopping\/staples\/(\d+)\/add$/);
  if (stapleAddMatch && method === 'POST') {
    const staple = db.prepare('SELECT * FROM shopping_staples WHERE id = ?').get(Number(stapleAddMatch[1]));
    if (!staple) return json(res, 404, { error: 'Staple not found' });
    const body = await readJsonBody(req);
    const scope = body.list_scope === 'private' && authUser.role !== 'household' ? 'private' : 'shared';
    const ownerId = scope === 'private' ? authUser.id : null;
    const existing = scope === 'shared'
      ? db.prepare(`SELECT id FROM shopping_items WHERE list_scope = 'shared' AND is_checked = 0 AND LOWER(TRIM(name)) = LOWER(?)`).get(staple.name)
      : db.prepare(`SELECT id FROM shopping_items WHERE list_scope = 'private' AND owner_user_id = ? AND is_checked = 0 AND LOWER(TRIM(name)) = LOWER(?)`).get(authUser.id, staple.name);
    if (existing) {
      return json(res, 200, { ok: true, already_on_list: true, name: staple.name });
    }
    const info = db.prepare(`
      INSERT INTO shopping_items (list_scope, owner_user_id, name, quantity, category, notes, added_by)
      VALUES (?, ?, ?, ?, ?, ?, ?)
    `).run(scope, ownerId, staple.name, staple.quantity, staple.category, staple.notes, authUser.id);
    return json(res, 201, { ok: true, id: Number(info.lastInsertRowid), name: staple.name });
  }

  const stapleMatch = pathname.match(/^\/api\/shopping\/staples\/(\d+)$/);
  if (stapleMatch && method === 'DELETE') {
    db.prepare('DELETE FROM shopping_staples WHERE id = ?').run(Number(stapleMatch[1]));
    return json(res, 200, { ok: true });
  }

  // ==========================================================================
  // 2. WEEKLY MEAL PLANNER + RECIPE LIBRARY -> SHARED SHOPPING LIST
  // ==========================================================================
  if (method === 'GET' && pathname === '/api/meals') {
    const weekStart = getMondayOfIsoWeek(urlObj.searchParams.get('week_start'));
    const startMs = Date.parse(`${weekStart}T00:00:00Z`);
    const days = [];
    for (let i = 0; i < 7; i++) {
      const ds = new Date(startMs + i * 86400000).toISOString().slice(0, 10);
      days.push(ds);
    }
    const weekEnd = days[6];

    const recipes = db.prepare(`SELECT * FROM meal_recipes ORDER BY title COLLATE NOCASE ASC`).all().map(r => {
      let ingredients = [];
      try { ingredients = JSON.parse(r.ingredients_json || '[]'); } catch {}
      return { ...r, ingredients: Array.isArray(ingredients) ? ingredients : [] };
    });

    const planRows = db.prepare(`
      SELECT mp.*, mr.title AS recipe_title, mr.icon AS recipe_icon, mr.ingredients_json AS recipe_ingredients_json
      FROM meal_plan mp
      LEFT JOIN meal_recipes mr ON mr.id = mp.recipe_id
      WHERE mp.plan_date >= ? AND mp.plan_date <= ?
      ORDER BY mp.plan_date ASC, mp.slot ASC
    `).all(weekStart, weekEnd).map(row => {
      let ingredients = [];
      try { ingredients = JSON.parse(row.recipe_ingredients_json || '[]'); } catch {}
      return {
        ...row,
        display_title: row.recipe_title || row.custom_title || '',
        display_icon: row.recipe_icon || '🍽️',
        ingredients: Array.isArray(ingredients) ? ingredients : [],
      };
    });

    return json(res, 200, { week_start: weekStart, week_end: weekEnd, days, recipes, plan: planRows });
  }

  // ==========================================================================
  // 2B. ONLINE RECIPE DISCOVERY (FREE THEMEALDB API — ZERO API KEY NEEDED)
  // ==========================================================================
  if (method === 'GET' && pathname === '/api/meals/discover') {
    const q = String(urlObj.searchParams.get('q') || '').trim().slice(0, 60);
    const cat = String(urlObj.searchParams.get('category') || '').trim().slice(0, 40);
    const isRandom = urlObj.searchParams.get('random') === '1';

    try {
      const fetchJson = async (url) => {
        const r = await fetch(url, {
          headers: { Accept: 'application/json', 'User-Agent': 'HouseQuest/1.10' },
          signal: AbortSignal.timeout(8000),
        });
        if (!r.ok) throw new Error(`Recipe service returned ${r.status}`);
        return r.json();
      };

      if (isRandom || (!q && !cat)) {
        const calls = await Promise.all(
          [1, 2, 3, 4].map(() => fetchJson('https://www.themealdb.com/api/json/v1/1/random.php').catch(() => ({ meals: [] })))
        );
        const seen = new Set();
        const meals = [];
        for (const resObj of calls) {
          for (const raw of (resObj?.meals || [])) {
            if (!raw?.idMeal || seen.has(raw.idMeal)) continue;
            seen.add(raw.idMeal);
            const norm = normalizeMealDbRecipe(raw);
            if (norm) meals.push(norm);
          }
        }
        return json(res, 200, { mode: 'random', meals });
      }

      if (q) {
        const data = await fetchJson(`https://www.themealdb.com/api/json/v1/1/search.php?s=${encodeURIComponent(q)}`);
        const meals = (data?.meals || []).slice(0, 12).map(normalizeMealDbRecipe).filter(Boolean);
        return json(res, 200, { mode: 'search', query: q, meals });
      }

      if (cat) {
        const data = await fetchJson(`https://www.themealdb.com/api/json/v1/1/filter.php?c=${encodeURIComponent(cat)}`);
        const meals = (data?.meals || []).slice(0, 12).map(m => ({
          external_id: String(m.idMeal),
          title: String(m.strMeal || '').trim().slice(0, 80),
          icon: pickMealEmoji(m.strMeal, cat, ''),
          category: cat === 'Breakfast' ? 'Breakfast' : cat === 'Dessert' ? 'Treat / Takeaway' : 'Dinner',
          source_category: cat,
          area: '',
          thumb: String(m.strMealThumb || '').trim(),
          notes: cat,
          ingredients: [],
          instructions: '',
          needs_lookup: true,
        }));
        return json(res, 200, { mode: 'category', category: cat, meals });
      }
    } catch (err) {
      return json(res, 502, { error: `Could not reach online recipe database: ${err.message}` });
    }
  }

  const discoverIdMatch = pathname.match(/^\/api\/meals\/discover\/(\d+)$/);
  if (discoverIdMatch && method === 'GET') {
    const extId = discoverIdMatch[1];
    try {
      const r = await fetch(`https://www.themealdb.com/api/json/v1/1/lookup.php?i=${encodeURIComponent(extId)}`, {
        headers: { Accept: 'application/json', 'User-Agent': 'HouseQuest/1.10' },
        signal: AbortSignal.timeout(8000),
      });
      if (!r.ok) throw new Error(`Recipe lookup returned ${r.status}`);
      const data = await r.json();
      const norm = normalizeMealDbRecipe((data?.meals || [])[0]);
      if (!norm) return json(res, 404, { error: 'Recipe not found' });
      return json(res, 200, { meal: norm });
    } catch (err) {
      return json(res, 502, { error: `Recipe lookup failed: ${err.message}` });
    }
  }

  if (method === 'POST' && pathname === '/api/meals/recipes') {
    const body = await readJsonBody(req);
    const title = String(body.title || '').trim().slice(0, 80);
    if (!title) return json(res, 400, { error: 'Meal title is required' });
    const icon = String(body.icon || '🍽️').trim().slice(0, 8) || '🍽️';
    const category = String(body.category || 'Dinner').trim().slice(0, 30) || 'Dinner';
    const notes = String(body.notes || '').trim().slice(0, 240);
    const prepMins = Math.max(0, Math.min(600, Math.round(Number(body.prep_mins) || 0)));
    const servings = Math.max(1, Math.min(24, Math.round(Number(body.servings) || 2)));
    const instructions = String(body.instructions || '').trim().slice(0, 3000);
    const tags = String(body.tags || '').trim().slice(0, 120);
    const rawIngs = Array.isArray(body.ingredients) ? body.ingredients : [];
    const cleanIngs = rawIngs
      .map(i => ({
        name: String(i?.name || '').trim().slice(0, 100),
        quantity: String(i?.quantity || '').trim().slice(0, 40),
        category: String(i?.category || 'Groceries').trim().slice(0, 40) || 'Groceries',
      }))
      .filter(i => i.name);

    const info = db.prepare(`
      INSERT INTO meal_recipes (title, icon, category, prep_mins, servings, instructions, tags, ingredients_json, notes, created_by)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `).run(title, icon, category, prepMins, servings, instructions, tags, JSON.stringify(cleanIngs), notes, authUser.id);
    return json(res, 201, { id: Number(info.lastInsertRowid) });
  }

  const recipeMatch = pathname.match(/^\/api\/meals\/recipes\/(\d+)$/);
  if (recipeMatch && method === 'PATCH') {
    const id = Number(recipeMatch[1]);
    const existing = db.prepare('SELECT * FROM meal_recipes WHERE id = ?').get(id);
    if (!existing) return json(res, 404, { error: 'Recipe not found' });
    const body = await readJsonBody(req);
    const title = body.title !== undefined ? String(body.title).trim().slice(0, 80) : existing.title;
    if (!title) return json(res, 400, { error: 'Meal title is required' });
    const icon = body.icon !== undefined ? (String(body.icon).trim().slice(0, 8) || '🍽️') : existing.icon;
    const category = body.category !== undefined ? String(body.category).trim().slice(0, 30) : existing.category;
    const notes = body.notes !== undefined ? String(body.notes).trim().slice(0, 240) : existing.notes;
    const prepMins = body.prep_mins !== undefined ? Math.max(0, Math.min(600, Math.round(Number(body.prep_mins) || 0))) : (existing.prep_mins || 0);
    const servings = body.servings !== undefined ? Math.max(1, Math.min(24, Math.round(Number(body.servings) || 2))) : (existing.servings || 2);
    const instructions = body.instructions !== undefined ? String(body.instructions).trim().slice(0, 3000) : (existing.instructions || '');
    const tags = body.tags !== undefined ? String(body.tags).trim().slice(0, 120) : (existing.tags || '');
    let ingredientsJson = existing.ingredients_json;
    if (Array.isArray(body.ingredients)) {
      const cleanIngs = body.ingredients
        .map(i => ({
          name: String(i?.name || '').trim().slice(0, 100),
          quantity: String(i?.quantity || '').trim().slice(0, 40),
          category: String(i?.category || 'Groceries').trim().slice(0, 40) || 'Groceries',
        }))
        .filter(i => i.name);
      ingredientsJson = JSON.stringify(cleanIngs);
    }
    db.prepare(`
      UPDATE meal_recipes
      SET title = ?, icon = ?, category = ?, prep_mins = ?, servings = ?, instructions = ?, tags = ?, ingredients_json = ?, notes = ?
      WHERE id = ?
    `).run(title, icon, category, prepMins, servings, instructions, tags, ingredientsJson, notes, id);
    return json(res, 200, { ok: true });
  }

  if (recipeMatch && method === 'DELETE') {
    db.prepare('DELETE FROM meal_recipes WHERE id = ?').run(Number(recipeMatch[1]));
    return json(res, 200, { ok: true });
  }

  const recipeShopMatch = pathname.match(/^\/api\/meals\/recipes\/(\d+)\/send-to-shopping$/);
  if (recipeShopMatch && method === 'POST') {
    const rec = db.prepare('SELECT * FROM meal_recipes WHERE id = ?').get(Number(recipeShopMatch[1]));
    if (!rec) return json(res, 404, { error: 'Recipe not found' });
    let ings = [];
    try { ings = JSON.parse(rec.ingredients_json || '[]'); } catch {}
    const enriched = ings.map(i => ({ ...i, notes: i.notes || `For ${rec.title}` }));
    const resAdd = addIngredientsToSharedShopping(db, enriched, authUser.id);
    return json(res, 200, { ok: true, recipe_title: rec.title, ...resAdd });
  }

  if (method === 'PUT' && pathname === '/api/meals/plan') {
    const body = await readJsonBody(req);
    const planDate = String(body.plan_date || '').trim();
    if (!/^\d{4}-\d{2}-\d{2}$/.test(planDate)) return json(res, 400, { error: 'Valid YYYY-MM-DD date required' });
    const slot = ['breakfast', 'lunch', 'dinner'].includes(body.slot) ? body.slot : 'dinner';
    const recipeId = body.recipe_id ? Number(body.recipe_id) : null;
    const customTitle = String(body.custom_title || '').trim().slice(0, 80);
    const notes = String(body.notes || '').trim().slice(0, 200);

    if (!recipeId && !customTitle) {
      db.prepare('DELETE FROM meal_plan WHERE plan_date = ? AND slot = ?').run(planDate, slot);
      return json(res, 200, { ok: true, cleared: true });
    }

    db.prepare(`
      INSERT INTO meal_plan (plan_date, slot, recipe_id, custom_title, notes, updated_by, updated_at)
      VALUES (?, ?, ?, ?, ?, ?, datetime('now'))
      ON CONFLICT(plan_date, slot) DO UPDATE SET
        recipe_id = excluded.recipe_id,
        custom_title = excluded.custom_title,
        notes = excluded.notes,
        updated_by = excluded.updated_by,
        updated_at = datetime('now')
    `).run(planDate, slot, recipeId, customTitle, notes, authUser.id);

    return json(res, 200, { ok: true });
  }

  if (method === 'POST' && pathname === '/api/meals/plan/send-to-shopping') {
    const body = await readJsonBody(req);
    const weekStart = getMondayOfIsoWeek(body.week_start);
    const startMs = Date.parse(`${weekStart}T00:00:00Z`);
    const weekEnd = new Date(startMs + 6 * 86400000).toISOString().slice(0, 10);

    const rows = db.prepare(`
      SELECT mr.title, mr.ingredients_json
      FROM meal_plan mp
      JOIN meal_recipes mr ON mr.id = mp.recipe_id
      WHERE mp.plan_date >= ? AND mp.plan_date <= ?
    `).all(weekStart, weekEnd);

    const allIngs = [];
    for (const r of rows) {
      let parsed = [];
      try { parsed = JSON.parse(r.ingredients_json || '[]'); } catch {}
      for (const ing of parsed) {
        allIngs.push({ ...ing, notes: ing.notes || `Meal plan: ${r.title}` });
      }
    }
    const resAdd = addIngredientsToSharedShopping(db, allIngs, authUser.id);
    return json(res, 200, { ok: true, meals_count: rows.length, ...resAdd });
  }

  // ==========================================================================
  // 3. PLAYER-TO-PLAYER CARD TRADING & GIFTING
  // ==========================================================================
  if (pathname === '/api/trades' || pathname.startsWith('/api/trades/')) {
    const packsOnRow = db.prepare(`SELECT value FROM settings WHERE key = 'pack_arena_enabled'`).get();
    if (packsOnRow && packsOnRow.value === '0') {
      return json(res, 403, { error: 'Pack Arena & Card Vault are disabled for this household' });
    }
  }

  if (method === 'GET' && pathname === '/api/trades') {
    const rows = db.prepare(`
      SELECT t.*,
             uf.name AS from_name, uf.avatar AS from_avatar,
             ut.name AS to_name, ut.avatar AS to_avatar
      FROM card_trades t
      JOIN users uf ON uf.id = t.from_user_id
      JOIN users ut ON ut.id = t.to_user_id
      WHERE t.from_user_id = ? OR t.to_user_id = ?
      ORDER BY (t.status = 'pending') DESC, t.id DESC
      LIMIT 60
    `).all(authUser.id, authUser.id);

    const cardStmt = db.prepare(`SELECT id, card_name, set_name, image_url, grade, band, market_value_pence, is_sold, is_locked, user_id FROM vault_cards WHERE id = ?`);
    const hydrate = (jsonStr) => {
      let ids = [];
      try { ids = JSON.parse(jsonStr || '[]'); } catch {}
      return ids.map(id => cardStmt.get(Number(id))).filter(Boolean);
    };

    const trades = rows.map(r => ({
      ...r,
      offered_cards: hydrate(r.offered_vault_ids_json),
      requested_cards: hydrate(r.requested_vault_ids_json),
    }));

    return json(res, 200, { trades });
  }

  if (method === 'POST' && pathname === '/api/trades') {
    if (authUser.role === 'household') {
      return json(res, 403, { error: 'Sign into your personal account to trade or gift cards!' });
    }
    const body = await readJsonBody(req);
    const toUserId = Number(body.to_user_id);
    if (!toUserId || toUserId === authUser.id) {
      return json(res, 400, { error: 'Select another household member to trade with' });
    }
    const toUser = db.prepare(`SELECT * FROM users WHERE id = ? AND role != 'household'`).get(toUserId);
    if (!toUser) return json(res, 404, { error: 'Recipient not found' });

    const offeredIds = [...new Set((Array.isArray(body.offered_vault_ids) ? body.offered_vault_ids : []).map(Number).filter(Boolean))].slice(0, 10);
    const requestedIds = [...new Set((Array.isArray(body.requested_vault_ids) ? body.requested_vault_ids : []).map(Number).filter(Boolean))].slice(0, 10);
    const offeredCoins = Math.max(0, Math.min(1000000, Math.round(Number(body.offered_coins_pence) || 0)));
    const requestedCoins = Math.max(0, Math.min(1000000, Math.round(Number(body.requested_coins_pence) || 0)));
    const message = String(body.message || '').trim().slice(0, 200);

    if (!offeredIds.length && !requestedIds.length && offeredCoins === 0 && requestedCoins === 0) {
      return json(res, 400, { error: 'Add at least one card or coin amount to propose a trade or gift' });
    }

    const meFresh = db.prepare('SELECT coins_pence FROM users WHERE id = ?').get(authUser.id);
    if (offeredCoins > meFresh.coins_pence) {
      return json(res, 400, { error: `You only have ${formatGbp(meFresh.coins_pence)} available to offer` });
    }

    for (const vid of offeredIds) {
      const c = db.prepare('SELECT * FROM vault_cards WHERE id = ? AND user_id = ? AND is_sold = 0').get(vid, authUser.id);
      if (!c) return json(res, 400, { error: 'One of your offered cards is no longer in your Vault' });
      if (c.is_locked) return json(res, 400, { error: `Unlock "${c.card_name}" before offering it in a trade` });
    }
    for (const vid of requestedIds) {
      const c = db.prepare('SELECT * FROM vault_cards WHERE id = ? AND user_id = ? AND is_sold = 0').get(vid, toUserId);
      if (!c) return json(res, 400, { error: 'One of the requested cards is no longer in their Vault' });
      if (c.is_locked) return json(res, 400, { error: `"${c.card_name}" is locked by ${toUser.name}` });
    }

    const info = db.prepare(`
      INSERT INTO card_trades (from_user_id, to_user_id, offered_vault_ids_json, requested_vault_ids_json, offered_coins_pence, requested_coins_pence, message)
      VALUES (?, ?, ?, ?, ?, ?, ?)
    `).run(authUser.id, toUserId, JSON.stringify(offeredIds), JSON.stringify(requestedIds), offeredCoins, requestedCoins, message);

    const isGift = requestedIds.length === 0 && requestedCoins === 0;
    dispatchWebhookEvent(db, 'trade_offer', {
      title: isGift ? `🎁 Card Gift from ${authUser.name}` : `🔄 Trade Proposal from ${authUser.name}`,
      message: `${authUser.name} sent ${toUser.name} ${isGift ? 'a gift' : 'a trade offer'}: ${offeredIds.length} card(s)${offeredCoins ? ` + ${formatGbp(offeredCoins)}` : ''}${!isGift ? ` for ${requestedIds.length} card(s)${requestedCoins ? ` + ${formatGbp(requestedCoins)}` : ''}` : ''}.${message ? ` "${message}"` : ''}`,
      color: 0x38bdf8,
    });

    return json(res, 201, { id: Number(info.lastInsertRowid), is_gift: isGift });
  }

  const tradeActionMatch = pathname.match(/^\/api\/trades\/(\d+)\/(accept|decline|cancel)$/);
  if (tradeActionMatch && method === 'POST') {
    const tradeId = Number(tradeActionMatch[1]);
    const action = tradeActionMatch[2];
    const trade = db.prepare('SELECT * FROM card_trades WHERE id = ?').get(tradeId);
    if (!trade) return json(res, 404, { error: 'Trade not found' });
    if (trade.status !== 'pending') return json(res, 400, { error: `Trade is already ${trade.status}` });

    if (action === 'cancel') {
      if (trade.from_user_id !== authUser.id && !isAdmin) return json(res, 403, { error: 'Only the sender can cancel this trade' });
      db.prepare(`UPDATE card_trades SET status = 'cancelled', resolved_at = datetime('now') WHERE id = ?`).run(tradeId);
      return json(res, 200, { ok: true, status: 'cancelled' });
    }

    if (trade.to_user_id !== authUser.id) {
      return json(res, 403, { error: 'Only the recipient can accept or decline this trade' });
    }

    if (action === 'decline') {
      db.prepare(`UPDATE card_trades SET status = 'declined', resolved_at = datetime('now') WHERE id = ?`).run(tradeId);
      return json(res, 200, { ok: true, status: 'declined' });
    }

    // ACCEPT: Atomically verify & swap cards + coins
    let offeredIds = [];
    let requestedIds = [];
    try { offeredIds = JSON.parse(trade.offered_vault_ids_json || '[]'); } catch {}
    try { requestedIds = JSON.parse(trade.requested_vault_ids_json || '[]'); } catch {}

    const fromUser = db.prepare('SELECT * FROM users WHERE id = ?').get(trade.from_user_id);
    const toUser = db.prepare('SELECT * FROM users WHERE id = ?').get(trade.to_user_id);
    if (!fromUser || !toUser) return json(res, 404, { error: 'Trade participant not found' });

    if (trade.offered_coins_pence > fromUser.coins_pence) {
      return json(res, 400, { error: `${fromUser.name} no longer has enough coins (${formatGbp(trade.offered_coins_pence)}) for this trade` });
    }
    if (trade.requested_coins_pence > toUser.coins_pence) {
      return json(res, 400, { error: `You need ${formatGbp(trade.requested_coins_pence)} to accept this trade` });
    }

    const offeredCards = [];
    for (const vid of offeredIds) {
      const c = db.prepare('SELECT * FROM vault_cards WHERE id = ? AND user_id = ? AND is_sold = 0 AND is_locked = 0').get(vid, fromUser.id);
      if (!c) return json(res, 400, { error: 'An offered card is no longer available or was locked' });
      offeredCards.push(c);
    }
    const requestedCards = [];
    for (const vid of requestedIds) {
      const c = db.prepare('SELECT * FROM vault_cards WHERE id = ? AND user_id = ? AND is_sold = 0 AND is_locked = 0').get(vid, toUser.id);
      if (!c) return json(res, 400, { error: 'A requested card is no longer available or is locked' });
      requestedCards.push(c);
    }

    db.exec('BEGIN');
    try {
      for (const c of offeredCards) {
        db.prepare('UPDATE vault_cards SET user_id = ? WHERE id = ?').run(toUser.id, c.id);
        recordPulldexEntry(db, toUser.id, c.catalog_id, c.grade, c.market_value_pence);
      }
      for (const c of requestedCards) {
        db.prepare('UPDATE vault_cards SET user_id = ? WHERE id = ?').run(fromUser.id, c.id);
        recordPulldexEntry(db, fromUser.id, c.catalog_id, c.grade, c.market_value_pence);
      }
      const coinDeltaFrom = trade.requested_coins_pence - trade.offered_coins_pence;
      if (coinDeltaFrom !== 0) {
        db.prepare('UPDATE users SET coins_pence = coins_pence + ? WHERE id = ?').run(coinDeltaFrom, fromUser.id);
        db.prepare('UPDATE users SET coins_pence = coins_pence - ? WHERE id = ?').run(coinDeltaFrom, toUser.id);
      }
      db.prepare(`UPDATE card_trades SET status = 'accepted', resolved_at = datetime('now') WHERE id = ?`).run(tradeId);
      db.exec('COMMIT');
    } catch (err) {
      db.exec('ROLLBACK');
      throw err;
    }

    const isGift = requestedCards.length === 0 && trade.requested_coins_pence === 0;
    const summary = isGift
      ? `${fromUser.name} gifted ${offeredCards.length} card${offeredCards.length === 1 ? '' : 's'}${trade.offered_coins_pence ? ` + ${formatGbp(trade.offered_coins_pence)}` : ''} to ${toUser.name}!`
      : `${fromUser.name} & ${toUser.name} completed a card trade (${offeredCards.length} ↔ ${requestedCards.length} cards)!`;
    logActivity(toUser.id, 'card_vault', summary, 0, { trade_id: tradeId, ...(trade.message ? { note: trade.message } : {}) });

    return json(res, 200, { ok: true, status: 'accepted' });
  }

  // ==========================================================================
  // 4. LIFETIME SET BINDER / PULLDEX
  // ==========================================================================
  if (method === 'GET' && pathname === '/api/pulldex') {
    const packsOnRow = db.prepare(`SELECT value FROM settings WHERE key = 'pack_arena_enabled'`).get();
    if (packsOnRow && packsOnRow.value === '0') {
      return json(res, 403, { error: 'Pack Arena & Card Vault are disabled for this household' });
    }
    const reqUserId = Number(urlObj.searchParams.get('user_id') || 0);
    let targetUserId = reqUserId || authUser.id;
    if (!reqUserId && authUser.role === 'household') {
      const firstPlayer = db.prepare(`SELECT id FROM users WHERE role != 'household' ORDER BY id ASC LIMIT 1`).get();
      targetUserId = firstPlayer ? firstPlayer.id : authUser.id;
    }
    const setId = String(urlObj.searchParams.get('set_id') || '').trim();

    const totalCatalog = db.prepare('SELECT COUNT(*) AS cnt FROM cards_catalog').get().cnt;
    const pulledStats = db.prepare(`
      SELECT COUNT(*) AS unique_pulled, COALESCE(SUM(pull_count), 0) AS total_pulls
      FROM pulldex_entries
      WHERE user_id = ?
    `).get(targetUserId);

    const sets = db.prepare(`
      SELECT
        c.set_id,
        c.set_name,
        c.series_name,
        COUNT(*) AS total_cards,
        COUNT(p.card_id) AS pulled_cards
      FROM cards_catalog c
      LEFT JOIN pulldex_entries p ON p.card_id = c.id AND p.user_id = ?
      WHERE c.set_id != ''
      GROUP BY c.set_id
      ORDER BY pulled_cards DESC, total_cards DESC, c.set_name ASC
    `).all(targetUserId);

    let setCards = null;
    if (setId) {
      setCards = db.prepare(`
        SELECT
          c.id, c.name, c.set_id, c.set_name, c.rarity, c.image_url, c.base_value_pence,
          p.pull_count, p.best_grade, p.best_value_pence, p.first_pulled_at
        FROM cards_catalog c
        LEFT JOIN pulldex_entries p ON p.card_id = c.id AND p.user_id = ?
        WHERE c.set_id = ?
        ORDER BY (p.card_id IS NOT NULL) DESC, c.base_value_pence DESC, c.name ASC
        LIMIT 350
      `).all(targetUserId, setId).map(r => ({
        ...r,
        pulled: Boolean(r.pull_count),
      }));
    }

    return json(res, 200, {
      user_id: targetUserId,
      unique_pulled: pulledStats.unique_pulled || 0,
      total_pulls: pulledStats.total_pulls || 0,
      total_catalog: totalCatalog,
      sets_started: sets.filter(s => s.pulled_cards > 0).length,
      total_sets: sets.length,
      sets,
      selected_set_id: setId || null,
      set_cards: setCards,
    });
  }

  // ==========================================================================
  // 5. ADMIN UNDO RECENT CHORE / QUEST COMPLETION
  // ==========================================================================
  const undoMatch = pathname.match(/^\/api\/admin\/activity\/(\d+)\/undo$/);
  if (undoMatch && method === 'POST') {
    if (!isAdmin) return json(res, 403, { error: 'Admin only' });
    const reqActId = Number(undoMatch[1]);
    let act = db.prepare('SELECT * FROM activity_log WHERE id = ?').get(reqActId);
    if (!act) return json(res, 404, { error: 'Log entry not found' });
    if (!['chore', 'chore_split', 'todo'].includes(act.type)) {
      return json(res, 400, { error: 'Only chore and quest completions can be undone' });
    }
    const parseMeta = (raw) => {
      try { return JSON.parse(raw || '{}'); } catch { return {}; }
    };
    let meta = parseMeta(act.meta_json);
    if (meta.undone) return json(res, 400, { error: 'This completion was already undone' });

    // If undoing a companion 'chore_split' row, resolve its parent 'chore' row so the whole split reverses atomically
    if (act.type === 'chore_split') {
      let parentRow = null;
      if (meta.parent_activity_id) {
        parentRow = db.prepare('SELECT * FROM activity_log WHERE id = ?').get(Number(meta.parent_activity_id));
      }
      if (!parentRow && meta.chore_id) {
        // Legacy split entries logged before parent_activity_id existed: find the parent 'chore' right before this row
        const candidates = db.prepare(`
          SELECT * FROM activity_log
          WHERE type = 'chore' AND id < ? AND id >= ?
          ORDER BY id DESC
          LIMIT 10
        `).all(act.id, Math.max(1, act.id - 12));
        parentRow = candidates.find(c => {
          const cm = parseMeta(c.meta_json);
          return Number(cm.chore_id) === Number(meta.chore_id) && Array.isArray(cm.split_shares) && cm.split_shares.length > 0;
        }) || null;
      }
      if (parentRow) {
        act = parentRow;
        meta = parseMeta(parentRow.meta_json);
        if (meta.undone) return json(res, 400, { error: 'This split completion was already undone' });
      }
    }

    const actId = act.id;
    const reverseUser = (uid, coins, xp, decChoreCount) => {
      const u = db.prepare('SELECT * FROM users WHERE id = ?').get(uid);
      if (!u) return;
      const nextCoins = Math.max(0, Number(u.coins_pence || 0) - Math.max(0, Number(coins || 0)));
      const nextXp = Math.max(0, Number(u.xp || 0) - Math.max(0, Number(xp || 0)));
      const nextLevel = Number(getLevelFromXp(nextXp)) || 1;
      const nextChores = decChoreCount ? Math.max(0, Number(u.total_chores_done || 0) - 1) : Number(u.total_chores_done || 0);
      db.prepare('UPDATE users SET coins_pence = ?, xp = ?, level = ?, total_chores_done = ? WHERE id = ?')
        .run(nextCoins, nextXp, nextLevel, nextChores, uid);
    };

    const markRowUndone = (row) => {
      const rm = parseMeta(row.meta_json);
      if (rm.undone) return;
      rm.undone = true;
      rm.undone_by = authUser.name;
      rm.undone_at = new Date().toISOString();
      const nextSummary = String(row.summary || '').startsWith('[UNDONE] ') ? row.summary : `[UNDONE] ${row.summary}`;
      db.prepare('UPDATE activity_log SET meta_json = ?, summary = ? WHERE id = ?')
        .run(JSON.stringify(rm), nextSummary, row.id);
    };

    db.exec('BEGIN');
    try {
      if (act.type === 'chore' || act.type === 'chore_split') {
        if (Array.isArray(meta.split_shares) && meta.split_shares.length > 0) {
          for (const sh of meta.split_shares) {
            reverseUser(Number(sh.user_id), sh.coins, sh.xp, true);
          }
        } else {
          reverseUser(act.user_id, act.delta_pence, meta.xp || 0, true);
        }
        if (meta.chore_id && 'prev_last_completed_at' in meta) {
          db.prepare('UPDATE chores SET last_completed_at = ?, last_completed_by = ? WHERE id = ?')
            .run(meta.prev_last_completed_at || null, meta.prev_last_completed_by || null, Number(meta.chore_id));
        }

        // Also mark all companion 'chore_split' entries belonging to this split chore as undone so they cannot be double-undone
        if (act.type === 'chore' && Array.isArray(meta.split_shares) && meta.split_shares.length > 1) {
          const siblingCandidates = db.prepare(`
            SELECT * FROM activity_log
            WHERE type = 'chore_split' AND id > ? AND id <= ?
            ORDER BY id ASC
          `).all(actId, actId + meta.split_shares.length + 5);
          for (const sib of siblingCandidates) {
            const sm = parseMeta(sib.meta_json);
            const matchesParent = Number(sm.parent_activity_id) === actId
              || (!sm.parent_activity_id && Number(sm.chore_id) === Number(meta.chore_id) && Number(sm.split_with_user_id) === Number(act.user_id));
            if (matchesParent) markRowUndone(sib);
          }
        }
      } else if (act.type === 'todo') {
        reverseUser(act.user_id, act.delta_pence, meta.xp || 0, true);
        if (meta.todo_id) {
          db.prepare('UPDATE todos SET completed_at = NULL, completed_by = NULL WHERE id = ?')
            .run(Number(meta.todo_id));
        }
      }

      markRowUndone(act);
      db.exec('COMMIT');
    } catch (err) {
      db.exec('ROLLBACK');
      throw err;
    }

    logActivity(authUser.id, 'system', `${authUser.name} undid completion: ${act.summary}`, 0, { undone_activity_id: actId });
    evaluateMonthlyGoals(db, logActivity);
    return json(res, 200, { ok: true, undone_id: actId });
  }

  // ==========================================================================
  // 6. WEBHOOK ALERT SETTINGS & TEST (Admin)
  // ==========================================================================
  if (method === 'GET' && pathname === '/api/admin/webhooks') {
    if (!isAdmin) return json(res, 403, { error: 'Admin only' });
    return json(res, 200, getWebhookConfig(db));
  }

  if (method === 'PATCH' && pathname === '/api/admin/webhooks') {
    if (!isAdmin) return json(res, 403, { error: 'Admin only' });
    const body = await readJsonBody(req);
    const set = (k, v) => db.prepare('INSERT OR REPLACE INTO settings (key, value) VALUES (?, ?)').run(k, String(v));
    if (typeof body.enabled === 'boolean') set('webhook_enabled', body.enabled ? '1' : '0');
    if (body.url !== undefined) set('webhook_url', String(body.url).trim().slice(0, 500));
    if (['discord', 'ntfy', 'pushover', 'telegram', 'generic'].includes(body.type)) set('webhook_type', body.type);
    if (body.pushover_token !== undefined) set('webhook_pushover_token', String(body.pushover_token).trim().slice(0, 120));
    if (body.pushover_user !== undefined) set('webhook_pushover_user', String(body.pushover_user).trim().slice(0, 120));
    if (body.telegram_bot_token !== undefined) set('webhook_telegram_bot_token', String(body.telegram_bot_token).trim().slice(0, 180));
    if (body.telegram_chat_id !== undefined) set('webhook_telegram_chat_id', String(body.telegram_chat_id).trim().slice(0, 120));
    if (body.due_soon_hp_threshold !== undefined) {
      const thresh = Math.max(5, Math.min(60, Math.round(Number(body.due_soon_hp_threshold) || 25)));
      set('webhook_due_soon_hp_threshold', String(thresh));
    }
    if (body.events && typeof body.events === 'object') {
      const cleanEvents = {
        pact_risk: Boolean(body.events.pact_risk),
        reward_redeem: Boolean(body.events.reward_redeem),
        big_pull: Boolean(body.events.big_pull),
        trade_offer: Boolean(body.events.trade_offer),
        task_completed: Boolean(body.events.task_completed),
        task_due_soon: Boolean(body.events.task_due_soon),
      };
      set('webhook_events_json', JSON.stringify(cleanEvents));
    }
    return json(res, 200, { ok: true, config: getWebhookConfig(db) });
  }

  if (method === 'POST' && pathname === '/api/admin/webhooks/check-due') {
    if (!isAdmin) return json(res, 403, { error: 'Admin only' });
    const body = await readJsonBody(req);
    try {
      const result = await checkDueSoonAlerts(db, { force: Boolean(body.force) });
      return json(res, 200, { ok: true, ...result });
    } catch (err) {
      return json(res, 400, { error: `Due-soon check failed: ${err.message}` });
    }
  }

  if (method === 'POST' && pathname === '/api/admin/webhooks/test') {
    if (!isAdmin) return json(res, 403, { error: 'Admin only' });
    const cfg = getWebhookConfig(db);
    try {
      await sendWebhookMessage(cfg, {
        event: 'test',
        title: '⚡ HouseQuest Test Notification',
        message: `Connected cleanly! Test alert triggered by ${authUser.name}.`,
        color: 0x22c55e,
      });
      return json(res, 200, { ok: true });
    } catch (err) {
      return json(res, 400, { error: `Webhook test failed: ${err.message}` });
    }
  }

  // ==========================================================================
  // 7. FULL HOUSEQUEST JSON BACKUP & RESTORE (Admin)
  // ==========================================================================
  if (method === 'GET' && pathname === '/api/admin/backup/export') {
    if (!isAdmin) return json(res, 403, { error: 'Admin only' });
    const tables = {};
    for (const tbl of BACKUP_TABLES) {
      try {
        tables[tbl] = db.prepare(`SELECT * FROM ${tbl}`).all();
      } catch {
        tables[tbl] = [];
      }
    }
    const payload = {
      app: 'HouseQuest',
      backup_version: 1,
      exported_at: new Date().toISOString(),
      tables,
    };
    const dateTag = new Date().toISOString().slice(0, 10);
    const out = JSON.stringify(payload, null, 2);
    res.writeHead(200, {
      ...(res._hqSecHeaders || {}),
      'Content-Type': 'application/json; charset=utf-8',
      'Content-Disposition': `attachment; filename="housequest-backup-${dateTag}.json"`,
      'Cache-Control': 'no-store',
    });
    res.end(out);
    return true;
  }

  if (method === 'POST' && pathname === '/api/admin/backup/restore') {
    if (!isAdmin) return json(res, 403, { error: 'Admin only' });
    const body = await readJsonBody(req, 50 * 1024 * 1024);
    const backup = body.backup || body;
    if (!backup || backup.app !== 'HouseQuest' || !backup.tables || typeof backup.tables !== 'object') {
      return json(res, 400, { error: 'Invalid HouseQuest backup JSON file' });
    }
    if (!Array.isArray(backup.tables.users) || backup.tables.users.length === 0) {
      return json(res, 400, { error: 'Backup contains no user accounts — restore aborted for safety' });
    }

    const restoredCounts = {};
    db.exec('PRAGMA foreign_keys = OFF;');
    db.exec('BEGIN');
    try {
      for (const tbl of BACKUP_TABLES) {
        if (!Array.isArray(backup.tables[tbl])) continue;
        const rows = backup.tables[tbl];
        const colsInfo = db.prepare(`PRAGMA table_info(${tbl})`).all();
        if (!colsInfo.length) continue;
        const validCols = new Set(colsInfo.map(c => c.name));
        db.prepare(`DELETE FROM ${tbl}`).run();
        let inserted = 0;
        for (const row of rows) {
          if (!row || typeof row !== 'object') continue;
          const keys = Object.keys(row).filter(k => validCols.has(k));
          if (!keys.length) continue;
          const placeholders = keys.map(() => '?').join(', ');
          const sql = `INSERT INTO ${tbl} (${keys.join(', ')}) VALUES (${placeholders})`;
          db.prepare(sql).run(...keys.map(k => row[k]));
          inserted += 1;
        }
        restoredCounts[tbl] = inserted;
      }
      db.exec('COMMIT');
    } catch (err) {
      db.exec('ROLLBACK');
      db.exec('PRAGMA foreign_keys = ON;');
      return json(res, 400, { error: `Restore failed: ${err.message}` });
    }
    db.exec('PRAGMA foreign_keys = ON;');
    return json(res, 200, { ok: true, restored: restoredCounts });
  }

  // ==========================================================================
  // 8. HOUSE CLEANLINESS RESET (SET ALL TO 100% CLEAN OR 0% DIRTY — Admin)
  // ==========================================================================
  if (method === 'POST' && pathname === '/api/admin/house/reset-hp') {
    if (!isAdmin) return json(res, 403, { error: 'Admin only' });
    const body = await readJsonBody(req);
    const mode = body.mode === 'clean' ? 'clean' : body.mode === 'dirty' ? 'dirty' : null;
    if (!mode) return json(res, 400, { error: 'mode must be "clean" (100%) or "dirty" (0%)' });

    const roomId = body.room_id ? Number(body.room_id) : null;
    const includeTodos = Boolean(body.include_todos);
    let roomObj = null;
    if (roomId) {
      roomObj = db.prepare('SELECT * FROM rooms WHERE id = ?').get(roomId);
      if (!roomObj) return json(res, 404, { error: 'Selected room not found' });
    }

    const chores = roomId
      ? db.prepare('SELECT * FROM chores WHERE room_id = ?').all(roomId)
      : db.prepare('SELECT * FROM chores').all();

    const nowMs = Date.now();
    const nowIso = new Date(nowMs).toISOString();

    // Calculate total household holiday duration so "dirty" (0%) stays 0% even with past/active holiday ranges
    let totalHolidayMs = 0;
    for (const h of getHouseholdHolidays(db)) {
      const s = Date.parse(`${String(h.start_date).slice(0, 10)}T00:00:00Z`);
      const e = Date.parse(`${String(h.end_date).slice(0, 10)}T23:59:59Z`);
      if (!Number.isNaN(s) && !Number.isNaN(e) && e >= s) {
        totalHolidayMs += (e - s + 1000);
      }
    }

    const updChore = db.prepare('UPDATE chores SET last_completed_at = ?, last_completed_by = ? WHERE id = ?');
    let choresUpdated = 0;
    let todosUpdated = 0;

    db.exec('BEGIN');
    try {
      for (const ch of chores) {
        if (mode === 'clean') {
          updChore.run(nowIso, authUser.id, ch.id);
        } else {
          const intervalHrs = Math.max(1, Number(ch.interval_hours) || 24);
          const dirtyMs = nowMs - (intervalHrs + 24) * 3600000 - totalHolidayMs;
          updChore.run(new Date(dirtyMs).toISOString(), ch.last_completed_by || null, ch.id);
        }
        choresUpdated += 1;
      }

      if (includeTodos && !roomId) {
        if (mode === 'clean') {
          const info = db.prepare('UPDATE todos SET completed_at = ?, completed_by = ? WHERE completed_at IS NULL').run(nowIso, authUser.id);
          todosUpdated = Number(info.changes || 0);
        } else {
          const info = db.prepare('UPDATE todos SET completed_at = NULL, completed_by = NULL WHERE completed_at IS NOT NULL').run();
          todosUpdated = Number(info.changes || 0);
        }
      }

      // Reset due-soon deduplication state so alerts reflect the fresh house state
      db.prepare(`INSERT OR REPLACE INTO settings (key, value) VALUES ('webhook_due_sent_json', '{}')`).run();
      db.exec('COMMIT');
    } catch (err) {
      db.exec('ROLLBACK');
      return json(res, 500, { error: `Reset failed: ${err.message}` });
    }

    const scopeLabel = roomObj ? `${roomObj.icon || '🏠'} ${roomObj.name}` : 'Whole House';
    const pct = mode === 'clean' ? 100 : 0;
    const summary = mode === 'clean'
      ? `✨ ${authUser.name} reset ${scopeLabel} to 100% HP — Start Clean (${choresUpdated} chore${choresUpdated === 1 ? '' : 's'}${todosUpdated ? `, ${todosUpdated} quest(s) marked done` : ''})`
      : `🧹 ${authUser.name} reset ${scopeLabel} to 0% HP — Start Dirty (${choresUpdated} chore${choresUpdated === 1 ? '' : 's'}${todosUpdated ? `, ${todosUpdated} quest(s) reopened` : ''})`;

    logActivity(authUser.id, 'admin', summary, 0, {
      action: 'house_reset_hp',
      mode,
      target_hp: pct,
      room_id: roomId,
      chores_updated: choresUpdated,
      todos_updated: todosUpdated,
    });

    return json(res, 200, {
      ok: true,
      mode,
      target_hp: pct,
      scope_label: scopeLabel,
      chores_updated: choresUpdated,
      todos_updated: todosUpdated,
    });
  }

  // ==========================================================================
  // 9. FRIDGE POST-IT NOTEPAD (Shared Household Board + Private Notes per User)
  // ==========================================================================
  const VALID_NOTE_COLORS = new Set(['yellow', 'mint', 'sky', 'pink', 'peach', 'lavender']);

  if (method === 'GET' && pathname === '/api/notes') {
    const mapNote = r => ({
      ...r,
      is_pinned: Boolean(r.is_pinned),
    });
    const shared = db.prepare(`
      SELECT n.*,
             cu.name AS created_by_name, cu.avatar AS created_by_avatar,
             uu.name AS updated_by_name, uu.avatar AS updated_by_avatar
      FROM fridge_notes n
      LEFT JOIN users cu ON cu.id = n.created_by
      LEFT JOIN users uu ON uu.id = n.updated_by
      WHERE n.list_scope = 'shared'
      ORDER BY n.is_pinned DESC, n.updated_at DESC, n.id DESC
    `).all().map(mapNote);

    const priv = authUser.role === 'household'
      ? []
      : db.prepare(`
          SELECT n.*,
                 cu.name AS created_by_name, cu.avatar AS created_by_avatar,
                 uu.name AS updated_by_name, uu.avatar AS updated_by_avatar
          FROM fridge_notes n
          LEFT JOIN users cu ON cu.id = n.created_by
          LEFT JOIN users uu ON uu.id = n.updated_by
          WHERE n.list_scope = 'private' AND n.owner_user_id = ?
          ORDER BY n.is_pinned DESC, n.updated_at DESC, n.id DESC
        `).all(authUser.id).map(mapNote);

    return json(res, 200, { shared, private: priv });
  }

  if (method === 'POST' && pathname === '/api/notes') {
    const body = await readJsonBody(req);
    const scope = body.list_scope === 'private' ? 'private' : 'shared';
    if (scope === 'private' && authUser.role === 'household') {
      return json(res, 403, { error: 'Sign into your personal account to create Private Notes!' });
    }
    const title = String(body.title || '').trim().slice(0, 80);
    const text = String(body.body || '').trim().slice(0, 2000);
    if (!title && !text) {
      return json(res, 400, { error: 'Write a title or note text first!' });
    }
    const color = VALID_NOTE_COLORS.has(body.color) ? body.color : 'yellow';
    const isPinned = body.is_pinned ? 1 : 0;
    const magnet = String(body.magnet_emoji || '📌').trim().slice(0, 8) || '📌';
    const ownerId = scope === 'private' ? authUser.id : null;

    const info = db.prepare(`
      INSERT INTO fridge_notes (list_scope, owner_user_id, title, body, color, is_pinned, magnet_emoji, created_by, updated_by)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
    `).run(scope, ownerId, title, text, color, isPinned, magnet, authUser.id, authUser.id);

    return json(res, 201, { ok: true, id: Number(info.lastInsertRowid) });
  }

  const noteMatch = pathname.match(/^\/api\/notes\/(\d+)$/);
  if (noteMatch && method === 'PATCH') {
    const id = Number(noteMatch[1]);
    const existing = db.prepare('SELECT * FROM fridge_notes WHERE id = ?').get(id);
    if (!existing) return json(res, 404, { error: 'Note not found' });
    if (existing.list_scope === 'private' && existing.owner_user_id !== authUser.id) {
      return json(res, 403, { error: 'Forbidden' });
    }

    const body = await readJsonBody(req);
    const title = body.title !== undefined ? String(body.title).trim().slice(0, 80) : existing.title;
    const text = body.body !== undefined ? String(body.body).trim().slice(0, 2000) : existing.body;
    if (!title && !text) {
      return json(res, 400, { error: 'Note cannot be completely empty' });
    }
    const color = body.color !== undefined && VALID_NOTE_COLORS.has(body.color) ? body.color : existing.color;
    const isPinned = typeof body.is_pinned === 'boolean' ? (body.is_pinned ? 1 : 0) : existing.is_pinned;
    const magnet = body.magnet_emoji !== undefined ? (String(body.magnet_emoji).trim().slice(0, 8) || '📌') : existing.magnet_emoji;

    let nextScope = existing.list_scope;
    let nextOwner = existing.owner_user_id;
    if (body.list_scope === 'shared' || body.list_scope === 'private') {
      if (body.list_scope === 'private' && authUser.role === 'household') {
        return json(res, 403, { error: 'Sign into your personal account for Private Notes' });
      }
      nextScope = body.list_scope;
      nextOwner = nextScope === 'private' ? authUser.id : null;
    }

    db.prepare(`
      UPDATE fridge_notes
      SET list_scope = ?, owner_user_id = ?, title = ?, body = ?, color = ?, is_pinned = ?, magnet_emoji = ?,
          updated_by = ?, updated_at = datetime('now')
      WHERE id = ?
    `).run(nextScope, nextOwner, title, text, color, isPinned, magnet, authUser.id, id);

    return json(res, 200, { ok: true, id });
  }

  if (noteMatch && method === 'DELETE') {
    const id = Number(noteMatch[1]);
    const existing = db.prepare('SELECT * FROM fridge_notes WHERE id = ?').get(id);
    if (!existing) return json(res, 404, { error: 'Note not found' });
    if (existing.list_scope === 'private' && existing.owner_user_id !== authUser.id) {
      return json(res, 403, { error: 'Forbidden' });
    }
    db.prepare('DELETE FROM fridge_notes WHERE id = ?').run(id);
    return json(res, 200, { ok: true });
  }

  // ==========================================================================
  // 10. OVERVIEW DASHBOARD SUMMARY (Today's Meals, Shared Shopping & Fridge Notes)
  // ==========================================================================
  if (method === 'GET' && pathname === '/api/overview') {
    const now = new Date();
    const today = now.toISOString().slice(0, 10);
    const tomorrow = new Date(now.getTime() + 86400000).toISOString().slice(0, 10);

    const sharedItems = db.prepare(`
      SELECT id, name, quantity, category, is_checked
      FROM shopping_items
      WHERE list_scope = 'shared' AND is_checked = 0
      ORDER BY id DESC
      LIMIT 8
    `).all().map(r => ({ ...r, is_checked: Boolean(r.is_checked) }));

    const sharedTotal = db.prepare(`
      SELECT COUNT(*) AS cnt FROM shopping_items
      WHERE list_scope = 'shared' AND is_checked = 0
    `).get().cnt;

    const mealRows = db.prepare(`
      SELECT mp.plan_date, mp.slot, mp.custom_title, mp.notes,
             mr.title AS recipe_title, mr.icon AS recipe_icon
      FROM meal_plan mp
      LEFT JOIN meal_recipes mr ON mr.id = mp.recipe_id
      WHERE mp.plan_date IN (?, ?)
    `).all(today, tomorrow);

    const pickMeal = (dateStr, slot) => {
      const m = mealRows.find(r => r.plan_date === dateStr && r.slot === slot);
      if (!m) return null;
      return {
        title: m.recipe_title || m.custom_title || '',
        icon: m.recipe_icon || '🍽️',
        notes: m.notes || '',
      };
    };

    const fridgeNotes = db.prepare(`
      SELECT n.id, n.title, n.body, n.color, n.is_pinned, n.magnet_emoji, n.updated_at,
             cu.name AS created_by_name, cu.avatar AS created_by_avatar
      FROM fridge_notes n
      LEFT JOIN users cu ON cu.id = n.created_by
      WHERE n.list_scope = 'shared'
      ORDER BY n.is_pinned DESC, n.updated_at DESC, n.id DESC
      LIMIT 4
    `).all().map(r => ({ ...r, is_pinned: Boolean(r.is_pinned) }));

    const petOnRow = db.prepare(`SELECT value FROM settings WHERE key = 'pet_care_enabled'`).get();
    const petCareOn = !petOnRow || petOnRow.value !== '0';

    return json(res, 200, {
      today,
      tomorrow,
      shopping_shared: sharedItems,
      shopping_shared_total: sharedTotal,
      today_meals: {
        breakfast: pickMeal(today, 'breakfast'),
        lunch: pickMeal(today, 'lunch'),
        dinner: pickMeal(today, 'dinner'),
      },
      tomorrow_meals: {
        breakfast: pickMeal(tomorrow, 'breakfast'),
        lunch: pickMeal(tomorrow, 'lunch'),
        dinner: pickMeal(tomorrow, 'dinner'),
      },
      fridge_notes: fridgeNotes,
      hub: getHubOverviewSummary(db, petCareOn),
    });
  }

  return false;
}

module.exports = {
  recordPulldexEntry,
  handleExtrasApi,
};
