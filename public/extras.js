'use strict';

// ============================================================================
// HouseQuest Extras UI Module:
// - Shopping Staples ("Usual Shop" 1-tap presets)
// - Weekly Meal Planner + Recipe Library -> 1-Click Shared Shopping List
// - Vault Set Binder / Pulldex & Player-to-Player Card Trading / Gifting
// - Admin Undo in Household Log
// - Admin Webhook Alerts & One-Click Backup / Restore
// ============================================================================

state.shoppingStaples = [];
state.mealsWeekStart = '';
state.mealsData = null;
state.vaultSubTab = 'cards'; // 'cards' | 'pulldex' | 'trades'
state.pulldexData = null;
state.pulldexSearch = '';
state.pulldexSetId = '';
state.tradesData = [];

// ============================================================================
// 1. SHOPPING STAPLES ("USUAL SHOP" 1-TAP PRESETS)
// ============================================================================
async function fetchShoppingStaples() {
  try {
    const res = await api('/api/shopping/staples');
    state.shoppingStaples = res.staples || [];
  } catch {}
}

function renderShoppingStaplesSection() {
  const staples = state.shoppingStaples || [];
  const scope = state.shoppingScope === 'private' && !isHouseholdAccount() ? 'private' : 'shared';
  const chips = staples.length
    ? staples
        .map(
          st => `
        <div class="staple-chip">
          <button type="button" class="staple-add-btn" onclick="addStapleToShopping(${st.id})" title="Add ${esc(st.name)} to ${scope === 'private' ? 'Private' : 'Shared'} list">
            <span>${getShoppingCatIcon(st.category)}</span>
            <span>${esc(st.name)}</span>
            ${st.quantity ? `<span class="muted-xs mono">(${esc(st.quantity)})</span>` : ''}
            <span style="color:var(--text-green);font-weight:900;">+</span>
          </button>
          <button type="button" class="staple-del-btn" onclick="deleteShoppingStaple(${st.id})" title="Remove staple">×</button>
        </div>`
        )
        .join('')
    : `<span class="muted-xs">No staples saved yet — pin your weekly essentials for 1-tap adding!</span>`;

  return `
    <div class="card" style="margin-bottom:16px;padding:12px 14px;">
      <div style="display:flex;justify-content:space-between;align-items:center;gap:8px;flex-wrap:wrap;margin-bottom:8px;">
        <div style="font-weight:800;font-size:0.88rem;">⭐ Quick Staples <span class="muted-xs" style="font-weight:500;">(1-tap add to ${scope === 'private' ? 'Private' : 'Shared'} list)</span></div>
        <button type="button" class="btn btn-xs" onclick="openAddStapleModal()">+ Add Staple</button>
      </div>
      <div class="staples-wrap">${chips}</div>
    </div>`;
}

async function addStapleToShopping(stapleId) {
  const scope = state.shoppingScope === 'private' && !isHouseholdAccount() ? 'private' : 'shared';
  try {
    const res = await api(`/api/shopping/staples/${stapleId}/add`, {
      method: 'POST',
      body: JSON.stringify({ list_scope: scope }),
    });
    if (res.already_on_list) {
      toast(`${res.name} is already on the list!`);
    } else {
      toast(`Added ${res.name} to ${scope === 'private' ? 'Private' : 'Shared'} list!`);
      await fetchShopping();
      renderCurrentTab();
    }
  } catch (err) {
    toast(err.message, 'error');
  }
}

function openAddStapleModal() {
  openModal(`
    <h2 style="font-family:'Space Grotesk',sans-serif;margin-bottom:12px;">⭐ Add Weekly Shopping Staple</h2>
    <form onsubmit="submitNewStaple(event)">
      <div class="form-group">
        <label>Item Name</label>
        <input name="name" placeholder="e.g. Semi-skimmed Milk, Oat Milk, Dishwasher Tablets" maxlength="120" required />
      </div>
      <div class="form-row">
        <div class="form-group">
          <label>Default Quantity (optional)</label>
          <input name="quantity" placeholder="e.g. 2 pints, 1 pack" maxlength="40" />
        </div>
        <div class="form-group">
          <label>Category</label>
          <select name="category">
            ${SHOPPING_CATEGORIES.map(c => `<option value="${esc(c.id)}">${esc(c.label)}</option>`).join('')}
          </select>
        </div>
      </div>
      <div style="display:flex;justify-content:flex-end;gap:8px;margin-top:14px;">
        <button type="button" class="btn" onclick="closeModal()">Cancel</button>
        <button type="submit" class="btn btn-primary">Save Staple</button>
      </div>
    </form>
  `);
}

async function submitNewStaple(e) {
  e.preventDefault();
  const fd = new FormData(e.target);
  try {
    await api('/api/shopping/staples', {
      method: 'POST',
      body: JSON.stringify({
        name: fd.get('name'),
        quantity: fd.get('quantity'),
        category: fd.get('category'),
      }),
    });
    closeModal();
    toast('Staple saved!');
    await fetchShoppingStaples();
    renderCurrentTab();
  } catch (err) {
    toast(err.message, 'error');
  }
}

async function deleteShoppingStaple(stapleId) {
  try {
    await api(`/api/shopping/staples/${stapleId}`, { method: 'DELETE' });
    await fetchShoppingStaples();
    renderCurrentTab();
  } catch (err) {
    toast(err.message, 'error');
  }
}

// ============================================================================
// 2. WEEKLY MEAL PLANNER + RECIPE LIBRARY -> 1-CLICK SHARED SHOPPING LIST
// ============================================================================
async function fetchMeals(weekStart = state.mealsWeekStart) {
  try {
    const q = weekStart ? `?week_start=${encodeURIComponent(weekStart)}` : '';
    const res = await api(`/api/meals${q}`);
    state.mealsData = res;
    state.mealsWeekStart = res.week_start;
  } catch (err) {
    toast(err.message, 'error');
  }
}

async function shiftMealsWeek(deltaDays) {
  const cur = state.mealsWeekStart || isoDateOffset(0);
  const d = new Date(`${cur}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + deltaDays);
  await fetchMeals(d.toISOString().slice(0, 10));
  renderCurrentTab();
}

async function goToThisMealsWeek() {
  await fetchMeals('');
  renderCurrentTab();
}

function renderMealsView() {
  const md = state.mealsData;
  if (!md) {
    return `<div class="loading-screen"><div class="spinner"></div><p>Loading Weekly Meal Planner...</p></div>`;
  }

  const sub = typeof hubState !== 'undefined' ? (hubState.mealsSubTab || 'plan') : 'plan';
  const today = isoDateOffset(0);
  const planMap = new Map();
  for (const p of md.plan || []) {
    planMap.set(`${p.plan_date}:${p.slot}`, p);
  }

  const dayCards = (md.days || [])
    .map(ds => {
      const dt = new Date(`${ds}T00:00:00Z`);
      const wd = dt.toLocaleDateString('en-GB', { weekday: 'short', timeZone: 'UTC' });
      const dayNum = dt.toLocaleDateString('en-GB', { day: 'numeric', month: 'short', timeZone: 'UTC' });
      const dinner = planMap.get(`${ds}:dinner`);
      const lunch = planMap.get(`${ds}:lunch`);
      const isToday = ds === today;

      return `
        <div class="meal-day-card ${isToday ? 'is-today' : ''}">
          <div class="meal-day-head">
            <span style="font-weight:800;">${wd} <span class="muted-xs" style="font-weight:600;">${dayNum}</span></span>
            ${isToday ? `<span class="tag-pill tag-daily" style="font-size:0.62rem;">Today</span>` : ''}
          </div>

          <button type="button" class="meal-slot-btn ${dinner ? 'has-meal' : ''}" onclick="openPlanMealModal('${ds}', 'dinner')">
            <span class="meal-slot-tag">🌙 Dinner</span>
            ${
              dinner
                ? `<div class="meal-slot-title">${esc(dinner.display_icon)} ${esc(dinner.display_title)}</div>
                   ${dinner.ingredients?.length ? `<div class="muted-xs" style="font-size:0.68rem;">${dinner.ingredients.length} ingredients</div>` : ''}`
                : `<div class="muted-xs">+ Pick dinner...</div>`
            }
          </button>

          <button type="button" class="meal-slot-btn is-secondary ${lunch ? 'has-meal' : ''}" onclick="openPlanMealModal('${ds}', 'lunch')">
            <span class="meal-slot-tag">☀️ Lunch</span>
            ${
              lunch
                ? `<div class="meal-slot-title" style="font-size:0.82rem;">${esc(lunch.display_icon)} ${esc(lunch.display_title)}</div>`
                : `<div class="muted-xs" style="font-size:0.72rem;">+ Optional lunch</div>`
            }
          </button>
        </div>`;
    })
    .join('');

  const rSearch = typeof hubState !== 'undefined' ? (hubState.recipeSearch || '').trim().toLowerCase() : '';
  const rCat = typeof hubState !== 'undefined' ? (hubState.recipeCategory || 'all') : 'all';
  const filteredRecipes = (md.recipes || []).filter(rec => {
    if (rCat !== 'all' && rec.category !== rCat) return false;
    if (!rSearch) return true;
    return [rec.title, rec.category, rec.notes, rec.tags, ...(rec.ingredients || []).map(i => i.name)]
      .some(s => String(s || '').toLowerCase().includes(rSearch));
  });

  const recipeCards = filteredRecipes.length
    ? filteredRecipes
        .map(rec => `
          <div class="card recipe-card">
            <div style="display:flex;justify-content:space-between;align-items:flex-start;gap:8px;">
              <div style="display:flex;align-items:center;gap:8px;min-width:0;">
                <span style="font-size:1.5rem;">${esc(rec.icon || '🍽️')}</span>
                <div style="min-width:0;">
                  <div style="font-weight:800;font-size:0.96rem;">${esc(rec.title)}</div>
                  <div class="muted-xs">
                    ${esc(rec.category || 'Dinner')}
                    ${rec.prep_mins ? ` • ⏱️ ${rec.prep_mins}m` : ''}
                    ${rec.servings ? ` • 🍽️ ${rec.servings}` : ''}
                    • ${(rec.ingredients || []).length} ing.
                  </div>
                </div>
              </div>
              <div style="display:flex;gap:4px;flex-shrink:0;">
                ${rec.instructions ? `<button class="btn btn-xs" onclick="openViewRecipeModal(${rec.id})" title="View cooking steps">📖</button>` : ''}
                <button class="btn btn-xs" onclick="openRecipeModal(${rec.id})" title="Edit recipe">✏️</button>
                <button class="btn btn-xs" onclick="deleteMealRecipe(${rec.id})" title="Delete recipe">✕</button>
              </div>
            </div>
            ${rec.notes ? `<div class="muted-xs" style="margin-top:6px;">${esc(rec.notes)}</div>` : ''}
            ${
              (rec.ingredients || []).length
                ? `<div class="recipe-ing-list">
                     ${rec.ingredients.map(i => `<span class="recipe-ing-pill">${esc(i.name)}${i.quantity ? ` (${esc(i.quantity)})` : ''}</span>`).join('')}
                   </div>`
                : ''
            }
            <div style="margin-top:10px;display:flex;gap:6px;flex-wrap:wrap;">
              <button class="btn btn-gold btn-xs" onclick="sendRecipeToShopping(${rec.id})">🛒 Add Missing to Shop</button>
              <button class="btn btn-primary btn-xs" onclick="openQuickScheduleRecipeModal(${rec.id})">📅 Plan Meal</button>
            </div>
          </div>`)
        .join('')
    : `<div class="card muted" style="text-align:center;padding:28px;">No recipes matching this view — click <strong>+ Add Recipe</strong> to build your household cookbook!</div>`;

  const subTabsHtml = `
    <div class="hub-subtab-bar">
      <button type="button" class="hub-subtab-btn ${sub === 'plan' ? 'active' : ''}" onclick="setMealsSubTab('plan')">📅 Weekly Plan</button>
      <button type="button" class="hub-subtab-btn ${sub === 'recipes' ? 'active' : ''}" onclick="setMealsSubTab('recipes')">📖 Recipe Book (${(md.recipes || []).length})</button>
      <button type="button" class="hub-subtab-btn ${sub === 'pantry' ? 'active' : ''}" onclick="setMealsSubTab('pantry')">🥫 Pantry &amp; Freezer</button>
    </div>
  `;

  if (sub === 'pantry') {
    return `
      <div class="section-head">
        <div>
          <h1 class="section-title">🍽️ Meals, Recipes &amp; Pantry</h1>
          <p class="section-sub">Plan weekly meals, save household recipes, and track what’s in your freezer &amp; cupboards.</p>
        </div>
      </div>
      ${subTabsHtml}
      ${typeof renderPantrySubView === 'function' ? renderPantrySubView() : ''}
    `;
  }

  return `
    <div class="section-head">
      <div>
        <h1 class="section-title">🍽️ Meals, Recipes &amp; Pantry</h1>
        <p class="section-sub">Plan your week's meals, save family recipes with steps, and send missing ingredients straight to Shopping.</p>
      </div>
      <div style="display:flex;gap:8px;flex-wrap:wrap;">
        <button class="btn btn-gold" onclick="sendWeekMealsToShopping()">🛒 Send Week to Shopping</button>
        <button class="btn btn-fun" onclick="openDiscoverRecipesModal()">🔍 Discover Recipes Online</button>
        <button class="btn btn-primary" onclick="openRecipeModal(null)">+ Add Recipe</button>
      </div>
    </div>

    ${subTabsHtml}

    ${sub === 'plan' ? `
      <div class="card" style="margin-bottom:18px;padding:12px 14px;">
        <div style="display:flex;justify-content:space-between;align-items:center;gap:8px;flex-wrap:wrap;margin-bottom:12px;">
          <div style="display:flex;gap:6px;align-items:center;">
            <button class="btn btn-xs" onclick="shiftMealsWeek(-7)">‹ Prev Week</button>
            <button class="btn btn-xs" onclick="goToThisMealsWeek()">This Week</button>
            <button class="btn btn-xs" onclick="shiftMealsWeek(7)">Next Week ›</button>
          </div>
          <strong style="font-family:'Space Grotesk',sans-serif;font-size:0.95rem;">
            ${formatFriendlyDate(md.week_start)} — ${formatFriendlyDate(md.week_end)}
          </strong>
        </div>
        <div class="meal-week-grid">${dayCards}</div>
      </div>
    ` : ''}

    <div class="section-head" style="margin-bottom:12px;">
      <div>
        <h2 class="section-title" style="font-size:1.22rem;">📖 Household Recipe Book (${filteredRecipes.length})</h2>
        <p class="section-sub">Tap 🛒 to add only missing ingredients (automatically skips items already in your Pantry!).</p>
      </div>
      <div style="display:flex;gap:6px;flex-wrap:wrap;align-items:center;">
        <input class="fridge-search-input" style="max-width:190px;" placeholder="🔍 Search recipes..." value="${esc(rSearch)}"
               oninput="hubState.recipeSearch=this.value;renderCurrentTab();" />
        <select onchange="hubState.recipeCategory=this.value;renderCurrentTab();" style="padding:7px 9px;border-radius:9px;border:1px solid var(--border-strong);background:var(--input-bg);color:var(--text);font-size:0.82rem;">
          <option value="all" ${rCat === 'all' ? 'selected' : ''}>All Types</option>
          ${['Dinner', 'Lunch', 'Breakfast', 'Treat / Takeaway'].map(c => `<option value="${c}" ${rCat === c ? 'selected' : ''}>${c}</option>`).join('')}
        </select>
      </div>
    </div>

    <div class="recipes-grid">${recipeCards}</div>
  `;
}

function openViewRecipeModal(recipeId) {
  const rec = (state.mealsData?.recipes || []).find(r => Number(r.id) === Number(recipeId));
  if (!rec) return;
  openModal(`
    <h2 style="font-family:'Space Grotesk',sans-serif;margin-bottom:6px;">${esc(rec.icon || '🍽️')} ${esc(rec.title)}</h2>
    <div class="muted-xs" style="margin-bottom:12px;">
      ${esc(rec.category || 'Dinner')}${rec.prep_mins ? ` • ⏱️ ${rec.prep_mins} mins` : ''}${rec.servings ? ` • 🍽️ Serves ${rec.servings}` : ''}${rec.tags ? ` • 🏷️ ${esc(rec.tags)}` : ''}
    </div>
    ${(rec.ingredients || []).length ? `
      <div style="margin-bottom:12px;">
        <div style="font-weight:800;font-size:0.86rem;margin-bottom:6px;">Ingredients</div>
        <div class="recipe-ing-list">
          ${rec.ingredients.map(i => `<span class="recipe-ing-pill">${esc(i.name)}${i.quantity ? ` (${esc(i.quantity)})` : ''}</span>`).join('')}
        </div>
      </div>
    ` : ''}
    ${rec.instructions ? `
      <div style="margin-bottom:14px;">
        <div style="font-weight:800;font-size:0.86rem;margin-bottom:6px;">Method / Steps</div>
        <div style="white-space:pre-wrap;font-size:0.86rem;line-height:1.55;padding:10px 12px;border-radius:10px;background:var(--surface-inset);border:1px solid var(--border);">${esc(rec.instructions)}</div>
      </div>
    ` : ''}
    <div style="display:flex;justify-content:flex-end;gap:8px;flex-wrap:wrap;">
      <button type="button" class="btn btn-gold btn-sm" onclick="closeModal();sendRecipeToShopping(${rec.id})">🛒 Add Missing to Shop</button>
      <button type="button" class="btn btn-primary btn-sm" onclick="closeModal();openQuickScheduleRecipeModal(${rec.id})">📅 Schedule Meal</button>
      <button type="button" class="btn btn-sm" onclick="closeModal()">Close</button>
    </div>
  `);
}

function openQuickScheduleRecipeModal(recipeId) {
  const rec = (state.mealsData?.recipes || []).find(r => Number(r.id) === Number(recipeId));
  if (!rec) return;
  openModal(`
    <h2 style="font-family:'Space Grotesk',sans-serif;margin-bottom:6px;">📅 Schedule ${esc(rec.icon || '🍽️')} ${esc(rec.title)}</h2>
    <p class="muted-xs" style="margin-bottom:12px;">Pick which day and meal slot to add this recipe to your Meal Planner.</p>
    <form onsubmit="submitQuickScheduleRecipe(event, ${rec.id})">
      <div class="form-row">
        <div class="form-group">
          <label>Date *</label>
          ${renderDatePickerField('plan_date', isoDateOffset(0), true)}
        </div>
        <div class="form-group">
          <label>Meal Slot</label>
          <select name="slot">
            <option value="dinner" selected>🌙 Dinner</option>
            <option value="lunch">☀️ Lunch</option>
            <option value="breakfast">🌅 Breakfast</option>
          </select>
        </div>
      </div>
      <div style="display:flex;justify-content:flex-end;gap:8px;margin-top:12px;">
        <button type="button" class="btn" onclick="closeModal()">Cancel</button>
        <button type="submit" class="btn btn-primary">Add to Meal Plan</button>
      </div>
    </form>
  `);
}

async function submitQuickScheduleRecipe(e, recipeId) {
  e.preventDefault();
  const fd = new FormData(e.target);
  try {
    await api('/api/meals/plan', {
      method: 'PUT',
      body: JSON.stringify({ plan_date: fd.get('plan_date'), slot: fd.get('slot'), recipe_id: recipeId }),
    });
    closeModal();
    toast('📅 Recipe added to Meal Plan!', 'gold');
    await fetchMeals(state.mealsWeekStart);
    renderCurrentTab();
  } catch (err) {
    toast(err.message, 'error');
  }
}

function openPlanMealModal(planDate, slot) {
  const md = state.mealsData || { recipes: [], plan: [] };
  const existing = (md.plan || []).find(p => p.plan_date === planDate && p.slot === slot);
  const slotLabel = slot === 'lunch' ? '☀️ Lunch' : '🌙 Dinner';

  openModal(`
    <h2 style="font-family:'Space Grotesk',sans-serif;margin-bottom:6px;">${slotLabel} — ${formatFriendlyDate(planDate)}</h2>
    <p class="muted-xs" style="margin-bottom:14px;">Pick a saved household recipe (includes ingredients for shopping!) or enter a quick custom meal.</p>
    <form onsubmit="submitPlanMeal(event, '${planDate}', '${slot}')">
      <div class="form-group">
        <label>Choose Saved Recipe</label>
        <select name="recipe_id">
          <option value="">— Custom / No saved recipe —</option>
          ${(md.recipes || []).map(r => `<option value="${r.id}" ${Number(existing?.recipe_id) === Number(r.id) ? 'selected' : ''}>${esc(r.icon)} ${esc(r.title)}</option>`).join('')}
        </select>
      </div>
      <div class="form-group">
        <label>Or Custom Meal Name (e.g. Takeaway Night, Leftovers)</label>
        <input name="custom_title" value="${esc(existing?.custom_title || '')}" placeholder="Leave blank if using saved recipe above" maxlength="80" />
      </div>
      <div class="form-group">
        <label>Notes (optional)</label>
        <input name="notes" value="${esc(existing?.notes || '')}" placeholder="e.g. Defrost chicken in morning" maxlength="200" />
      </div>
      <div style="display:flex;justify-content:space-between;align-items:center;gap:8px;margin-top:16px;">
        ${existing ? `<button type="button" class="btn btn-danger btn-sm" onclick="clearPlannedMeal('${planDate}', '${slot}')">🗑️ Clear</button>` : '<span></span>'}
        <div style="display:flex;gap:8px;">
          <button type="button" class="btn" onclick="closeModal()">Cancel</button>
          <button type="submit" class="btn btn-primary">Save Meal</button>
        </div>
      </div>
    </form>
  `);
}

async function submitPlanMeal(e, planDate, slot) {
  e.preventDefault();
  const fd = new FormData(e.target);
  try {
    await api('/api/meals/plan', {
      method: 'PUT',
      body: JSON.stringify({
        plan_date: planDate,
        slot,
        recipe_id: fd.get('recipe_id') ? Number(fd.get('recipe_id')) : null,
        custom_title: String(fd.get('custom_title') || '').trim(),
        notes: String(fd.get('notes') || '').trim(),
      }),
    });
    closeModal();
    toast('Meal plan updated!');
    await fetchMeals(state.mealsWeekStart);
    renderCurrentTab();
  } catch (err) {
    toast(err.message, 'error');
  }
}

async function clearPlannedMeal(planDate, slot) {
  try {
    await api('/api/meals/plan', {
      method: 'PUT',
      body: JSON.stringify({ plan_date: planDate, slot, recipe_id: null, custom_title: '' }),
    });
    closeModal();
    toast('Meal slot cleared.');
    await fetchMeals(state.mealsWeekStart);
    renderCurrentTab();
  } catch (err) {
    toast(err.message, 'error');
  }
}

function openRecipeModal(recipeId, prefill = null) {
  const existing = recipeId ? (state.mealsData?.recipes || []).find(r => Number(r.id) === Number(recipeId)) : null;
  const src = existing || prefill || null;
  const ingLines = (src?.ingredients || [])
    .map(i => [i.name, i.quantity, i.category].filter(Boolean).join(' | '))
    .join('\n');

  openModal(`
    <div style="display:flex;justify-content:space-between;align-items:center;gap:8px;flex-wrap:wrap;margin-bottom:10px;">
      <h2 style="font-family:'Space Grotesk',sans-serif;margin:0;">${existing ? '✏️ Edit Recipe' : (prefill ? '✨ Import &amp; Customize Recipe' : '🍽️ Add Household Meal Recipe')}</h2>
      ${!existing ? `<button type="button" class="btn btn-fun btn-xs" onclick="openDiscoverRecipesModal()">🔍 Search Online / 🎲 Ideas</button>` : ''}
    </div>
    <form onsubmit="submitMealRecipe(event, ${existing ? existing.id : 'null'})">
      <div class="form-row">
        <div class="form-group">
          <label>Meal Name</label>
          <input name="title" value="${esc(src?.title || '')}" placeholder="e.g. Chicken Curry" maxlength="80" required />
        </div>
        <div class="form-group">
          <label>Emoji Icon</label>
          ${renderEmojiPickerField('icon', src?.icon || '🍝', 'rewards')}
        </div>
      </div>
      <div class="form-row">
        <div class="form-group">
          <label>Meal Type</label>
          <select name="category">
            ${['Dinner', 'Lunch', 'Breakfast', 'Treat / Takeaway'].map(c => `<option value="${c}" ${src?.category === c ? 'selected' : ''}>${c}</option>`).join('')}
          </select>
        </div>
        <div class="form-group">
          <label>Prep Time (mins) &amp; Servings</label>
          <div style="display:flex;gap:6px;">
            <input name="prep_mins" type="number" min="0" max="600" value="${src?.prep_mins || ''}" placeholder="Mins (e.g. 30)" />
            <input name="servings" type="number" min="1" max="24" value="${src?.servings || 2}" placeholder="Serves" style="max-width:92px;" />
          </div>
        </div>
      </div>
      <div class="form-group">
        <label>Quick Note / Tags (optional)</label>
        <input name="notes" value="${esc(src?.notes || '')}" placeholder="e.g. Kid-friendly, slow cooker, batch cook..." maxlength="240" />
      </div>
      <div class="form-group">
        <label>Ingredients (one per line: <code>Item | Quantity | Category</code>)</label>
        <textarea name="ingredients_text" rows="5" placeholder="Chicken breast | 500g | Meat & Fish&#10;Basmati rice | 1 bag | Pantry&#10;Onions | 2 | Produce">${esc(ingLines)}</textarea>
      </div>
      <div class="form-group">
        <label>Cooking Steps / Instructions (optional)</label>
        <textarea name="instructions" rows="5" maxlength="3000" placeholder="1. Fry onions until soft...&#10;2. Add spices and simmer 20 mins...">${esc(src?.instructions || '')}</textarea>
      </div>
      <div style="display:flex;justify-content:flex-end;gap:8px;margin-top:14px;">
        <button type="button" class="btn" onclick="closeModal()">Cancel</button>
        <button type="submit" class="btn btn-primary">${existing ? 'Save Changes' : 'Save Recipe'}</button>
      </div>
    </form>
  `);
}

// ============================================================================
// ONLINE RECIPE DISCOVERY (FREE THEMEALDB API — SEARCH, BROWSE & SURPRISE ME)
// ============================================================================
const discoverRecipesState = {
  query: '',
  category: '',
  loading: false,
  error: '',
  meals: [],
  previewMeal: null,
};

function openDiscoverRecipesModal(initialQuery = '') {
  discoverRecipesState.previewMeal = null;
  discoverRecipesState.error = '';
  if (initialQuery) discoverRecipesState.query = initialQuery;
  renderDiscoverRecipesModal();
  if (!discoverRecipesState.meals.length && !discoverRecipesState.loading) {
    runDiscoverRecipesSearch({ random: true });
  }
}

async function runDiscoverRecipesSearch({ query = null, category = null, random = false } = {}) {
  discoverRecipesState.loading = true;
  discoverRecipesState.error = '';
  discoverRecipesState.previewMeal = null;
  if (query !== null) {
    discoverRecipesState.query = String(query).trim();
    discoverRecipesState.category = '';
  } else if (category !== null) {
    discoverRecipesState.category = String(category);
    discoverRecipesState.query = '';
  } else if (random) {
    discoverRecipesState.query = '';
    discoverRecipesState.category = '';
  }
  renderDiscoverRecipesModal();

  try {
    let url = '/api/meals/discover?random=1';
    if (!random && discoverRecipesState.query) {
      url = `/api/meals/discover?q=${encodeURIComponent(discoverRecipesState.query)}`;
    } else if (!random && discoverRecipesState.category) {
      url = `/api/meals/discover?category=${encodeURIComponent(discoverRecipesState.category)}`;
    }
    const res = await api(url);
    discoverRecipesState.meals = res.meals || [];
  } catch (err) {
    discoverRecipesState.error = err.message;
    discoverRecipesState.meals = [];
  } finally {
    discoverRecipesState.loading = false;
    renderDiscoverRecipesModal();
  }
}

async function resolveDiscoveredMeal(extId) {
  const existing = discoverRecipesState.meals.find(m => m.external_id === String(extId));
  if (existing && !existing.needs_lookup) return existing;
  const res = await api(`/api/meals/discover/${encodeURIComponent(extId)}`);
  if (res.meal) {
    const idx = discoverRecipesState.meals.findIndex(m => m.external_id === String(extId));
    if (idx >= 0) discoverRecipesState.meals[idx] = res.meal;
    return res.meal;
  }
  throw new Error('Could not load recipe details');
}

async function previewDiscoveredRecipe(extId) {
  try {
    discoverRecipesState.loading = true;
    renderDiscoverRecipesModal();
    const meal = await resolveDiscoveredMeal(extId);
    discoverRecipesState.previewMeal = meal;
  } catch (err) {
    toast(err.message, 'error');
  } finally {
    discoverRecipesState.loading = false;
    renderDiscoverRecipesModal();
  }
}

async function customizeDiscoveredRecipe(extId) {
  try {
    const meal = await resolveDiscoveredMeal(extId);
    openRecipeModal(null, meal);
  } catch (err) {
    toast(err.message, 'error');
  }
}

async function importDiscoveredRecipe(extId, alsoSendToShopping = false) {
  try {
    const meal = await resolveDiscoveredMeal(extId);
    const created = await api('/api/meals/recipes', {
      method: 'POST',
      body: JSON.stringify({
        title: meal.title,
        icon: meal.icon,
        category: meal.category,
        prep_mins: meal.prep_mins || 30,
        servings: meal.servings || 4,
        notes: meal.notes,
        tags: meal.tags || '',
        instructions: meal.instructions,
        ingredients: meal.ingredients,
      }),
    });
    if (alsoSendToShopping && created?.id) {
      const shopRes = await api(`/api/meals/recipes/${created.id}/send-to-shopping`, { method: 'POST', body: '{}' });
      const extras = [];
      if (shopRes.skipped) extras.push(`${shopRes.skipped} already on list`);
      if (shopRes.skipped_pantry) extras.push(`${shopRes.skipped_pantry} in Pantry`);
      toast(`📖 Saved ${meal.title} & added ${shopRes.added} ingredients to Shopping List!${extras.length ? ` (${extras.join(', ')})` : ''}`, 'gold');
    } else {
      toast(`📖 Saved "${meal.title}" to your Household Recipe Book!`, 'gold');
    }
    await Promise.all([fetchMeals(state.mealsWeekStart), refreshAll(true)]);
    renderCurrentTab();
  } catch (err) {
    toast(err.message, 'error');
  }
}

function submitDiscoverSearchForm(e) {
  e.preventDefault();
  const q = new FormData(e.target).get('q') || '';
  runDiscoverRecipesSearch({ query: String(q) });
}

function renderDiscoverRecipesModal() {
  const st = discoverRecipesState;
  const quickCats = [
    { id: 'Chicken', label: '🍗 Chicken' },
    { id: 'Pasta', label: '🍝 Pasta' },
    { id: 'Beef', label: '🥩 Beef' },
    { id: 'Seafood', label: '🐟 Seafood' },
    { id: 'Vegetarian', label: '🥗 Vegetarian' },
    { id: 'Breakfast', label: '🍳 Breakfast' },
    { id: 'Dessert', label: '🍰 Dessert' },
  ];

  if (st.previewMeal) {
    const m = st.previewMeal;
    openModal(`
      <div style="display:flex;justify-content:space-between;align-items:center;gap:8px;margin-bottom:10px;flex-wrap:wrap;">
        <button type="button" class="btn btn-xs" onclick="discoverRecipesState.previewMeal=null;renderDiscoverRecipesModal();">‹ Back to Results</button>
        <button type="button" class="btn btn-xs" onclick="closeModal()">✕</button>
      </div>
      <div style="display:flex;gap:14px;align-items:center;flex-wrap:wrap;margin-bottom:12px;">
        ${m.thumb ? `<img src="${esc(m.thumb)}" alt="${esc(m.title)}" style="width:92px;height:92px;border-radius:14px;object-fit:cover;border:1px solid var(--border-strong);flex-shrink:0;" />` : ''}
        <div style="min-width:0;flex:1;">
          <h2 style="font-family:'Space Grotesk',sans-serif;font-size:1.3rem;margin:0;">${esc(m.icon)} ${esc(m.title)}</h2>
          <div class="muted-xs" style="margin-top:3px;">${esc(m.notes || m.category)} • ${(m.ingredients || []).length} ingredients</div>
          <div style="display:flex;gap:6px;flex-wrap:wrap;margin-top:10px;">
            <button type="button" class="btn btn-gold btn-xs" onclick="importDiscoveredRecipe('${esc(m.external_id)}', true)">🛒 Save + Add to Shop</button>
            <button type="button" class="btn btn-primary btn-xs" onclick="importDiscoveredRecipe('${esc(m.external_id)}', false)">💾 Save to Recipe Book</button>
            <button type="button" class="btn btn-xs" onclick="customizeDiscoveredRecipe('${esc(m.external_id)}')">✏️ Customize First</button>
          </div>
        </div>
      </div>
      <div style="margin-bottom:12px;">
        <div style="font-weight:800;font-size:0.86rem;margin-bottom:6px;">Ingredients</div>
        <div class="recipe-ing-list">
          ${(m.ingredients || []).map(i => `<span class="recipe-ing-pill">${esc(i.name)}${i.quantity ? ` (${esc(i.quantity)})` : ''}</span>`).join('')}
        </div>
      </div>
      ${m.instructions ? `
        <div>
          <div style="font-weight:800;font-size:0.86rem;margin-bottom:6px;">How to Make It</div>
          <div style="white-space:pre-wrap;font-size:0.84rem;line-height:1.55;max-height:240px;overflow-y:auto;padding:10px 12px;border-radius:10px;background:var(--surface-inset);border:1px solid var(--border);">${esc(m.instructions)}</div>
        </div>
      ` : ''}
    `, false, true);
    return;
  }

  const resultsHtml = st.loading
    ? `<div style="text-align:center;padding:34px 12px;"><div class="spinner" style="margin:0 auto 10px;"></div><div class="muted-xs">Searching free recipe library…</div></div>`
    : st.error
    ? `<div class="auth-error-banner">${esc(st.error)}</div>`
    : !st.meals.length
    ? `<div class="muted-xs" style="text-align:center;padding:28px 12px;">No recipes found for "${esc(st.query)}" — try another ingredient or tap <strong>🎲 Surprise Me!</strong></div>`
    : `
      <div class="discover-recipe-grid">
        ${st.meals.map(m => `
          <div class="discover-recipe-card">
            ${m.thumb ? `<img class="discover-recipe-thumb" src="${esc(m.thumb)}" alt="${esc(m.title)}" loading="lazy" />` : ''}
            <div style="padding:10px;display:flex;flex-direction:column;gap:6px;flex:1;">
              <div style="font-weight:800;font-size:0.9rem;line-height:1.25;">${esc(m.icon)} ${esc(m.title)}</div>
              <div class="muted-xs">
                ${esc(m.notes || m.category)}${m.ingredients?.length ? ` • ${m.ingredients.length} ingredients` : ''}
              </div>
              <div style="display:flex;gap:5px;flex-wrap:wrap;margin-top:auto;padding-top:4px;">
                <button type="button" class="btn btn-xs" onclick="previewDiscoveredRecipe('${esc(m.external_id)}')">👁️ View</button>
                <button type="button" class="btn btn-primary btn-xs" onclick="importDiscoveredRecipe('${esc(m.external_id)}', false)">💾 Save</button>
                <button type="button" class="btn btn-gold btn-xs" onclick="importDiscoveredRecipe('${esc(m.external_id)}', true)" title="Save recipe &amp; add missing ingredients to Shared Shopping List">🛒 +Shop</button>
                <button type="button" class="btn btn-xs" onclick="customizeDiscoveredRecipe('${esc(m.external_id)}')" title="Load into Add Recipe form to edit first">✏️</button>
              </div>
            </div>
          </div>
        `).join('')}
      </div>
    `;

  openModal(`
    <div style="display:flex;justify-content:space-between;align-items:center;gap:8px;margin-bottom:8px;">
      <div>
        <h2 style="font-family:'Space Grotesk',sans-serif;font-size:1.3rem;margin:0;">🔍 Discover Online Recipes</h2>
        <div class="muted-xs">Powered by TheMealDB (free) — pull full ingredients, shopping lists &amp; cooking steps in 1 click!</div>
      </div>
      <button type="button" class="btn btn-xs" onclick="closeModal()">✕</button>
    </div>

    <form onsubmit="submitDiscoverSearchForm(event)" style="display:flex;gap:6px;flex-wrap:wrap;margin-bottom:10px;">
      <input name="q" value="${esc(st.query)}" placeholder="Search e.g. curry, pasta, tacos, chicken, soup..." maxlength="60"
             style="flex:1 1 200px;padding:9px 11px;border-radius:10px;border:1px solid var(--border-strong);background:var(--input-bg);color:var(--text);" />
      <button type="submit" class="btn btn-primary btn-sm">🔍 Search</button>
      <button type="button" class="btn btn-fun btn-sm" onclick="runDiscoverRecipesSearch({ random: true })">🎲 Surprise Me!</button>
    </form>

    <div style="display:flex;gap:5px;flex-wrap:wrap;margin-bottom:12px;">
      ${quickCats.map(c => `
        <button type="button" class="btn btn-xs ${st.category === c.id ? 'btn-gold' : ''}" onclick="runDiscoverRecipesSearch({ category: '${c.id}' })">${c.label}</button>
      `).join('')}
    </div>

    <div style="max-height:56vh;overflow-y:auto;padding-right:2px;">
      ${resultsHtml}
    </div>
  `, false, true);
}

async function submitMealRecipe(e, recipeId) {
  e.preventDefault();
  const fd = new FormData(e.target);
  const rawLines = String(fd.get('ingredients_text') || '').split('\n');
  const ingredients = rawLines
    .map(line => line.split('|').map(s => s.trim()))
    .filter(parts => parts[0])
    .map(([name, quantity = '', category = 'Groceries']) => ({
      name,
      quantity,
      category: category || 'Groceries',
    }));

  const payload = {
    title: fd.get('title'),
    icon: fd.get('icon'),
    category: fd.get('category'),
    prep_mins: Number(fd.get('prep_mins')) || 0,
    servings: Number(fd.get('servings')) || 2,
    notes: fd.get('notes'),
    instructions: fd.get('instructions'),
    ingredients,
  };

  try {
    if (recipeId) {
      await api(`/api/meals/recipes/${recipeId}`, { method: 'PATCH', body: JSON.stringify(payload) });
      toast('Recipe updated!');
    } else {
      await api('/api/meals/recipes', { method: 'POST', body: JSON.stringify(payload) });
      toast('Recipe added!');
    }
    closeModal();
    await fetchMeals(state.mealsWeekStart);
    renderCurrentTab();
  } catch (err) {
    toast(err.message, 'error');
  }
}

async function deleteMealRecipe(recipeId) {
  if (!confirm('Delete this saved meal recipe?')) return;
  try {
    await api(`/api/meals/recipes/${recipeId}`, { method: 'DELETE' });
    toast('Recipe deleted.');
    await fetchMeals(state.mealsWeekStart);
    renderCurrentTab();
  } catch (err) {
    toast(err.message, 'error');
  }
}

async function sendRecipeToShopping(recipeId) {
  try {
    const res = await api(`/api/meals/recipes/${recipeId}/send-to-shopping`, { method: 'POST', body: '{}' });
    const extras = [];
    if (res.skipped) extras.push(`${res.skipped} already on list`);
    if (res.skipped_pantry) extras.push(`${res.skipped_pantry} stocked in Pantry`);
    toast(`🛒 Added ${res.added} ingredient${res.added === 1 ? '' : 's'} for ${res.recipe_title} to Shared Shopping List!${extras.length ? ` (${extras.join(', ')})` : ''}`, 'gold');
    await refreshAll(true);
  } catch (err) {
    toast(err.message, 'error');
  }
}

async function sendWeekMealsToShopping() {
  try {
    const res = await api('/api/meals/plan/send-to-shopping', {
      method: 'POST',
      body: JSON.stringify({ week_start: state.mealsWeekStart }),
    });
    if (res.meals_count === 0) {
      toast('No saved recipes planned for this week yet — tap a day to assign a meal!', 'error');
      return;
    }
    toast(`🛒 Added ${res.added} ingredient${res.added === 1 ? '' : 's'} from ${res.meals_count} planned meal${res.meals_count === 1 ? '' : 's'}!${res.skipped ? ` (${res.skipped} already on list)` : ''}`, 'gold');
    await refreshAll(true);
  } catch (err) {
    toast(err.message, 'error');
  }
}

// ============================================================================
// 3. VAULT SUB-TABS: SET BINDER (PULLDEX) + CARD TRADES & GIFTING
// ============================================================================
async function setVaultSubTab(sub) {
  state.vaultSubTab = sub;
  if (sub === 'pulldex') await fetchPulldex(state.pulldexSetId);
  if (sub === 'trades') await fetchTrades();
  if (sub === 'forge' || sub === 'cards') await fetchVault();
  renderCurrentTab();
}

async function fetchPulldex(setId = '') {
  try {
    state.pulldexSetId = setId || '';
    const q = setId ? `?set_id=${encodeURIComponent(setId)}` : '';
    state.pulldexData = await api(`/api/pulldex${q}`);
  } catch (err) {
    toast(err.message, 'error');
  }
}

async function fetchTrades() {
  try {
    const res = await api('/api/trades');
    state.tradesData = res.trades || [];
  } catch (err) {
    toast(err.message, 'error');
  }
}

function renderVaultSubTabBar() {
  const sub = state.vaultSubTab || 'cards';
  const pendingTrades = Number(state.data?.pending_trades_count || 0);
  return `
    <div class="admin-tabs" style="margin-bottom:16px;">
      <button class="btn ${sub === 'cards' ? 'btn-primary' : ''}" onclick="setVaultSubTab('cards')">💎 Card Vault</button>
      <button class="btn ${sub === 'pulldex' ? 'btn-primary' : ''}" onclick="setVaultSubTab('pulldex')">📖 Set Binder (Pulldex)</button>
      ${
        !isHouseholdAccount()
          ? `<button class="btn ${sub === 'forge' ? 'btn-primary' : ''}" onclick="setVaultSubTab('forge')">🔥 Trade-Up Forge</button>
             <button class="btn ${sub === 'trades' ? 'btn-primary' : ''}" onclick="setVaultSubTab('trades')">
               🔄 Trades &amp; Gifts ${pendingTrades > 0 ? `<span class="nav-badge" style="position:static;margin-left:4px;">${pendingTrades}</span>` : ''}
             </button>`
          : ''
      }
    </div>`;
}

function renderPulldexSubView() {
  const px = state.pulldexData;
  if (!px) return `<div class="loading-screen"><div class="spinner"></div><p>Loading Set Binder...</p></div>`;

  if (px.selected_set_id && Array.isArray(px.set_cards)) {
    const setMeta = (px.sets || []).find(s => s.set_id === px.selected_set_id) || { set_name: px.selected_set_id, pulled_cards: 0, total_cards: px.set_cards.length };
    const pct = setMeta.total_cards ? Math.round((setMeta.pulled_cards / setMeta.total_cards) * 100) : 0;

    return `
      <div class="card" style="margin-bottom:16px;">
        <div style="display:flex;justify-content:space-between;align-items:center;gap:10px;flex-wrap:wrap;">
          <div>
            <button class="btn btn-xs" onclick="fetchPulldex('').then(() => renderCurrentTab())">← All Sets</button>
            <h2 style="font-family:'Space Grotesk',sans-serif;margin-top:8px;">📖 ${esc(setMeta.set_name)}</h2>
            <div class="muted-xs">${setMeta.pulled_cards} / ${setMeta.total_cards} unique cards pulled (${pct}%) — cards stay logged even if sold!</div>
          </div>
          <div style="min-width:180px;">
            <div class="hp-bar-track"><div class="hp-bar-fill fill-healthy" style="width:${pct}%"></div></div>
          </div>
        </div>
      </div>

      <div class="pulldex-cards-grid">
        ${px.set_cards
          .map(c => {
            const fb = cardFallbackDataUri(c.name, c.set_name);
            return `
              <div class="pulldex-slot ${c.pulled ? 'is-pulled' : 'is-missing'}">
                <div class="pulldex-img-wrap">
                  <img src="${esc(c.image_url)}" alt="${esc(c.name)}" loading="lazy" onerror="this.onerror=null;this.src='${fb}'" />
                  ${c.pulled ? `<span class="pulldex-count-pill mono">×${c.pull_count}</span>` : `<span class="pulldex-miss-pill">Unpulled</span>`}
                </div>
                <div style="font-weight:700;font-size:0.78rem;margin-top:5px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;" title="${esc(c.name)}">${esc(c.name)}</div>
                <div class="muted-xs" style="font-size:0.68rem;">${c.pulled ? `${esc(c.best_grade || 'Raw')} • ${gbp(c.best_value_pence)}` : esc(c.rarity || 'Card')}</div>
              </div>`;
          })
          .join('')}
      </div>
    `;
  }

  const q = (state.pulldexSearch || '').trim().toLowerCase();
  const sets = (px.sets || []).filter(s => !q || s.set_name.toLowerCase().includes(q) || (s.series_name || '').toLowerCase().includes(q));
  const overallPct = px.total_catalog ? ((px.unique_pulled / px.total_catalog) * 100).toFixed(2) : '0.00';

  return `
    <div class="stats-row">
      <div class="stat-tile">
        <div class="stat-tile-label">Unique Cards Pulled</div>
        <div class="stat-tile-val mono" style="color:var(--text-gold);">${px.unique_pulled.toLocaleString()} <span class="muted-xs">/ ${px.total_catalog.toLocaleString()}</span></div>
      </div>
      <div class="stat-tile">
        <div class="stat-tile-label">Sets Started</div>
        <div class="stat-tile-val mono" style="color:var(--text-purple);">${px.sets_started} <span class="muted-xs">/ ${px.total_sets}</span></div>
      </div>
      <div class="stat-tile">
        <div class="stat-tile-label">Lifetime Completion</div>
        <div class="stat-tile-val mono" style="color:var(--text-green);">${overallPct}%</div>
      </div>
    </div>

    <div style="margin-bottom:14px;">
      <input type="text"
             placeholder="🔍 Search sets (e.g. Base Set, 151, Evolving Skies, Crown Zenith)..."
             value="${esc(state.pulldexSearch)}"
             oninput="state.pulldexSearch = this.value; renderCurrentTab();"
             style="width:100%;max-width:440px;padding:10px 13px;border-radius:10px;border:1px solid var(--border-strong);background:var(--input-bg);color:var(--text);" />
    </div>

    <div class="pulldex-sets-grid">
      ${sets
        .map(s => {
          const pct = s.total_cards ? Math.round((s.pulled_cards / s.total_cards) * 100) : 0;
          return `
            <button type="button" class="pulldex-set-card ${s.pulled_cards > 0 ? 'has-pulls' : ''}" onclick="fetchPulldex('${esc(s.set_id)}').then(() => renderCurrentTab())">
              <div style="display:flex;justify-content:space-between;align-items:center;gap:8px;">
                <strong style="font-size:0.9rem;text-align:left;">${esc(s.set_name)}</strong>
                <span class="mono" style="font-size:0.78rem;font-weight:800;color:${s.pulled_cards > 0 ? 'var(--text-gold)' : 'var(--text-muted)'};">${s.pulled_cards}/${s.total_cards}</span>
              </div>
              <div class="muted-xs" style="text-align:left;">${esc(s.series_name || 'Pokémon TCG')}</div>
              <div class="hp-bar-track" style="height:6px;margin-top:6px;">
                <div class="hp-bar-fill fill-healthy" style="width:${pct}%"></div>
              </div>
            </button>`;
        })
        .join('')}
    </div>
  `;
}

function renderTradesSubView() {
  const me = activeUser();
  const trades = state.tradesData || [];
  const others = realPlayers().filter(u => u.id !== me?.id);

  const renderCardMiniList = (cards) =>
    cards && cards.length
      ? `<div style="display:flex;gap:6px;flex-wrap:wrap;margin-top:6px;">
           ${cards.map(c => `<span class="tag-pill tag-daily" title="${esc(c.set_name)}">${esc(c.card_name)} (${esc(c.grade)} • ${gbp(c.market_value_pence)})</span>`).join('')}
         </div>`
      : `<span class="muted-xs">No cards</span>`;

  const tradeRows = trades.length
    ? trades
        .map(t => {
          const isIncoming = Number(t.to_user_id) === Number(me?.id);
          const isGift = (!t.requested_cards?.length && !t.requested_coins_pence);
          const statusColor = t.status === 'accepted' ? 'var(--text-green)' : t.status === 'pending' ? 'var(--text-gold)' : 'var(--text-red)';
          return `
            <div class="card" style="margin-bottom:12px;">
              <div style="display:flex;justify-content:space-between;align-items:center;gap:8px;flex-wrap:wrap;margin-bottom:8px;">
                <div style="font-weight:800;">
                  ${isGift ? '🎁' : '🔄'} ${esc(t.from_avatar)} ${esc(t.from_name)} ➔ ${esc(t.to_avatar)} ${esc(t.to_name)}
                  <span class="muted-xs" style="font-weight:600;">(${isIncoming ? 'Incoming' : 'Outgoing'})</span>
                </div>
                <span class="status-badge" style="color:${statusColor};border:1px solid ${statusColor};">${esc(t.status.toUpperCase())}</span>
              </div>
              <div class="two-col" style="gap:10px;margin-bottom:8px;">
                <div style="padding:10px;border-radius:10px;background:var(--surface-inset);">
                  <div class="muted-xs" style="font-weight:700;">${esc(t.from_name)} Sends:</div>
                  ${renderCardMiniList(t.offered_cards)}
                  ${t.offered_coins_pence ? `<div class="reward-chip mono" style="margin-top:6px;display:inline-block;">+${gbp(t.offered_coins_pence)}</div>` : ''}
                </div>
                <div style="padding:10px;border-radius:10px;background:var(--surface-inset);">
                  <div class="muted-xs" style="font-weight:700;">${esc(t.to_name)} Sends:</div>
                  ${isGift ? `<div class="muted-xs" style="margin-top:6px;">🎁 Free Gift (nothing requested)</div>` : renderCardMiniList(t.requested_cards)}
                  ${t.requested_coins_pence ? `<div class="reward-chip mono" style="margin-top:6px;display:inline-block;">+${gbp(t.requested_coins_pence)}</div>` : ''}
                </div>
              </div>
              ${t.message ? `<div class="activity-note" style="margin-bottom:10px;">📝 ${esc(t.message)}</div>` : ''}
              ${
                t.status === 'pending'
                  ? `<div style="display:flex;gap:8px;justify-content:flex-end;flex-wrap:wrap;">
                       ${
                         isIncoming
                           ? `<button class="btn btn-green btn-sm" onclick="respondTrade(${t.id}, 'accept')">✓ Accept ${isGift ? 'Gift' : 'Trade'}</button>
                              <button class="btn btn-danger btn-sm" onclick="respondTrade(${t.id}, 'decline')">✕ Decline</button>`
                           : `<button class="btn btn-sm" onclick="respondTrade(${t.id}, 'cancel')">Cancel Offer</button>`
                       }
                     </div>`
                  : ''
              }
            </div>`;
        })
        .join('')
    : `<div class="card muted" style="text-align:center;padding:34px;">No trade offers or card gifts yet — propose a trade with another household member!</div>`;

  return `
    <div style="display:flex;justify-content:space-between;align-items:center;gap:10px;flex-wrap:wrap;margin-bottom:14px;">
      <div>
        <h2 style="font-size:1.15rem;font-weight:800;">🔄 Player-to-Player Trades &amp; Gifts</h2>
        <p class="muted-xs">Swap duplicate pulls or gift cards directly to another member's Vault — zero extra coins created!</p>
      </div>
      ${others.length ? `<button class="btn btn-gold" onclick="openProposeTradeModal()">🤝 Propose Trade / Gift Card</button>` : ''}
    </div>
    ${tradeRows}
  `;
}

async function openProposeTradeModal(presetToUserId = null) {
  const me = activeUser();
  const others = realPlayers().filter(u => u.id !== me?.id);
  if (!others.length) return toast('Add another household member first to trade cards!', 'error');
  const targetId = presetToUserId || others[0].id;

  const [myVault, theirVault] = await Promise.all([
    api(`/api/vault?scope=mine`),
    api(`/api/vault?user_id=${targetId}`),
  ]);
  const myUnlocked = (myVault.cards || []).filter(c => !c.is_locked);
  const theirUnlocked = (theirVault.cards || []).filter(c => !c.is_locked);

  openModal(`
    <h2 style="font-family:'Space Grotesk',sans-serif;margin-bottom:6px;">🤝 Propose Card Trade or Gift</h2>
    <p class="muted-xs" style="margin-bottom:12px;">Leave their cards &amp; coins blank to send a <strong>🎁 Free Gift</strong>! (Locked cards cannot be traded.)</p>
    <form onsubmit="submitProposeTrade(event)">
      <div class="form-group">
        <label>Trade With</label>
        <select name="to_user_id" onchange="openProposeTradeModal(Number(this.value))">
          ${others.map(u => `<option value="${u.id}" ${Number(u.id) === Number(targetId) ? 'selected' : ''}>${esc(u.avatar)} ${esc(u.name)}</option>`).join('')}
        </select>
      </div>

      <div class="two-col" style="gap:12px;margin-bottom:12px;">
        <div>
          <label style="font-size:0.8rem;font-weight:800;display:block;margin-bottom:6px;">Your Unlocked Cards (${myUnlocked.length})</label>
          <div class="trade-card-picker">
            ${
              myUnlocked.length
                ? myUnlocked.map(c => `
                    <label class="trade-pick-row">
                      <input type="checkbox" name="offered_ids" value="${c.id}" style="width:auto;" />
                      <span>${esc(c.card_name)} <span class="muted-xs">(${esc(c.grade)} • ${gbp(c.market_value_pence)})</span></span>
                    </label>`).join('')
                : `<div class="muted-xs" style="padding:8px;">No unlocked cards in your Vault.</div>`
            }
          </div>
          <div class="form-group" style="margin-top:8px;">
            <label>Plus Coins You Offer (£)</label>
            <input name="offered_gbp" type="number" step="0.01" min="0" value="0.00" />
          </div>
        </div>

        <div>
          <label style="font-size:0.8rem;font-weight:800;display:block;margin-bottom:6px;">Their Unlocked Cards (${theirUnlocked.length})</label>
          <div class="trade-card-picker">
            ${
              theirUnlocked.length
                ? theirUnlocked.map(c => `
                    <label class="trade-pick-row">
                      <input type="checkbox" name="requested_ids" value="${c.id}" style="width:auto;" />
                      <span>${esc(c.card_name)} <span class="muted-xs">(${esc(c.grade)} • ${gbp(c.market_value_pence)})</span></span>
                    </label>`).join('')
                : `<div class="muted-xs" style="padding:8px;">No unlocked cards in their Vault.</div>`
            }
          </div>
          <div class="form-group" style="margin-top:8px;">
            <label>Plus Coins You Request (£)</label>
            <input name="requested_gbp" type="number" step="0.01" min="0" value="0.00" />
          </div>
        </div>
      </div>

      <div class="form-group">
        <label>Message (optional)</label>
        <input name="message" maxlength="200" placeholder="e.g. Trade for your duplicate Charizard?" />
      </div>

      <div style="display:flex;justify-content:flex-end;gap:8px;margin-top:12px;">
        <button type="button" class="btn" onclick="closeModal()">Cancel</button>
        <button type="submit" class="btn btn-gold">Send Trade / Gift Offer</button>
      </div>
    </form>
  `, { wide: true });
}

async function submitProposeTrade(e) {
  e.preventDefault();
  const fd = new FormData(e.target);
  const offered_vault_ids = fd.getAll('offered_ids').map(Number).filter(Boolean);
  const requested_vault_ids = fd.getAll('requested_ids').map(Number).filter(Boolean);
  try {
    const res = await api('/api/trades', {
      method: 'POST',
      body: JSON.stringify({
        to_user_id: Number(fd.get('to_user_id')),
        offered_vault_ids,
        requested_vault_ids,
        offered_coins_pence: Math.round(Number(fd.get('offered_gbp') || 0) * 100),
        requested_coins_pence: Math.round(Number(fd.get('requested_gbp') || 0) * 100),
        message: String(fd.get('message') || '').trim(),
      }),
    });
    closeModal();
    toast(res.is_gift ? '🎁 Card gift sent!' : '🔄 Trade offer sent!', 'gold');
    state.vaultSubTab = 'trades';
    await fetchTrades();
    renderCurrentTab();
  } catch (err) {
    toast(err.message, 'error');
  }
}

async function respondTrade(tradeId, action) {
  try {
    await api(`/api/trades/${tradeId}/${action}`, { method: 'POST', body: '{}' });
    toast(action === 'accept' ? '🎉 Trade accepted! Cards transferred!' : action === 'decline' ? 'Trade declined.' : 'Trade cancelled.', action === 'accept' ? 'gold' : 'info');
    await Promise.all([refreshAll(true), fetchTrades()]);
    renderCurrentTab();
  } catch (err) {
    toast(err.message, 'error');
  }
}

// ============================================================================
// 4. ADMIN UNDO RECENT CHORE / QUEST COMPLETION
// ============================================================================
async function undoActivityEntry(actId) {
  if (!isAdmin()) return;
  if (!confirm('Undo this completion? This reverses the coins/XP earned and restores the task HP/status.')) return;
  try {
    await api(`/api/admin/activity/${actId}/undo`, { method: 'POST', body: '{}' });
    toast('↩️ Completion undone and coins/XP reversed!', 'gold');
    await refreshAll(true);
  } catch (err) {
    toast(err.message, 'error');
  }
}

// ============================================================================
// 5. ADMIN WEBHOOK ALERTS & FULL BACKUP / RESTORE TAB
// ============================================================================
function renderAdminAlertsBackupTab() {
  const wh = state.data?.webhook_config || {
    enabled: false,
    url: '',
    type: 'discord',
    pushover_token: '',
    pushover_user: '',
    due_soon_hp_threshold: 25,
    events: {
      pact_risk: true,
      reward_redeem: true,
      big_pull: true,
      trade_offer: true,
      task_completed: true,
      task_due_soon: true,
    },
  };
  const thresh = Number(wh.due_soon_hp_threshold || 25);

  const rooms = state.data?.rooms || [];

  return `
    <div class="card" style="margin-bottom:16px;">
      <div style="display:flex;justify-content:space-between;align-items:flex-start;gap:12px;flex-wrap:wrap;margin-bottom:12px;">
        <div>
          <h2 style="font-size:1.15rem;font-weight:800;margin-bottom:4px;">🧹 House Cleanliness Reset (Start Clean 100% / Start Dirty 0%)</h2>
          <p class="muted-xs" style="line-height:1.5;max-width:740px;">
            Instantly set every chore across the whole house (or a single room) to <strong>100% HP (All Clean)</strong> or <strong>0% HP (All Dirty)</strong> — ideal for a fresh setup, post-spring-clean start, or resetting the board. Does not award coins/XP or delete any history.
          </p>
        </div>
      </div>

      <div style="display:flex;flex-wrap:wrap;align-items:flex-end;gap:12px;">
        <div class="form-group" style="margin-bottom:0;min-width:220px;flex:1;max-width:300px;">
          <label>Reset Scope</label>
          <select id="hq-reset-scope">
            <option value="">🏠 Whole House (All Rooms)</option>
            ${rooms.map(r => `<option value="${r.id}">${esc(r.icon || '🏠')} ${esc(r.name)} (${r.chores?.length || 0} chores)</option>`).join('')}
          </select>
        </div>

        <label style="display:flex;align-items:center;gap:7px;font-size:0.84rem;font-weight:600;cursor:pointer;padding:9px 0;">
          <input id="hq-reset-todos" type="checkbox" style="width:auto;" />
          Also reset To-Dos &amp; Recurring Quests (Whole House)
        </label>

        <div style="display:flex;gap:8px;flex-wrap:wrap;">
          <button type="button" class="btn btn-success btn-sm" onclick="runHouseCleanlinessReset('clean')">✨ Set All to 100% (Clean)</button>
          <button type="button" class="btn btn-danger btn-sm" onclick="runHouseCleanlinessReset('dirty')">🏚️ Set All to 0% (Dirty)</button>
        </div>
      </div>
    </div>

    <div class="two-col">
      <div class="card">
        <h2 style="font-size:1.15rem;font-weight:800;margin-bottom:6px;">🔔 Push / Webhook &amp; Telegram Notifications</h2>
        <p class="muted-xs" style="line-height:1.5;margin-bottom:12px;">
          Send instant alerts to <strong>Discord</strong>, <strong>Telegram</strong>, <strong>ntfy.sh</strong>, <strong>Pushover</strong>, <strong>Home Assistant</strong>, or directly to phones via <strong>Native PWA Push</strong>.
        </p>

        <div style="padding:10px 12px;border-radius:12px;background:var(--surface-inset);border:1px solid var(--border-strong);margin-bottom:14px;">
          <div style="display:flex;justify-content:space-between;align-items:center;gap:8px;flex-wrap:wrap;">
            <div>
              <div style="font-weight:800;font-size:0.86rem;">📱 Native Phone / Browser Push (No App Needed)</div>
              <div class="muted-xs">Subscribed on this account: <strong>${Number(state.data?.push_devices_count || 0)}</strong> device(s)</div>
            </div>
            <div style="display:flex;gap:6px;flex-wrap:wrap;">
              <button type="button" class="btn btn-primary btn-xs" onclick="enableNativeWebPush()">📱 Enable This Device</button>
              <button type="button" class="btn btn-gold btn-xs" onclick="sendTestNativePush()">Test Push</button>
              <button type="button" class="btn btn-xs" onclick="disableNativeWebPush()">Disable</button>
            </div>
          </div>
        </div>

        <form onsubmit="saveWebhookSettings(event)">
          <label style="display:flex;align-items:center;gap:8px;font-weight:700;font-size:0.88rem;margin-bottom:12px;cursor:pointer;">
            <input type="checkbox" name="enabled" value="1" ${wh.enabled ? 'checked' : ''} style="width:auto;" />
            Enable External Webhook / Telegram Notifications
          </label>
          <div class="form-row">
            <div class="form-group">
              <label>Provider Type</label>
              <select name="type">
                <option value="discord" ${wh.type === 'discord' ? 'selected' : ''}>Discord Webhook</option>
                <option value="telegram" ${wh.type === 'telegram' ? 'selected' : ''}>Telegram Bot</option>
                <option value="ntfy" ${wh.type === 'ntfy' ? 'selected' : ''}>ntfy Topic URL</option>
                <option value="pushover" ${wh.type === 'pushover' ? 'selected' : ''}>Pushover</option>
                <option value="generic" ${wh.type === 'generic' ? 'selected' : ''}>Home Assistant / Generic JSON</option>
              </select>
            </div>
            <div class="form-group">
              <label>Webhook URL (Discord / ntfy / HA)</label>
              <input name="url" value="${esc(wh.url || '')}" placeholder="https://discord.com/api/webhooks/... or https://ntfy.sh/myhouse" />
            </div>
          </div>
          <div class="form-row">
            <div class="form-group">
              <label>Telegram Bot Token (Telegram only)</label>
              <input name="telegram_bot_token" value="${esc(wh.telegram_bot_token || '')}" placeholder="123456:ABC-DEF..." />
            </div>
            <div class="form-group">
              <label>Telegram Chat ID (Telegram only)</label>
              <input name="telegram_chat_id" value="${esc(wh.telegram_chat_id || '')}" placeholder="-100123456789" />
            </div>
          </div>
          <div class="form-row">
            <div class="form-group">
              <label>Pushover App Token (Pushover only)</label>
              <input name="pushover_token" value="${esc(wh.pushover_token || '')}" placeholder="Optional" />
            </div>
            <div class="form-group">
              <label>Pushover User Key (Pushover only)</label>
              <input name="pushover_user" value="${esc(wh.pushover_user || '')}" placeholder="Optional" />
            </div>
          </div>
          <div class="form-group">
            <label>Notify On Events</label>
            <div style="display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:8px;margin-top:4px;font-size:0.84rem;">
              <label style="display:flex;align-items:center;gap:6px;cursor:pointer;"><input type="checkbox" name="ev_task_completed" value="1" ${wh.events?.task_completed !== false ? 'checked' : ''} style="width:auto;" /> ✅ Task Completed</label>
              <label style="display:flex;align-items:center;gap:6px;cursor:pointer;"><input type="checkbox" name="ev_task_due_soon" value="1" ${wh.events?.task_due_soon !== false ? 'checked' : ''} style="width:auto;" /> ⏰ Task Due Soon</label>
              <label style="display:flex;align-items:center;gap:6px;cursor:pointer;"><input type="checkbox" name="ev_pact_risk" value="1" ${wh.events?.pact_risk ? 'checked' : ''} style="width:auto;" /> ⚠️ Monthly Pact Broken</label>
              <label style="display:flex;align-items:center;gap:6px;cursor:pointer;"><input type="checkbox" name="ev_reward_redeem" value="1" ${wh.events?.reward_redeem ? 'checked' : ''} style="width:auto;" /> 🎁 Reward Redeemed</label>
              ${(typeof isPackArenaEnabled !== 'function' || isPackArenaEnabled()) ? `
                <label style="display:flex;align-items:center;gap:6px;cursor:pointer;"><input type="checkbox" name="ev_big_pull" value="1" ${wh.events?.big_pull ? 'checked' : ''} style="width:auto;" /> 🔥 Chase / GRAIL Pull</label>
                <label style="display:flex;align-items:center;gap:6px;cursor:pointer;"><input type="checkbox" name="ev_trade_offer" value="1" ${wh.events?.trade_offer ? 'checked' : ''} style="width:auto;" /> 🔄 Card Trade / Gift</label>
              ` : ''}
            </div>
          </div>
          <div class="form-group">
            <label>Due Soon Chore Alert Threshold</label>
            <select name="due_soon_hp_threshold">
              <option value="50" ${thresh === 50 ? 'selected' : ''}>≤ 50% HP (Early Warning)</option>
              <option value="25" ${thresh === 25 ? 'selected' : ''}>≤ 25% HP (Critical — Recommended)</option>
              <option value="15" ${thresh === 15 ? 'selected' : ''}>≤ 15% HP (Urgent)</option>
              <option value="10" ${thresh === 10 ? 'selected' : ''}>≤ 10% HP (Last Call)</option>
            </select>
            <div class="muted-xs" style="margin-top:4px;line-height:1.45;">
              Checked automatically every 10 minutes (plus quests due today or tomorrow). Deduplicated so each task only pings once per cycle (or daily if still overdue), and automatically paused during Whole-Household Holiday Mode.
            </div>
          </div>
          <div style="display:flex;gap:8px;flex-wrap:wrap;margin-top:12px;">
            <button type="submit" class="btn btn-primary btn-sm">💾 Save Webhook Settings</button>
            <button type="button" class="btn btn-gold btn-sm" onclick="sendTestWebhook()">🔔 Send Test Alert</button>
            <button type="button" class="btn btn-sm" onclick="runDueSoonWebhookCheck()">⏰ Check Due Soon Now</button>
          </div>
        </form>
      </div>

      <div class="card">
        <h2 style="font-size:1.15rem;font-weight:800;margin-bottom:6px;">💾 Full HouseQuest Backup &amp; Restore</h2>
        <p class="muted-xs" style="line-height:1.5;margin-bottom:14px;">
          Download a complete portable JSON snapshot of all household accounts, rooms, chores, quests, shopping lists, meal plans, card vaults, Pulldex binder, trades, packs, goals, and activity history.
        </p>
        <div style="margin-bottom:18px;">
          <a href="/api/admin/backup/export" download class="btn btn-gold" style="display:inline-flex;align-items:center;gap:6px;text-decoration:none;">
            ⬇️ Download Full Backup (.json)
          </a>
        </div>

        <div style="border-top:1px solid var(--border);padding-top:14px;">
          <h3 style="font-size:0.95rem;font-weight:800;margin-bottom:6px;">♻️ Restore from HouseQuest Backup</h3>
          <p class="muted-xs" style="margin-bottom:10px;color:var(--text-red);">
            Warning: Restoring replaces all current household data with the contents of the uploaded backup file.
          </p>
          <input id="hq-backup-file" type="file" accept=".json,application/json" style="margin-bottom:10px;" />
          <div>
            <button type="button" class="btn btn-danger btn-sm" onclick="restoreHouseQuestBackup()">♻️ Restore Selected Backup</button>
          </div>
        </div>
      </div>
    </div>
  `;
}

async function saveWebhookSettings(e) {
  e.preventDefault();
  const fd = new FormData(e.target);
  try {
    const res = await api('/api/admin/webhooks', {
      method: 'PATCH',
      body: JSON.stringify({
        enabled: fd.get('enabled') === '1',
        type: fd.get('type'),
        url: fd.get('url'),
        pushover_token: fd.get('pushover_token'),
        pushover_user: fd.get('pushover_user'),
        telegram_bot_token: fd.get('telegram_bot_token'),
        telegram_chat_id: fd.get('telegram_chat_id'),
        due_soon_hp_threshold: Number(fd.get('due_soon_hp_threshold') || 25),
        events: {
          task_completed: fd.get('ev_task_completed') === '1',
          task_due_soon: fd.get('ev_task_due_soon') === '1',
          pact_risk: fd.get('ev_pact_risk') === '1',
          reward_redeem: fd.get('ev_reward_redeem') === '1',
          big_pull: fd.get('ev_big_pull') === '1',
          trade_offer: fd.get('ev_trade_offer') === '1',
        },
      }),
    });
    state.data.webhook_config = res.config;
    toast('Webhook settings saved!', 'gold');
  } catch (err) {
    toast(err.message, 'error');
  }
}

async function sendTestWebhook() {
  try {
    await api('/api/admin/webhooks/test', { method: 'POST', body: '{}' });
    toast('🔔 Test notification sent cleanly!', 'gold');
  } catch (err) {
    toast(err.message, 'error');
  }
}

async function runDueSoonWebhookCheck() {
  try {
    const res = await api('/api/admin/webhooks/check-due', {
      method: 'POST',
      body: JSON.stringify({ force: true }),
    });
    if (res.sent) {
      toast(`⏰ Sent Due Soon alert for ${res.alerted_count} task(s)!`, 'gold');
    } else {
      toast(`⏰ ${res.reason || 'No tasks due soon right now.'}`, 'info');
    }
  } catch (err) {
    toast(err.message, 'error');
  }
}

async function runHouseCleanlinessReset(mode) {
  const scopeEl = document.getElementById('hq-reset-scope');
  const todosEl = document.getElementById('hq-reset-todos');
  const roomId = scopeEl?.value ? Number(scopeEl.value) : null;
  const scopeName = scopeEl?.options?.[scopeEl.selectedIndex]?.text || 'Whole House';
  const includeTodos = !roomId && Boolean(todosEl?.checked);

  const isClean = mode === 'clean';
  const msg = isClean
    ? `Set ${scopeName} to 100% HP (All Clean)?\n\nEvery chore in this scope will reset to 100% fresh${includeTodos ? ', and active To-Dos/Quests will be marked done' : ''} without awarding coins/XP.`
    : `Set ${scopeName} to 0% HP (All Dirty)?\n\nEvery chore in this scope will drop to 0% critical${includeTodos ? ', and completed To-Dos/Quests will be reopened' : ''} so you can work your way up from dirty.`;

  if (!confirm(msg)) return;
  try {
    const res = await api('/api/admin/house/reset-hp', {
      method: 'POST',
      body: JSON.stringify({ mode, room_id: roomId, include_todos: includeTodos }),
    });
    toast(
      isClean
        ? `✨ ${res.scope_label} reset to 100% Clean (${res.chores_updated} chores)!`
        : `🏚️ ${res.scope_label} reset to 0% Dirty (${res.chores_updated} chores)!`,
      isClean ? 'gold' : 'info'
    );
    await refreshAll();
  } catch (err) {
    toast(err.message, 'error');
  }
}

async function restoreHouseQuestBackup() {
  const inp = document.getElementById('hq-backup-file');
  const file = inp?.files?.[0];
  if (!file) return toast('Choose a housequest-backup-*.json file first!', 'error');
  if (!confirm('Restore this backup? All current HouseQuest data will be replaced by the backup snapshot.')) return;
  try {
    const text = await file.text();
    const backup = JSON.parse(text);
    const res = await api('/api/admin/backup/restore', {
      method: 'POST',
      body: JSON.stringify({ backup }),
    });
    toast(`♻️ Backup restored! (${Object.keys(res.restored || {}).length} tables restored)`, 'gold');
    await refreshAll();
  } catch (err) {
    toast(`Restore failed: ${err.message}`, 'error');
  }
}

// Register lightweight PWA service worker for "Add to Home Screen"
if ('serviceWorker' in navigator) {
  window.addEventListener('load', () => {
    navigator.serviceWorker.register('/sw.js').catch(() => {});
  });
}


// ============================================================================
// FRIDGE POST-IT NOTEPAD (SHARED HOUSEHOLD FRIDGE BOARD + PRIVATE NOTES)
// ============================================================================
const NOTE_COLORS = [
  { id: 'yellow',   label: 'Butter Yellow', swatch: '#fef08a' },
  { id: 'mint',     label: 'Mint Green',    swatch: '#bbf7d0' },
  { id: 'sky',      label: 'Sky Blue',      swatch: '#bae6fd' },
  { id: 'pink',     label: 'Blush Pink',    swatch: '#fbcfe8' },
  { id: 'peach',    label: 'Peach Orange',  swatch: '#fed7aa' },
  { id: 'lavender', label: 'Lavender',      swatch: '#e9d5ff' },
];

const NOTE_MAGNETS = ['📌', '🧲', '⭐', '❤️', '⚡', '🍀', '🏠', '💡', '🔥', '🎯'];

const notesState = {
  scope: 'shared', // 'shared' | 'private'
  search: '',
  colorFilter: 'all',
  shared: [],
  private: [],
  loaded: false,
};

async function fetchNotes() {
  try {
    const res = await api('/api/notes');
    notesState.shared = res.shared || [];
    notesState.private = res.private || [];
    notesState.loaded = true;
  } catch (err) {
    toast(err.message, 'error');
  }
}

function setNotesScope(scope) {
  if (scope === 'private' && isHouseholdAccount()) {
    return toast('Sign into your personal account to view your Private Notes!', 'info');
  }
  notesState.scope = scope;
  renderCurrentTab();
}

function setNotesColorFilter(color) {
  notesState.colorFilter = color;
  renderCurrentTab();
}

function setNotesSearch(val) {
  notesState.search = String(val || '');
  const grid = document.getElementById('hq-postit-grid-wrap');
  if (grid) {
    grid.innerHTML = renderPostItGridInner();
  } else {
    renderCurrentTab();
  }
}

function formatNoteDateShort(isoStr) {
  if (!isoStr) return '';
  const d = new Date(isoStr.includes('T') ? isoStr : `${isoStr}Z`);
  if (Number.isNaN(d.getTime())) return '';
  return d.toLocaleDateString('en-GB', { day: 'numeric', month: 'short' });
}

function renderPostItGridInner() {
  const isPrivate = notesState.scope === 'private';
  const rawList = isPrivate ? notesState.private : notesState.shared;
  const q = notesState.search.trim().toLowerCase();
  const filtered = rawList.filter(n => {
    if (notesState.colorFilter !== 'all' && n.color !== notesState.colorFilter) return false;
    if (q) {
      const hay = `${n.title || ''} ${n.body || ''} ${n.created_by_name || ''}`.toLowerCase();
      if (!hay.includes(q)) return false;
    }
    return true;
  });

  if (!filtered.length) {
    return `
      <div class="postit-empty">
        <div style="font-size:2.4rem;margin-bottom:6px;">${isPrivate ? '🔒' : '📝'}</div>
        <div style="font-weight:800;margin-bottom:4px;">${q || notesState.colorFilter !== 'all' ? 'No matching Post-It notes found' : (isPrivate ? 'Your private notepad is empty' : 'Nothing stuck on the fridge yet!')}</div>
        <div class="muted-xs" style="margin-bottom:14px;">
          ${isPrivate ? 'Only you can see notes you stick here — great for personal reminders, gift ideas, or quick lists.' : 'Stick family reminders, Wi-Fi passwords, bin days, or messages for the household.'}
        </div>
        <button class="btn btn-gold btn-sm" onclick="openNoteEditorModal(null)">➕ Stick a Note</button>
      </div>
    `;
  }

  const tilts = [-1.2, 0.9, -0.6, 1.3, -0.9, 0.7];
  return `
    <div class="postit-grid">
      ${filtered.map((n, idx) => {
        const tilt = tilts[(n.id + idx) % tilts.length];
        const authorName = n.updated_by_name || n.created_by_name || '';
        const authorAvatar = n.updated_by_avatar || n.created_by_avatar || '';
        const dateStr = formatNoteDateShort(n.updated_at || n.created_at);
        return `
          <article class="postit-card note-${esc(n.color || 'yellow')} ${n.is_pinned ? 'is-pinned' : ''}" style="--tilt:${tilt}deg;">
            <div class="postit-magnet" title="${n.is_pinned ? 'Pinned to top' : 'Magnet'}">${esc(n.magnet_emoji || '📌')}</div>
            <div class="postit-top-actions">
              <button type="button" class="postit-icon-btn ${n.is_pinned ? 'is-active' : ''}"
                      onclick="togglePinNote(${n.id})" title="${n.is_pinned ? 'Unpin note' : 'Pin to top'}">📌</button>
              <button type="button" class="postit-icon-btn"
                      onclick="openNoteEditorModal(${n.id})" title="Edit note">✏️</button>
              <button type="button" class="postit-icon-btn is-del"
                      onclick="deleteNote(${n.id})" title="Peel off (Delete)">🗑️</button>
            </div>
            <div class="postit-content" onclick="openNoteEditorModal(${n.id})">
              ${n.title ? `<h3 class="postit-title">${esc(n.title)}</h3>` : ''}
              ${n.body ? `<div class="postit-body">${esc(n.body)}</div>` : ''}
            </div>
            <div class="postit-footer">
              <span class="postit-meta">${authorAvatar ? `${esc(authorAvatar)} ` : ''}${esc(authorName || (isPrivate ? 'Private' : 'Household'))}</span>
              <span class="postit-meta">${esc(dateStr)}</span>
            </div>
          </article>
        `;
      }).join('')}
    </div>
  `;
}

function renderNotesView() {
  if (!notesState.loaded) {
    fetchNotes().then(() => renderCurrentTab());
    return `<div class="card" style="padding:36px;text-align:center;">Loading Fridge Notes…</div>`;
  }
  const shared = isHouseholdAccount();
  if (shared && notesState.scope === 'private') notesState.scope = 'shared';
  const isPrivate = notesState.scope === 'private';

  return `
    <div class="section-head">
      <div>
        <h1 class="section-title">📝 Fridge Notepad</h1>
        <p class="section-sub">Stick colourful Post-It notes on the shared household fridge board — or keep personal memos in your private notepad.</p>
      </div>
      <button class="btn btn-gold" onclick="openNoteEditorModal(null)">➕ Stick a Note</button>
    </div>

    <div class="fridge-toolbar">
      <div class="fridge-scope-tabs">
        <button type="button" class="btn btn-sm ${!isPrivate ? 'btn-primary' : ''}" onclick="setNotesScope('shared')">
          🏠 Shared Fridge (${notesState.shared.length})
        </button>
        ${!shared ? `
          <button type="button" class="btn btn-sm ${isPrivate ? 'btn-primary' : ''}" onclick="setNotesScope('private')">
            🔒 My Private Notes (${notesState.private.length})
          </button>
        ` : ''}
      </div>

      <div class="fridge-filters">
        <input type="search" value="${esc(notesState.search)}" placeholder="🔍 Search notes…"
               class="fridge-search-input" oninput="setNotesSearch(this.value)" />
        <div class="fridge-color-dots" role="group" aria-label="Filter by Post-It color">
          <button type="button" class="fridge-dot-btn is-all ${notesState.colorFilter === 'all' ? 'active' : ''}"
                  onclick="setNotesColorFilter('all')" title="All colours">All</button>
          ${NOTE_COLORS.map(c => `
            <button type="button" class="fridge-dot-btn ${notesState.colorFilter === c.id ? 'active' : ''}"
                    style="background:${c.swatch};" onclick="setNotesColorFilter('${c.id}')" title="${esc(c.label)}"></button>
          `).join('')}
        </div>
      </div>
    </div>

    <div class="fridge-board ${isPrivate ? 'is-private' : ''}">
      <div class="fridge-board-header">
        <span>${isPrivate ? '🔒 Personal Private Board — Only visible to you' : '🧲 Household Fridge Door — Shared with everyone in ' + esc(state.data?.household_name || 'your home')}</span>
      </div>
      <div id="hq-postit-grid-wrap">
        ${renderPostItGridInner()}
      </div>
    </div>
  `;
}

function openNoteEditorModal(noteId = null) {
  const allNotes = [...notesState.shared, ...notesState.private];
  const existing = noteId ? allNotes.find(n => Number(n.id) === Number(noteId)) : null;
  const shared = isHouseholdAccount();
  const curScope = existing ? existing.list_scope : (shared ? 'shared' : notesState.scope);
  const curColor = existing ? existing.color : 'yellow';
  const curMagnet = existing ? (existing.magnet_emoji || '📌') : '📌';
  const curPinned = existing ? Boolean(existing.is_pinned) : false;

  openModal(`
    <div class="modal-head">
      <h2>${existing ? '✏️ Edit Post-It Note' : '📝 Stick a New Post-It'}</h2>
      <button class="modal-close" onclick="closeModal()">✕</button>
    </div>

    <form onsubmit="submitNoteForm(event, ${existing ? existing.id : 'null'})">
      ${!shared ? `
      <div class="form-group">
        <label>Board</label>
        <div style="display:flex;gap:8px;flex-wrap:wrap;">
          <label class="note-radio-pill">
            <input type="radio" name="list_scope" value="shared" ${curScope === 'shared' ? 'checked' : ''} />
            <span>🏠 Shared Fridge Board</span>
          </label>
          <label class="note-radio-pill">
            <input type="radio" name="list_scope" value="private" ${curScope === 'private' ? 'checked' : ''} />
            <span>🔒 My Private Notes</span>
          </label>
        </div>
      </div>
      ` : `<input type="hidden" name="list_scope" value="shared" />`}

      <div class="form-group">
        <label>Title (optional)</label>
        <input name="title" maxlength="80" value="${esc(existing?.title || '')}" placeholder="e.g. Bin Day, Wi-Fi Password, Vet Appointment…" />
      </div>

      <div class="form-group">
        <label>Note</label>
        <textarea name="body" rows="5" maxlength="2000" placeholder="Write your Post-It note here…">${esc(existing?.body || '')}</textarea>
      </div>

      <div class="form-row">
        <div class="form-group">
          <label>Post-It Colour</label>
          <input type="hidden" id="note-color-input" name="color" value="${esc(curColor)}" />
          <div style="display:flex;gap:8px;flex-wrap:wrap;padding-top:4px;">
            ${NOTE_COLORS.map(c => `
              <button type="button" class="note-swatch-pick ${curColor === c.id ? 'selected' : ''}"
                      data-note-color="${c.id}" style="background:${c.swatch};" title="${esc(c.label)}"
                      onclick="pickNoteEditorColor('${c.id}')"></button>
            `).join('')}
          </div>
        </div>

        <div class="form-group">
          <label>Fridge Magnet</label>
          <input type="hidden" id="note-magnet-input" name="magnet_emoji" value="${esc(curMagnet)}" />
          <div style="display:flex;gap:5px;flex-wrap:wrap;padding-top:2px;">
            ${NOTE_MAGNETS.map(m => `
              <button type="button" class="note-magnet-pick ${curMagnet === m ? 'selected' : ''}"
                      data-note-magnet="${m}" onclick="pickNoteEditorMagnet('${m}')">${m}</button>
            `).join('')}
          </div>
        </div>
      </div>

      <label style="display:flex;align-items:center;gap:8px;font-size:0.86rem;font-weight:700;margin:4px 0 14px;cursor:pointer;">
        <input type="checkbox" name="is_pinned" value="1" ${curPinned ? 'checked' : ''} style="width:auto;" />
        📌 Pin this note to the top of the fridge
      </label>

      <div style="display:flex;justify-content:space-between;align-items:center;gap:8px;flex-wrap:wrap;">
        ${existing ? `<button type="button" class="btn btn-danger btn-sm" onclick="closeModal(); deleteNote(${existing.id})">🗑️ Delete</button>` : '<span></span>'}
        <div style="display:flex;gap:8px;">
          <button type="button" class="btn" onclick="closeModal()">Cancel</button>
          <button type="submit" class="btn btn-gold">${existing ? '💾 Save Note' : '📌 Stick to Fridge'}</button>
        </div>
      </div>
    </form>
  `);
}

function pickNoteEditorColor(colorId) {
  const inp = document.getElementById('note-color-input');
  if (inp) inp.value = colorId;
  document.querySelectorAll('.note-swatch-pick').forEach(b => {
    b.classList.toggle('selected', b.dataset.noteColor === colorId);
  });
}

function pickNoteEditorMagnet(emoji) {
  const inp = document.getElementById('note-magnet-input');
  if (inp) inp.value = emoji;
  document.querySelectorAll('.note-magnet-pick').forEach(b => {
    b.classList.toggle('selected', b.dataset.noteMagnet === emoji);
  });
}

async function submitNoteForm(e, noteId = null) {
  e.preventDefault();
  const fd = new FormData(e.target);
  const payload = {
    list_scope: fd.get('list_scope') === 'private' ? 'private' : 'shared',
    title: String(fd.get('title') || '').trim(),
    body: String(fd.get('body') || '').trim(),
    color: String(fd.get('color') || 'yellow'),
    magnet_emoji: String(fd.get('magnet_emoji') || '📌'),
    is_pinned: fd.get('is_pinned') === '1',
  };
  if (!payload.title && !payload.body) {
    return toast('Write a title or note text first!', 'error');
  }
  try {
    if (noteId) {
      await api(`/api/notes/${noteId}`, { method: 'PATCH', body: JSON.stringify(payload) });
      toast('📝 Post-It updated!', 'gold');
    } else {
      await api('/api/notes', { method: 'POST', body: JSON.stringify(payload) });
      notesState.scope = payload.list_scope;
      toast(payload.list_scope === 'private' ? '🔒 Stuck to your Private Notes!' : '📌 Stuck to the Shared Fridge!', 'gold');
    }
    closeModal();
    await refreshAll();
  } catch (err) {
    toast(err.message, 'error');
  }
}

async function togglePinNote(noteId) {
  const allNotes = [...notesState.shared, ...notesState.private];
  const n = allNotes.find(x => Number(x.id) === Number(noteId));
  if (!n) return;
  try {
    await api(`/api/notes/${noteId}`, {
      method: 'PATCH',
      body: JSON.stringify({ is_pinned: !n.is_pinned }),
    });
    await fetchNotes();
    renderCurrentTab();
  } catch (err) {
    toast(err.message, 'error');
  }
}

async function deleteNote(noteId) {
  if (!confirm('Peel off and delete this Post-It note?')) return;
  try {
    await api(`/api/notes/${noteId}`, { method: 'DELETE' });
    toast('Note removed from the fridge.');
    await refreshAll();
  } catch (err) {
    toast(err.message, 'error');
  }
}


// ============================================================================
// OVERVIEW DASHBOARD (KITCHEN WALL HUB — MEAL PLAN AT BOTTOM)
// ============================================================================
const overviewState = {
  data: null,
  loaded: false,
};

async function fetchOverview() {
  try {
    overviewState.data = await api('/api/overview');
    overviewState.loaded = true;
  } catch (err) {
    toast(err.message, 'error');
  }
}

function jumpToRoomFromOverview(roomId) {
  state.questsRoomFilter = String(roomId);
  switchTab('quests');
}

async function toggleOverviewShopItem(itemId) {
  try {
    await api(`/api/shopping/${itemId}`, {
      method: 'PATCH',
      body: JSON.stringify({ is_checked: true }),
    });
    toast('✓ Checked off shopping list!');
    await refreshAll();
  } catch (err) {
    toast(err.message, 'error');
  }
}

async function quickAddOverviewShopItem(e) {
  e.preventDefault();
  const fd = new FormData(e.target);
  const name = String(fd.get('name') || '').trim();
  if (!name) return;
  try {
    await api('/api/shopping', {
      method: 'POST',
      body: JSON.stringify({ name, list_scope: 'shared', category: 'Groceries' }),
    });
    e.target.reset();
    toast(`🛒 Added "${name}" to Shared Shopping!`, 'gold');
    await refreshAll();
  } catch (err) {
    toast(err.message, 'error');
  }
}

function formatOverviewTimeAgo(isoStr) {
  if (!isoStr) return '';
  const ts = Date.parse(isoStr.includes('T') ? isoStr : `${isoStr}Z`);
  if (Number.isNaN(ts)) return '';
  const mins = Math.max(1, Math.round((Date.now() - ts) / 60000));
  if (mins < 60) return `${mins}m ago`;
  const hrs = Math.round(mins / 60);
  if (hrs < 24) return `${hrs}h ago`;
  return `${Math.round(hrs / 24)}d ago`;
}

function renderOverviewView() {
  if (!overviewState.loaded) {
    fetchOverview().then(() => renderCurrentTab());
    return `<div class="card" style="padding:36px;text-align:center;">Loading House Overview…</div>`;
  }

  const d = state.data || {};
  const ov = overviewState.data || {};
  const u = activeUser();
  const shared = isHouseholdAccount();
  const rooms = d.rooms || [];
  const allChores = rooms.flatMap(r => (r.chores || []).map(c => ({ ...c, room_name: r.name, room_icon: r.icon })));
  const avgHp = allChores.length
    ? Math.round(allChores.reduce((sum, c) => sum + (c.health?.hp ?? 100), 0) / allChores.length)
    : 100;
  const hpClass = avgHp <= 35 ? 'is-critical' : avgHp <= 65 ? 'is-warning' : 'is-healthy';
  const todayStr = ov.today || new Date().toISOString().slice(0, 10);
  const friendlyToday = new Date(`${todayStr}T12:00:00Z`).toLocaleDateString('en-GB', {
    weekday: 'long', day: 'numeric', month: 'short', timeZone: 'UTC',
  });

  // Top 3 priority items (most urgent chores + any uncompleted quests due today/overdue)
  const urgentChores = allChores
    .slice()
    .sort((a, b) => (a.health?.hp ?? 100) - (b.health?.hp ?? 100))
    .slice(0, 3);
  const dueTodos = (d.todos || [])
    .filter(t => !t.completed_at && t.due_date && t.due_date <= todayStr)
    .slice(0, 2);

  // Mascot & Co-Op summary line
  const mascot = d.mascot;
  const goals = d.monthly_goals?.goals || [];
  const activeGoal = goals.find(g => g.status === 'active') || goals[0];
  const holiday = d.active_household_holiday;

  // Meals
  const lunch = ov.today_meals?.lunch;
  const dinner = ov.today_meals?.dinner;
  const tomorrowDinner = ov.tomorrow_meals?.dinner;

  // Shopping
  const shopItems = ov.shopping_shared || [];
  const shopTotal = Number(ov.shopping_shared_total || shopItems.length);

  // Fridge Notes + Recent Activity
  const notes = (ov.fridge_notes || []).slice(0, 2);
  const recentActs = (d.activity || []).filter(a => !a.is_undone).slice(0, 2);

  if (typeof wallModeState !== 'undefined' && wallModeState.active && typeof renderWallDisplayView === 'function') {
    return renderWallDisplayView(d, ov, avgHp, friendlyToday, urgentChores, dueTodos, shopItems, notes, dinner, tomorrowDinner);
  }

  return `
    <!-- Wide Kitchen Wall Status Banner -->
    <div class="card dash-hero">
      <div class="dash-hero-left">
        <div class="dash-hp-ring ${hpClass}" onclick="switchTab('quests')" title="Overall House Cleanliness">
          <span class="dash-hp-num mono">${avgHp}%</span>
          <span class="dash-hp-lbl">HP</span>
        </div>
        <div style="min-width:0;">
          <div class="muted-xs" style="font-weight:700;">${esc(friendlyToday)}${holiday ? ` • ✈️ Holiday Mode Active` : ''}</div>
          <h1 class="dash-hero-title">${esc(d.household_icon || '⚡')} ${esc(d.household_name || 'HouseQuest HQ')}</h1>
          <div class="muted-xs" style="margin-top:3px;line-height:1.45;">
            ${mascot ? `${esc(mascot.stage_icon || '⚡')} <strong>${esc(mascot.name)}</strong> (${esc(mascot.stage_name || 'Partner')}) is ${esc(mascot.mood?.label || 'Happy')}` : ''}
            ${mascot && activeGoal ? ' • ' : ''}
            ${activeGoal ? `🤝 ${esc(activeGoal.title)}: <strong>${activeGoal.progress}/${activeGoal.target}</strong>` : ''}
          </div>
          <div style="display:flex;gap:6px;flex-wrap:wrap;margin-top:8px;">
            <button type="button" class="btn btn-primary btn-xs" onclick="openSpeedCleanModal()">⏱️ 15m Blitz</button>
            <button type="button" class="btn btn-xs" onclick="switchTab('homehub')">🏡 Home Hub</button>
            <button type="button" class="btn btn-xs" onclick="enterWallMode()" title="Fullscreen Kitchen Tablet / Wall Display with live clock &amp; 60s auto-refresh">📺 Wall Mode</button>
            ${holiday ? `<button type="button" class="btn btn-xs" onclick="openHomeHubSection('checklists')">✈️ Trip Checklists</button>` : ''}
            ${!shared && u?.can_spin_today ? `<button type="button" class="btn btn-gold btn-xs" onclick="switchTab('rewards')">🎡 Daily Spin Ready</button>` : ''}
            ${!shared && u?.can_claim_free_pack_today ? `<button type="button" class="btn btn-gold btn-xs" onclick="switchTab('rewards')">🎁 Free Pack Ready</button>` : ''}
          </div>
        </div>
      </div>

      <div class="dash-hero-right">
        ${mascot && typeof renderMascotSpriteMarkup === 'function' ? `
          <div class="dash-hero-partner mascot-hab-${esc(mascot.species || 'pikachu')}"
            style="border-color:${esc(mascot.accent || '#eab308')}88;--mascot-accent:${esc(mascot.accent || '#eab308')};"
            onclick="animateMascotSpot('mascot-sprite-overview','mascot-fx-overview')"
            title="Click ${esc(mascot.name)} (${esc(mascot.stage_name)}) to cheer! Double-click to open Daily &amp; Perks."
            ondblclick="switchTab('rewards')">
            <div class="mascot-habitat-stars"></div>
            <div class="dash-hero-partner-ground"></div>
            <div class="dash-hero-partner-sprite" id="mascot-sprite-overview">
              ${renderMascotSpriteMarkup(mascot, { size: 'md' })}
            </div>
            <div class="mascot-fx-layer" id="mascot-fx-overview"></div>
            ${typeof renderMascotMoodBadgeHtml === 'function' ? renderMascotMoodBadgeHtml(mascot) : ''}
            <span class="dash-hero-partner-tag">${esc(mascot.name)}</span>
          </div>
        ` : ''}

        <button type="button" class="dash-dinner-spot" onclick="switchTab('meals')" title="Open Weekly Meal Planner">
          <div class="dash-dinner-kicker">🍽️ TONIGHT'S DINNER</div>
          <div class="dash-dinner-val">
            ${dinner ? `${esc(dinner.icon)} ${esc(dinner.title)}` : '<span class="muted">Not planned yet — Plan →</span>'}
          </div>
          ${dinner?.notes ? `<div class="muted-xs" style="margin-top:2px;">${esc(dinner.notes)}</div>` : ''}
        </button>
      </div>
    </div>

    ${typeof renderOverviewHubRadar === 'function' ? renderOverviewHubRadar(ov.hub) : ''}

    <!-- 2x2 Kitchen Wall Hub Quadrant Grid (Meal Plan at Bottom) -->
    <div class="dash-quad-grid">
      <!-- Q1: Rooms & Urgent Tasks -->
      <section class="card dash-quad-card">
        <div class="dash-quad-head">
          <h2>🧹 Rooms &amp; Urgent Tasks</h2>
          <button type="button" class="btn btn-xs" onclick="switchTab('quests')">Quests →</button>
        </div>

        ${rooms.length ? `
          <div class="dash-room-grid">
            ${rooms.slice(0, 6).map(r => {
              const hp = Number(r.avg_hp ?? 100);
              const cls = hp <= 30 ? 'critical' : hp <= 65 ? 'warning' : 'healthy';
              return `
                <button type="button" class="dash-room-pill" onclick="jumpToRoomFromOverview(${r.id})">
                  <div class="dash-room-top">
                    <span class="dash-room-name">${esc(r.icon)} ${esc(r.name)}</span>
                    <span class="mono" style="font-weight:800;font-size:0.74rem;">${hp}%</span>
                  </div>
                  <div class="hp-bar-track" style="height:6px;margin-top:5px;">
                    <div class="hp-bar-fill ${cls}" style="width:${Math.max(4, hp)}%;"></div>
                  </div>
                </button>
              `;
            }).join('')}
          </div>
        ` : ''}

        <div class="dash-task-list">
          ${urgentChores.map(c => {
            const hp = c.health?.hp ?? 100;
            const status = c.health?.status || 'healthy';
            return `
              <div class="dash-task-row">
                <div style="min-width:0;flex:1;">
                  <div class="dash-task-title">${esc(c.room_icon)} ${esc(c.title)}</div>
                  <div class="muted-xs">
                    ${esc(c.room_name)} • <span class="mono" style="color:var(--text-gold);font-weight:700;">+${gbp(c.reward_pence)}</span>
                    • <span class="hp-pill ${status}" style="padding:1px 6px;font-size:0.68rem;">${hp}% HP</span>
                  </div>
                </div>
                <button type="button" class="btn btn-green btn-xs" onclick="completeChore(${c.id})">✓ Done</button>
              </div>
            `;
          }).join('')}

          ${dueTodos.map(t => `
            <div class="dash-task-row">
              <div style="min-width:0;flex:1;">
                <div class="dash-task-title">📋 ${esc(t.title)}</div>
                <div class="muted-xs">
                  Quest Due Today • <span class="mono" style="color:var(--text-gold);font-weight:700;">+${gbp(t.reward_pence)}</span>
                </div>
              </div>
              <button type="button" class="btn btn-primary btn-xs" onclick="completeTodo(${t.id})">✓ Done</button>
            </div>
          `).join('')}

          ${!urgentChores.length && !dueTodos.length ? `<div class="muted-xs" style="text-align:center;padding:12px;">✨ Everything is sparkling clean!</div>` : ''}
        </div>
      </section>

      <!-- Q2: Shared Shopping + Quick Add -->
      <section class="card dash-quad-card">
        <div class="dash-quad-head">
          <h2>🛒 Shared Shopping (${shopTotal})</h2>
          <button type="button" class="btn btn-xs" onclick="switchTab('shopping')">Manage →</button>
        </div>

        <div class="dash-shop-list">
          ${shopItems.length ? shopItems.slice(0, 6).map(it => `
            <button type="button" class="dash-shop-row" onclick="toggleOverviewShopItem(${it.id})" title="Tap to check off">
              <span class="dash-shop-box"></span>
              <span class="dash-shop-name">${esc(it.name)}</span>
              ${it.quantity ? `<span class="muted-xs" style="flex-shrink:0;">${esc(it.quantity)}</span>` : ''}
            </button>
          `).join('') : `
            <div class="muted-xs" style="text-align:center;padding:18px 8px;">
              🛒 Shared shopping list is clear! Add something below.
            </div>
          `}
          ${shopTotal > 6 ? `<div class="muted-xs" style="text-align:center;padding-top:4px;">+${shopTotal - 6} more on full list</div>` : ''}
        </div>

        <form class="dash-quick-add" onsubmit="quickAddOverviewShopItem(event)">
          <input name="name" maxlength="120" placeholder="Quick add grocery item…" required />
          <button type="submit" class="btn btn-primary btn-sm">+ Add</button>
        </form>
      </section>

      <!-- Q3: Fridge Notes & Activity -->
      <section class="card dash-quad-card">
        <div class="dash-quad-head">
          <h2>📝 Fridge Notes &amp; Activity</h2>
          <div style="display:flex;gap:6px;">
            <button type="button" class="btn btn-gold btn-xs" onclick="openNoteEditorModal(null)">+ Note</button>
            <button type="button" class="btn btn-xs" onclick="switchTab('notes')">Notes →</button>
          </div>
        </div>

        ${notes.length ? `
          <div class="dash-mini-postit-grid">
            ${notes.map(n => `
              <div class="dash-mini-postit note-${esc(n.color || 'yellow')}" onclick="switchTab('notes')">
                <div class="dash-mini-postit-title">${esc(n.magnet_emoji || '📌')} ${esc(n.title || 'Fridge Note')}</div>
                <div class="dash-mini-postit-body">${esc((n.body || '').slice(0, 110))}${(n.body || '').length > 110 ? '…' : ''}</div>
              </div>
            `).join('')}
          </div>
        ` : `
          <div class="muted-xs" style="text-align:center;padding:16px 8px;">
            📝 No notes stuck on the fridge yet — tap <strong>+ Note</strong> to leave one for the house!
          </div>
        `}

        ${recentActs.length ? `
          <div class="dash-recent-strip">
            ${recentActs.map(a => `
              <div class="dash-recent-line">
                <span style="min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;">${esc(a.summary)}</span>
                <span class="muted-xs" style="flex-shrink:0;">${esc(formatOverviewTimeAgo(a.created_at))}</span>
              </div>
            `).join('')}
          </div>
        ` : ''}
      </section>

      <!-- Q4: Meal Plan (Bottom Quadrant) -->
      <section class="card dash-quad-card">
        <div class="dash-quad-head">
          <h2>🍽️ Meal Plan</h2>
          <button type="button" class="btn btn-xs" onclick="switchTab('meals')">Full Week →</button>
        </div>

        <div class="dash-meal-pair">
          <button type="button" class="dash-meal-box" onclick="switchTab('meals')">
            <div class="dash-meal-kicker">TODAY • LUNCH</div>
            <div class="dash-meal-title">
              ${lunch ? `${esc(lunch.icon)} ${esc(lunch.title)}` : '<span class="muted">Tap to plan lunch</span>'}
            </div>
            ${lunch?.notes ? `<div class="muted-xs" style="margin-top:3px;">${esc(lunch.notes)}</div>` : ''}
          </button>

          <button type="button" class="dash-meal-box is-dinner" onclick="switchTab('meals')">
            <div class="dash-meal-kicker" style="color:var(--accent);">TODAY • DINNER</div>
            <div class="dash-meal-title">
              ${dinner ? `${esc(dinner.icon)} ${esc(dinner.title)}` : '<span class="muted">Tap to plan dinner</span>'}
            </div>
            ${dinner?.notes ? `<div class="muted-xs" style="margin-top:3px;">${esc(dinner.notes)}</div>` : ''}
          </button>
        </div>

        <button type="button" class="dash-tomorrow-bar" onclick="switchTab('meals')">
          <span class="muted-xs" style="font-weight:700;">Tomorrow's Dinner</span>
          <span style="font-weight:800;font-size:0.84rem;">
            ${tomorrowDinner ? `${esc(tomorrowDinner.icon)} ${esc(tomorrowDinner.title)}` : '<span class="muted-xs">Not planned yet →</span>'}
          </span>
        </button>
      </section>
    </div>
  `;
}
