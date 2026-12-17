'use strict';

const crypto = require('node:crypto');

const { getWebhookConfig, dispatchWebhookEvent } = require('./webhooks');
const { recordPulldexEntry, handleExtrasApi } = require('./extrasRoutes');
const { getCasinoConfig, handleCasinoApi } = require('./casinoRoutes');
const { handleHouseholdHubApi, getHubItemsForMonth } = require('./householdHubRoutes');
const { getLocalVersionInfo, checkLatestVersion, getCachedUpdateSummary } = require('./version');
const {
  getMascotState,
  ensureMonthlyQuestTrail,
  creditMascotAndTrail,
  getDailySpotlightChore,
  markSpotlightClaimed,
  handleFeaturesApi,
} = require('./featuresRoutes');

const {
  db,
  DEFAULT_PACKS,
  DEFAULT_VOLATILITY_CONFIGS,
  getCurrentHouseholdSlug,
  runWithHousehold,
  listHouseholds,
  getHouseholdBySlug,
  createHousehold,
  updateHouseholdMeta,
  deleteHousehold,
  findHouseholdByHaApiKey,
} = require('./db');
const {
  hashPassword,
  verifyPassword,
  signToken,
  buildSessionCookie,
  clearSessionCookie,
  buildHouseholdCookie,
  extractHouseholdSlugFromReq,
  getAuthenticatedUser,
  checkRateLimit,
  recordLoginFailure,
  clearLoginFailures,
  buildSecurityHeaders,
} = require('./auth');
const {
  BAND_ORDER,
  PULL_TIER_PROFILES,
  getPacksFromDb,
  getPackById,
  getVolatilitiesFromDb,
  getMilestonesFromDb,
  getLevelFromXp,
  getLevelPerks,
  getPackOddsPreview,
  rollPackCardFromDb,
  getDailySpinSegments,
  rollDailySpin,
  advanceSkippingHolidays,
  computeChoreHealth,
  getStreakMultiplier,
  todayIsoDate,
  yesterdayIsoDate,
  expandDateRange,
  getAllHolidays,
  getHouseholdHolidays,
  getActiveHolidayForUser,
  getUserProtectedDates,
  getHouseholdProtectedDates,
  computeStreakState,
  computeNextStreakOnActivity,
  formatGbp,
} = require('./economy');
const { POPULAR_SETS, syncSetFromTcgdex, syncAllPokemonCards } = require('./tcgdex');
const { readTidyQuestSqlite, importTidyQuestPayload } = require('./tidyquestImporter');
const {
  ACHIEVEMENT_METRICS,
  getAchievementsFromDb,
  getBadgeById,
  getUserAchievementsState,
  checkAchievementsForUser,
} = require('./achievements');
const {
  MONTHLY_RULE_TYPES,
  getMonthlyTemplatesFromDb,
  evaluateMonthlyGoals,
} = require('./monthlyGoals');

function json(res, status, data, extraHeaders = {}) {
  const body = JSON.stringify(data);
  res.writeHead(status, {
    ...(res._hqSecHeaders || {}),
    'Content-Type': 'application/json; charset=utf-8',
    'Cache-Control': 'no-store',
    ...extraHeaders,
  });
  res.end(body);
}

async function readJsonBody(req, maxBytes = 1e6) {
  return new Promise((resolve, reject) => {
    const chunks = [];
    let total = 0;
    req.on('data', chunk => {
      total += chunk.length;
      if (total > maxBytes) {
        const err = new Error(`Payload too large (max ${Math.round(maxBytes / 1e6)}MB)`);
        err.statusCode = 413;
        reject(err);
        req.destroy();
        return;
      }
      chunks.push(chunk);
    });
    req.on('end', () => {
      const raw = Buffer.concat(chunks).toString('utf8');
      if (!raw.trim()) return resolve({});
      try {
        resolve(JSON.parse(raw));
      } catch {
        const err = new Error('Invalid JSON payload');
        err.statusCode = 400;
        reject(err);
      }
    });
    req.on('error', reject);
  });
}

function logActivity(userId, type, summary, deltaPence = 0, meta = {}) {
  const info = db.prepare(`
    INSERT INTO activity_log (user_id, type, summary, delta_pence, meta_json)
    VALUES (?, ?, ?, ?, ?)
  `).run(userId || null, type, summary, deltaPence, JSON.stringify(meta));
  return Number(info?.lastInsertRowid || 0);
}

function stripSecrets(user) {
  if (!user) return null;
  const { password_hash: _ph, token_version: _tv, ...safe } = user;
  return safe;
}

function enrichUser(rawUser, packsCache = null, milestonesCache = null) {
  if (!rawUser) return null;
  const user = stripSecrets(rawUser);
  const packs = packsCache || getPacksFromDb(db, false);
  const milestones = milestonesCache || getMilestonesFromDb(db);
  const perks = getLevelPerks(user.level, packs, milestones);
  const today = todayIsoDate();

  const vaultStats = db.prepare(`
    SELECT
      COUNT(CASE WHEN is_sold = 0 THEN 1 END) AS card_count,
      COALESCE(SUM(CASE WHEN is_sold = 0 THEN market_value_pence ELSE 0 END), 0) AS vault_value_pence,
      COALESCE(MAX(CASE WHEN is_sold = 0 THEN market_value_pence ELSE 0 END), 0) AS best_pull_pence,
      SUM(CASE WHEN is_sold = 0 AND band = 'grail' THEN 1 ELSE 0 END) AS grail_count,
      COALESCE(SUM(market_value_pence), 0) AS total_pulled_value_pence,
      COUNT(*) AS total_cards_pulled
    FROM vault_cards
    WHERE user_id = ?
  `).get(user.id);

  const rewardStats = db.prepare(`
    SELECT
      COUNT(*) AS rewards_bought,
      COALESCE(SUM(cost_pence), 0) AS rewards_spent_pence
    FROM reward_redemptions
    WHERE user_id = ? AND status != 'refunded'
  `).get(user.id);

  const unlockedBadges = db.prepare(`
    SELECT DISTINCT achievement_id FROM user_achievements WHERE user_id = ?
  `).all(user.id).map(r => getBadgeById(db, r.achievement_id)).filter(Boolean);

  const equippedBadgeInfo = user.equipped_badge ? getBadgeById(db, user.equipped_badge) : null;

  const protectedDates = getUserProtectedDates(db, user.id);
  const streakState = computeStreakState(user, protectedDates, today);
  const effectiveStreak = streakState.effective_streak;
  const activeHoliday = getActiveHolidayForUser(db, user.id, today);

  const topCards = db.prepare(`
    SELECT id, card_name, set_name, image_url, grade, band, market_value_pence
    FROM vault_cards
    WHERE user_id = ? AND is_sold = 0
    ORDER BY market_value_pence DESC, id DESC
    LIMIT 3
  `).all(user.id);

  return {
    ...user,
    is_admin: user.role === 'admin',
    is_household: user.role === 'household',
    equipped_badge_info: equippedBadgeInfo,
    unlocked_badges: unlockedBadges,
    effective_streak: effectiveStreak,
    day_off_active_today: streakState.day_off_active_today,
    streak_protected: streakState.streak_protected,
    active_holiday: activeHoliday,
    streak_multiplier: getStreakMultiplier(Math.max(1, effectiveStreak)),
    perks,
    can_spin_today: perks.daily_spin_unlocked && user.last_spin_date !== today,
    can_claim_free_pack_today: (getSetting('pack_arena_enabled', '1') !== '0') && perks.daily_free_pack_unlocked && user.last_free_pack_date !== today,
    kid_mode: Boolean(user.kid_mode),
    spin_segments: perks.daily_spin_unlocked
      ? getDailySpinSegments(perks.spin_tier, getSetting('pack_arena_enabled', '1') !== '0')
      : getDailySpinSegments(1, getSetting('pack_arena_enabled', '1') !== '0'),
    vault_stats: {
      card_count: vaultStats.card_count || 0,
      vault_value_pence: vaultStats.vault_value_pence || 0,
      best_pull_pence: vaultStats.best_pull_pence || 0,
      grail_count: vaultStats.grail_count || 0,
    },
    lifetime_stats: {
      total_chores_done: user.total_chores_done || 0,
      total_packs_opened: user.total_packs_opened || 0,
      total_pack_spent_pence: user.total_spent_pence || 0,
      total_pulled_value_pence: vaultStats.total_pulled_value_pence || 0,
      total_cards_pulled: vaultStats.total_cards_pulled || 0,
      total_sold_pence: user.total_sold_pence || 0,
      vault_value_pence: vaultStats.vault_value_pence || 0,
      total_rewards_bought: rewardStats.rewards_bought || 0,
      total_rewards_spent_pence: rewardStats.rewards_spent_pence || 0,
      net_pack_pnl_pence: (vaultStats.total_pulled_value_pence || 0) - (user.total_spent_pence || 0),
    },
    top_cards: topCards,
  };
}

function applyXpAndCoins(userId, addCoinsPence, addXp, updateStreak = false) {
  const user = db.prepare('SELECT * FROM users WHERE id = ?').get(userId);
  if (!user) throw new Error('User not found');

  const today = todayIsoDate();
  let newStreak = user.streak_days;
  let newLastChoreDate = user.last_chore_date;

  if (updateStreak) {
    const protectedDates = getUserProtectedDates(db, userId);
    newStreak = computeNextStreakOnActivity(user, protectedDates, today);
    newLastChoreDate = today;
  }

  const newXp = user.xp + Math.max(0, Math.round(addXp));
  const oldLevel = user.level;
  const newLevel = getLevelFromXp(newXp);
  const newCoins = Math.max(0, user.coins_pence + Math.round(addCoinsPence));

  db.prepare(`
    UPDATE users
    SET coins_pence = ?, xp = ?, level = ?, streak_days = ?, last_chore_date = ?,
        total_chores_done = total_chores_done + ?
    WHERE id = ?
  `).run(newCoins, newXp, newLevel, newStreak, newLastChoreDate, updateStreak ? 1 : 0, userId);

  if (newLevel > oldLevel) {
    logActivity(
      userId,
      'level_up',
      `${user.name} leveled up to Level ${newLevel}!`,
      0,
      { old_level: oldLevel, new_level: newLevel }
    );
  }

  const packs = getPacksFromDb(db, false);
  const milestones = getMilestonesFromDb(db);
  return {
    leveled_up: newLevel > oldLevel,
    old_level: oldLevel,
    new_level: newLevel,
    new_perks: getLevelPerks(newLevel, packs, milestones),
    user: enrichUser(db.prepare('SELECT * FROM users WHERE id = ?').get(userId), packs, milestones),
  };
}

const VALID_TODO_CATEGORIES = ['one_off', 'daily', 'weekly', 'biweekly', 'monthly', 'quarterly', 'biannual', 'yearly'];

const RECURRING_TODO_RESET_DAYS = {
  weekly: 7,
  biweekly: 14,
  monthly: 30,
  quarterly: 90,
  biannual: 180,
  yearly: 365,
};

function refreshRecurringTodos() {
  const today = todayIsoDate();
  const householdHolidays = getHouseholdHolidays(db);
  // Pause recurring quest resets while the whole household is away on holiday!
  if (householdHolidays.some(h => h.start_date <= today && h.end_date >= today)) {
    return;
  }

  db.prepare(`
    UPDATE todos
    SET completed_at = NULL, completed_by = NULL
    WHERE category = 'daily' AND completed_at IS NOT NULL AND substr(completed_at, 1, 10) < ?
  `).run(today);

  const resetStmt = db.prepare(`
    UPDATE todos
    SET completed_at = NULL, completed_by = NULL
    WHERE category = ? AND completed_at IS NOT NULL AND completed_at < ?
  `);
  const nowMs = Date.now();
  for (const [cat, days] of Object.entries(RECURRING_TODO_RESET_DAYS)) {
    const cutoffIso = new Date(nowMs - days * 86400000).toISOString();
    resetStmt.run(cat, cutoffIso);
  }
}

function extractActivityMeta(metaJson) {
  if (!metaJson) return {};
  try {
    const parsed = JSON.parse(metaJson);
    return parsed && typeof parsed === 'object' ? parsed : {};
  } catch {
    return {};
  }
}

function extractActivityNote(metaJson) {
  const parsed = extractActivityMeta(metaJson);
  return typeof parsed.note === 'string' ? parsed.note : '';
}

function getSetting(key, fallback = '') {
  const row = db.prepare('SELECT value FROM settings WHERE key = ?').get(key);
  return row ? row.value : fallback;
}

function getBootstrapData(authUser) {
  refreshRecurringTodos();

  const packs = getPacksFromDb(db, false);
  const allPacks = authUser.role === 'admin' ? getPacksFromDb(db, true) : packs;
  const volatilities = getVolatilitiesFromDb(db);
  const milestones = getMilestonesFromDb(db);

  const rawUsers = db.prepare('SELECT * FROM users ORDER BY id ASC').all();
  const users = rawUsers.map(u => enrichUser(u, packs, milestones));
  const activeUser = users.find(u => u.id === authUser.id);

  const rooms = db.prepare('SELECT * FROM rooms ORDER BY sort_order ASC, id ASC').all();
  const chores = db.prepare(`
    SELECT c.*, u.name AS completed_by_name, a.name AS assigned_to_name
    FROM chores c
    LEFT JOIN users u ON u.id = c.last_completed_by
    LEFT JOIN users a ON a.id = c.assigned_to
    WHERE c.is_active = 1
    ORDER BY c.room_id ASC, c.id ASC
  `).all();

  const nowMs = Date.now();
  const todayStr = todayIsoDate();
  const allHolidays = getAllHolidays(db);
  const householdHolidays = allHolidays.filter(h => h.scope === 'household');
  const activeHouseholdHoliday = householdHolidays.find(h => h.start_date <= todayStr && h.end_date >= todayStr) || null;

  const roomsWithChores = rooms.map(room => {
    const roomChores = chores
      .filter(c => c.room_id === room.id)
      .map(c => ({ ...c, health: computeChoreHealth(c, nowMs, householdHolidays) }));
    const avgHp = roomChores.length
      ? Math.round(roomChores.reduce((s, c) => s + c.health.hp, 0) / roomChores.length)
      : 100;
    return { ...room, avg_hp: avgHp, chores: roomChores };
  });

  const todos = db.prepare(`
    SELECT t.*, u.name AS completed_by_name, a.name AS assigned_to_name
    FROM todos t
    LEFT JOIN users u ON u.id = t.completed_by
    LEFT JOIN users a ON a.id = t.assigned_to
    ORDER BY (t.completed_at IS NOT NULL) ASC, t.category ASC, t.id DESC
  `).all();

  const shopRewards = db.prepare(
    authUser.role === 'admin'
      ? 'SELECT * FROM shop_rewards ORDER BY is_active DESC, cost_pence ASC, id ASC'
      : 'SELECT * FROM shop_rewards WHERE is_active = 1 ORDER BY cost_pence ASC, id ASC'
  ).all();

  const redemptions = db.prepare(
    authUser.role === 'admin'
      ? `SELECT r.*, u.name AS user_name, u.avatar AS user_avatar
         FROM reward_redemptions r
         JOIN users u ON u.id = r.user_id
         ORDER BY (r.status = 'pending') DESC, r.id DESC
         LIMIT 60`
      : `SELECT r.*, u.name AS user_name, u.avatar AS user_avatar
         FROM reward_redemptions r
         JOIN users u ON u.id = r.user_id
         WHERE r.user_id = ?
         ORDER BY r.id DESC
         LIMIT 40`
  ).all(...(authUser.role === 'admin' ? [] : [authUser.id]));

  const activity = db.prepare(`
    SELECT a.*, u.name AS user_name, u.avatar AS user_avatar, u.color AS user_color, u.equipped_badge AS user_badge,
           (SELECT COUNT(*) FROM activity_cheers ac WHERE ac.activity_id = a.id) AS cheer_count,
           EXISTS(SELECT 1 FROM activity_cheers ac WHERE ac.activity_id = a.id AND ac.user_id = ?) AS cheered_by_me
    FROM activity_log a
    LEFT JOIN users u ON u.id = a.user_id
    ORDER BY a.id DESC
    LIMIT 80
  `).all(authUser.id).map(row => {
    const meta = extractActivityMeta(row.meta_json);
    return {
      ...row,
      note: typeof meta.note === 'string' ? meta.note : '',
      can_undo: ['chore', 'chore_split', 'todo'].includes(row.type) && !meta.undone,
      is_undone: Boolean(meta.undone),
      cheer_count: Number(row.cheer_count || 0),
      cheered_by_me: Boolean(row.cheered_by_me),
      user_badge_icon: row.user_badge ? (getBadgeById(db, row.user_badge)?.icon || '') : '',
    };
  });

  const householdTotals = users
    .filter(u => u.role !== 'household')
    .reduce(
    (acc, u) => {
      const ls = u.lifetime_stats;
      acc.total_chores_done += ls.total_chores_done;
      acc.total_packs_opened += ls.total_packs_opened;
      acc.total_pack_spent_pence += ls.total_pack_spent_pence;
      acc.total_pulled_value_pence += ls.total_pulled_value_pence;
      acc.total_sold_pence += ls.total_sold_pence;
      acc.total_vault_value_pence += ls.vault_value_pence;
      acc.total_rewards_bought += ls.total_rewards_bought;
      acc.total_rewards_spent_pence += ls.total_rewards_spent_pence;
      return acc;
    },
    {
      total_chores_done: 0,
      total_packs_opened: 0,
      total_pack_spent_pence: 0,
      total_pulled_value_pence: 0,
      total_sold_pence: 0,
      total_vault_value_pence: 0,
      total_rewards_bought: 0,
      total_rewards_spent_pence: 0,
    }
  );
  householdTotals.net_pack_pnl_pence =
    householdTotals.total_pulled_value_pence - householdTotals.total_pack_spent_pence;

  const achievements = getUserAchievementsState(db, authUser.id);
  const monthlyEval = evaluateMonthlyGoals(db, logActivity);
  const monthlyGoals = {
    ...monthlyEval,
    goals: monthlyEval.goals.map(g => ({
      ...g,
      already_claimed: g.claimed_user_ids.includes(authUser.id),
      can_claim: g.status === 'completed' && !g.claimed_user_ids.includes(authUser.id),
    })),
  };

  const catalogStats = db.prepare(`
    SELECT COUNT(*) AS total_cards, COUNT(DISTINCT set_id) AS total_sets, COUNT(DISTINCT series_id) AS total_series
    FROM cards_catalog
  `).get();

  const syncedSets = db.prepare(`
    SELECT set_id, set_name, series_id, series_name, COUNT(*) AS card_count
    FROM cards_catalog
    GROUP BY set_id
    ORDER BY card_count DESC
    LIMIT 180
  `).all();

  const seriesList = db.prepare(`
    SELECT series_id, MAX(series_name) AS series_name, COUNT(*) AS card_count, COUNT(DISTINCT set_id) AS set_count
    FROM cards_catalog
    WHERE series_id != ''
    GROUP BY series_id
    ORDER BY card_count DESC
  `).all();

  const shoppingSharedCount = db.prepare(`
    SELECT COUNT(*) AS cnt FROM shopping_items WHERE list_scope = 'shared' AND is_checked = 0
  `).get().cnt;
  const shoppingPrivateCount = authUser.role === 'household'
    ? 0
    : db.prepare(`
        SELECT COUNT(*) AS cnt FROM shopping_items
        WHERE list_scope = 'private' AND owner_user_id = ? AND is_checked = 0
      `).get(authUser.id).cnt;

  const notesSharedCount = db.prepare(`
    SELECT COUNT(*) AS cnt FROM fridge_notes WHERE list_scope = 'shared'
  `).get().cnt;
  const notesPrivateCount = authUser.role === 'household'
    ? 0
    : db.prepare(`
        SELECT COUNT(*) AS cnt FROM fridge_notes
        WHERE list_scope = 'private' AND owner_user_id = ?
      `).get(authUser.id).cnt;

  const pendingTradesCount = authUser.role === 'household'
    ? 0
    : db.prepare(`SELECT COUNT(*) AS cnt FROM card_trades WHERE to_user_id = ? AND status = 'pending'`).get(authUser.id).cnt;

  const allFlatChores = roomsWithChores.flatMap(r => r.chores);
  const houseAvgHealth = allFlatChores.length
    ? Math.round(allFlatChores.reduce((a, c) => a + c.health.hp, 0) / allFlatChores.length)
    : 100;
  const mascot = getMascotState(db, houseAvgHealth);
  const questTrail = ensureMonthlyQuestTrail(db);
  const spotlight = getDailySpotlightChore(db);
  const strictModeChildren = getSetting('strict_mode_children', '0') === '1';
  const pendingApprovalsCount = authUser.role === 'admin'
    ? db.prepare(`SELECT COUNT(*) AS cnt FROM chore_submissions WHERE status = 'pending'`).get().cnt
    : db.prepare(`SELECT COUNT(*) AS cnt FROM chore_submissions WHERE user_id = ? AND status = 'pending'`).get(authUser.id).cnt;
  const pushDevicesCount = db.prepare(`SELECT COUNT(*) AS cnt FROM push_subscriptions WHERE user_id = ?`).get(authUser.id).cnt;
  const userPushPrefs = (() => {
    const defaults = {
      task_due_soon: true,
      task_completed: true,
      pact_risk: true,
      trade_offer: true,
      reward_redeem: true,
      big_pull: true,
    };
    try {
      const parsed = JSON.parse(authUser.push_prefs_json || '{}');
      return parsed && typeof parsed === 'object' ? { ...defaults, ...parsed } : defaults;
    } catch {
      return defaults;
    }
  })();

  const curSlug = getCurrentHouseholdSlug();
  const curHhMeta = getHouseholdBySlug(curSlug) || { slug: 'default', name: getSetting('household_name', 'HouseQuest HQ'), icon: '⚡' };
  const isServerAdmin = authUser.role === 'admin' && curSlug === 'default';

  const localVer = getLocalVersionInfo();
  const cachedUpd = getCachedUpdateSummary();
  if (!cachedUpd) checkLatestVersion().catch(() => {});

  return {
    app_version: {
      version: localVer.version,
      commit_sha: localVer.commit_sha,
      build_date: localVer.build_date,
      repo_url: localVer.repo_url,
      update_check: cachedUpd,
    },
    household_slug: curSlug,
    household_icon: curHhMeta.icon || '⚡',
    household_name: getSetting('household_name', curHhMeta.name || 'HouseQuest HQ'),
    household_seasonal_effect: getSetting('household_seasonal_effect', 'none'),
    pack_arena_enabled: getSetting('pack_arena_enabled', '1') !== '0',
    casino_enabled: getSetting('casino_enabled', '1') !== '0',
    pet_care_enabled: getSetting('pet_care_enabled', '1') !== '0',
    casino_config: getCasinoConfig(db),
    is_server_admin: isServerAdmin,
    households: listHouseholds({ includeStats: isServerAdmin }),
    registration_enabled: getSetting('registration_enabled', '0') !== '0',
    default_password_count: authUser.role === 'admin'
      ? rawUsers.filter(u => Number(u.must_change_password) === 1).length
      : 0,
    last_full_card_sync: getSetting('last_full_card_sync', ''),
    ha_api_key: authUser.role === 'admin' ? getSetting('ha_api_key', '') : '',
    webhook_config: authUser.role === 'admin' ? getWebhookConfig(db) : null,
    strict_mode_children: strictModeChildren,
    pending_approvals_count: pendingApprovalsCount,
    push_devices_count: pushDevicesCount,
    push_prefs: userPushPrefs,
    mascot,
    quest_trail: questTrail,
    spotlight,
    pending_trades_count: pendingTradesCount,
    shopping_shared_count: shoppingSharedCount,
    shopping_private_count: shoppingPrivateCount,
    notes_shared_count: notesSharedCount,
    notes_private_count: notesPrivateCount,
    users,
    active_user: activeUser,
    rooms: roomsWithChores,
    todos,
    holidays: allHolidays,
    active_household_holiday: activeHouseholdHoliday,
    shop_rewards: shopRewards,
    redemptions,
    packs,
    all_packs: allPacks,
    pull_tier_profiles: Object.values(PULL_TIER_PROFILES),
    volatility_profiles: volatilities,
    level_milestones: milestones,
    admin_monthly_templates: authUser.role === 'admin' ? getMonthlyTemplatesFromDb(db, true) : [],
    admin_achievements: authUser.role === 'admin' ? getAchievementsFromDb(db, true) : [],
    monthly_rule_types: MONTHLY_RULE_TYPES,
    achievement_metrics: ACHIEVEMENT_METRICS,
    popular_sets: POPULAR_SETS,
    synced_sets: syncedSets,
    series_list: seriesList,
    catalog_count: catalogStats.total_cards,
    catalog_sets_count: catalogStats.total_sets,
    catalog_series_count: catalogStats.total_series,
    household_totals: householdTotals,
    achievements,
    monthly_goals: monthlyGoals,
    activity,
  };
}

function verifyHaApiKey(req) {
  const configured = getSetting('ha_api_key', '').trim();
  if (!configured) return false;
  let candidate = String(req.headers['x-api-key'] || '').trim();
  if (!candidate) {
    const authHeader = String(req.headers.authorization || '').trim();
    if (authHeader.toLowerCase().startsWith('bearer ')) {
      candidate = authHeader.slice(7).trim();
    }
  }
  if (!candidate) return false;
  const a = Buffer.from(configured, 'utf8');
  const b = Buffer.from(candidate, 'utf8');
  if (a.length !== b.length) return false;
  return crypto.timingSafeEqual(a, b);
}

function resolveHaUser(body, idField = 'user_id', usernameField = 'username', labelField = 'player') {
  if (body[idField] !== undefined && body[idField] !== null && body[idField] !== '') {
    const u = db.prepare('SELECT * FROM users WHERE id = ?').get(Number(body[idField]));
    if (u) return u;
  }
  const uname = String(body[usernameField] || '').trim();
  if (uname) {
    const u = db.prepare('SELECT * FROM users WHERE LOWER(username) = LOWER(?)').get(uname);
    if (u) return u;
  }
  const raw = String(body[labelField] || '').trim();
  if (!raw || raw.toLowerCase() === 'none' || raw.toLowerCase().startsWith('none (')) return null;
  const allUsers = db.prepare('SELECT * FROM users ORDER BY id ASC').all();
  const low = raw.toLowerCase();
  return (
    allUsers.find(u =>
      String(u.id) === raw ||
      u.username.toLowerCase() === low ||
      u.name.toLowerCase() === low ||
      `${u.avatar} ${u.name}`.toLowerCase() === low ||
      `${u.name} (@${u.username})`.toLowerCase() === low ||
      `${u.avatar} ${u.name} (@${u.username})`.toLowerCase() === low
    ) || null
  );
}

function performChoreCompletion(actorUser, choreId, {
  splitWithId = null,
  splitUserIds = null,
  splitRatios = null,
  splitHousehold = false,
  note = '',
  proofImageData = '',
  bypassApproval = false,
  isAdminActor = false,
} = {}) {
  const completionNote = String(note || '').trim().slice(0, 240);
  const safeProof = String(proofImageData || '').startsWith('data:image/')
    ? String(proofImageData).slice(0, 650000)
    : '';

  const chore = db.prepare('SELECT c.*, r.name AS room_name FROM chores c JOIN rooms r ON r.id = c.room_id WHERE c.id = ?').get(choreId);
  if (!chore) return { status: 404, body: { error: 'Chore not found' } };

  // Build participant list for multi-user or household auto-split
  let participants = [];
  if (splitHousehold) {
    participants = db.prepare(`SELECT * FROM users WHERE role != 'household' ORDER BY (role = 'admin') DESC, id ASC`).all();
    if (!participants.length) return { status: 400, body: { error: 'No household members found to split with' } };
  } else if (Array.isArray(splitUserIds) && splitUserIds.length > 0) {
    const uniqIds = [...new Set(splitUserIds.map(Number).filter(Boolean))];
    for (const pid of uniqIds) {
      const pu = db.prepare(`SELECT * FROM users WHERE id = ? AND role != 'household'`).get(pid);
      if (pu) participants.push(pu);
    }
    if (!participants.length) return { status: 400, body: { error: 'Select at least one household member' } };
  } else if (splitWithId) {
    if (!actorUser || actorUser.role === 'household') {
      return { status: 400, body: { error: 'Select a household member who completed this chore' } };
    }
    if (splitWithId === actorUser.id) {
      return { status: 400, body: { error: 'Choose another household member to split this chore with!' } };
    }
    const partner = db.prepare(`SELECT * FROM users WHERE id = ? AND role != 'household'`).get(splitWithId);
    if (!partner) return { status: 404, body: { error: 'Selected partner account not found' } };
    participants = [actorUser, partner];
  } else {
    if (!actorUser || actorUser.role === 'household') {
      return { status: 400, body: { error: 'Please pick who completed this chore (or split across the household)!' } };
    }
    participants = [actorUser];
  }

  const primaryUser = participants[0];

  // Strict Mode check: require Admin approval before paying out coins/XP
  const strictChildren = getSetting('strict_mode_children', '0') === '1';
  const needsApproval =
    !bypassApproval &&
    !isAdminActor &&
    primaryUser.role !== 'admin' &&
    (Number(chore.require_approval) === 1 || (primaryUser.role === 'child' && strictChildren));

  if (needsApproval) {
    const subInfo = db.prepare(`
      INSERT INTO chore_submissions (chore_id, user_id, split_user_ids_json, split_ratios_json, note, proof_image_data, status)
      VALUES (?, ?, ?, ?, ?, ?, 'pending')
    `).run(
      choreId,
      primaryUser.id,
      JSON.stringify(participants.map(p => p.id)),
      JSON.stringify(Array.isArray(splitRatios) ? splitRatios : []),
      completionNote,
      safeProof
    );
    const subId = Number(subInfo.lastInsertRowid);
    dispatchWebhookEvent(db, 'task_completed', {
      title: `🛡️ Approval Needed: ${chore.title}`,
      message: `${primaryUser.avatar || '⚡'} **${primaryUser.name}** submitted **${chore.title}** (${chore.room_name}) for Admin approval${safeProof ? ' (📸 Photo attached)' : ''}${completionNote ? `\n📝 "${completionNote}"` : ''}`,
      color: 0xf59e0b,
      meta: { kind: 'approval_pending', submission_id: subId, chore_id: choreId, task_title: chore.title },
    });
    return {
      status: 202,
      body: {
        pending_approval: true,
        submission_id: subId,
        chore_id: choreId,
        message: `🛡️ Submitted "${chore.title}" for Admin approval! Coins & XP will arrive once approved.`,
      },
    };
  }

  const householdHolidays = getHouseholdHolidays(db);
  const health = computeChoreHealth(chore, Date.now(), householdHolidays);
  const today = todayIsoDate();
  const protectedDates = getUserProtectedDates(db, primaryUser.id);
  const nextStreak = computeNextStreakOnActivity(primaryUser, protectedDates, today);

  const streakMult = getStreakMultiplier(nextStreak);
  const rescueMult = health.rescue_bonus ? 1.15 : 1.0;
  const freshnessScale = health.hp >= 92 ? 0.35 : 1.0;

  // Daily Spotlight Mission bonus (+£0.25 & +20 XP once per day)
  const spotlight = getDailySpotlightChore(db);
  let spotlightBonus = false;
  let spotCoins = 0;
  let spotXp = 0;
  if (spotlight && !spotlight.claimed && Number(spotlight.chore_id) === Number(choreId)) {
    spotlightBonus = markSpotlightClaimed(db);
    if (spotlightBonus) {
      spotCoins = Number(spotlight.bonus_pence || 25);
      spotXp = Number(spotlight.bonus_xp || 20);
    }
  }

  const totalCoins = Math.max(5, Math.round(chore.reward_pence * rescueMult * streakMult * freshnessScale)) + spotCoins;
  const totalXp = Math.max(5, Math.round(chore.xp_reward * rescueMult * streakMult * freshnessScale)) + spotXp;

  const prevLastCompletedAt = chore.last_completed_at || null;
  const prevLastCompletedBy = chore.last_completed_by || null;

  db.prepare(`
    UPDATE chores
    SET last_completed_at = ?, last_completed_by = ?
    WHERE id = ?
  `).run(new Date().toISOString(), primaryUser.id, choreId);

  if (participants.length >= 2) {
    const n = participants.length;
    // Support custom split percentages (e.g. [70, 30]) or equal split
    let ratios = null;
    if (Array.isArray(splitRatios) && splitRatios.length === n) {
      const nums = splitRatios.map(v => Math.max(5, Math.min(95, Number(v) || 0)));
      const sum = nums.reduce((a, b) => a + b, 0);
      if (sum > 0) ratios = nums.map(v => v / sum);
    }

    let shares;
    let pctLabel;
    if (ratios) {
      let coinsLeft = totalCoins;
      let xpLeft = totalXp;
      shares = participants.map((pu, idx) => {
        const isLast = idx === n - 1;
        const c = isLast ? Math.max(1, coinsLeft) : Math.max(1, Math.round(totalCoins * ratios[idx]));
        const x = isLast ? Math.max(1, xpLeft) : Math.max(1, Math.round(totalXp * ratios[idx]));
        coinsLeft -= c;
        xpLeft -= x;
        return { user: pu, coins: c, xp: x, idx, pct: Math.round(ratios[idx] * 100) };
      });
      pctLabel = shares.map(s => `${s.pct}`).join('/');
    } else {
      const baseCoins = Math.floor(totalCoins / n);
      let remCoins = totalCoins - baseCoins * n;
      const baseXp = Math.floor(totalXp / n);
      let remXp = totalXp - baseXp * n;

      shares = participants.map((pu, idx) => {
        const c = baseCoins + (remCoins > 0 ? 1 : 0);
        if (remCoins > 0) remCoins -= 1;
        const x = baseXp + (remXp > 0 ? 1 : 0);
        if (remXp > 0) remXp -= 1;
        return { user: pu, coins: c, xp: x, idx, pct: Math.round(100 / n) };
      });
      pctLabel = n === 2 ? '50/50' : `${n}-way`;
    }

    let primaryProgress = null;
    for (const s of shares) {
      const prog = applyXpAndCoins(s.user.id, s.coins, s.xp, true);
      if (s.idx === 0) primaryProgress = prog;
    }

    const splitIds = participants.map(p => p.id);
    const namesJoined = participants.map(p => p.name).join(' & ');
    const shareSummary = shares.map(s => formatGbp(s.coins)).join(' / ');

    const primaryActId = logActivity(
      primaryUser.id,
      'chore',
      `${namesJoined} split "${chore.title}" (${chore.room_name}) ${pctLabel} — ${shareSummary}${health.rescue_bonus ? ' 🛡️ Rescue Bonus!' : ''}${spotlightBonus ? ' 🎯 Spotlight +25p!' : ''}`,
      shares[0].coins,
      {
        chore_id: choreId,
        xp: shares[0].xp,
        rescue_bonus: health.rescue_bonus,
        spotlight_bonus: spotlightBonus,
        split_with_user_id: participants[1].id,
        split_with_name: participants[1].name,
        split_user_ids: splitIds,
        split_shares: shares.map(s => ({ user_id: s.user.id, coins: s.coins, xp: s.xp, pct: s.pct })),
        prev_last_completed_at: prevLastCompletedAt,
        prev_last_completed_by: prevLastCompletedBy,
        total_coins_pence: totalCoins,
        ...(completionNote ? { note: completionNote } : {}),
      }
    );

    for (const s of shares.slice(1)) {
      logActivity(
        s.user.id,
        'chore_split',
        `${s.user.name} received ${pctLabel} split with ${namesJoined} for "${chore.title}" (${chore.room_name}) (+${formatGbp(s.coins)})`,
        s.coins,
        {
          parent_activity_id: primaryActId || undefined,
          chore_id: choreId,
          xp: s.xp,
          split_with_user_id: primaryUser.id,
          split_with_name: primaryUser.name,
          split_user_ids: splitIds,
          ...(completionNote ? { note: completionNote } : {}),
        }
      );
    }

    const unlocked = checkAchievementsForUser(db, primaryUser.id, logActivity);
    for (const p of participants.slice(1)) {
      checkAchievementsForUser(db, p.id, logActivity);
    }
    evaluateMonthlyGoals(db, logActivity);
    creditMascotAndTrail(db, 1);

    dispatchWebhookEvent(db, 'task_completed', {
      title: `✅ Chore Completed (${pctLabel} Split)`,
      message: `**${namesJoined}** completed **${chore.title}** (${chore.room_name}) for **${formatGbp(totalCoins)}** (${shareSummary}, +${totalXp} XP)${health.rescue_bonus ? ' 🛡️ Rescue Bonus!' : ''}${spotlightBonus ? ' 🎯 Spotlight Bonus!' : ''}${completionNote ? `\n📝 "${completionNote}"` : ''}`,
      color: 0x22c55e,
      meta: {
        kind: 'chore',
        chore_id: choreId,
        task_title: chore.title,
        room: chore.room_name,
        split: true,
        completed_by: participants.map(p => p.name),
        coins_pence: totalCoins,
        xp: totalXp,
        rescue_bonus: Boolean(health.rescue_bonus),
        spotlight_bonus: spotlightBonus,
        note: completionNote || null,
      },
    });

    const refreshedUser = enrichUser(db.prepare('SELECT * FROM users WHERE id = ?').get(primaryUser.id));

    return {
      status: 200,
      body: {
        chore_id: choreId,
        split: true,
        split_count: n,
        split_label: pctLabel,
        split_with: { id: participants[1].id, name: participants[1].name, avatar: participants[1].avatar },
        split_members: shares.map(s => ({ id: s.user.id, name: s.user.name, avatar: s.user.avatar, coins: s.coins, xp: s.xp, pct: s.pct })),
        coins_earned: shares[0].coins,
        partner_coins: shares[1].coins,
        total_coins: totalCoins,
        xp_earned: shares[0].xp,
        partner_xp: shares[1].xp,
        rescue_bonus: health.rescue_bonus,
        spotlight_bonus: spotlightBonus,
        streak_mult: streakMult,
        maintenance_only: health.hp >= 92,
        unlocked_achievements: unlocked,
        ...primaryProgress,
        user: refreshedUser,
      },
    };
  }

  const progress = applyXpAndCoins(primaryUser.id, totalCoins, totalXp, true);

  logActivity(
    primaryUser.id,
    'chore',
    `${primaryUser.name} completed "${chore.title}" (${chore.room_name}) for ${formatGbp(totalCoins)}${health.rescue_bonus ? ' 🛡️ Rescue Bonus!' : ''}${spotlightBonus ? ' 🎯 Spotlight +25p!' : ''}`,
    totalCoins,
    {
      chore_id: choreId,
      xp: totalXp,
      rescue_bonus: health.rescue_bonus,
      spotlight_bonus: spotlightBonus,
      prev_last_completed_at: prevLastCompletedAt,
      prev_last_completed_by: prevLastCompletedBy,
      ...(completionNote ? { note: completionNote } : {}),
    }
  );

  const unlocked = checkAchievementsForUser(db, primaryUser.id, logActivity);
  evaluateMonthlyGoals(db, logActivity);
  creditMascotAndTrail(db, 1);

  dispatchWebhookEvent(db, 'task_completed', {
    title: `✅ Chore Completed: ${chore.title}`,
    message: `${primaryUser.avatar || '⚡'} **${primaryUser.name}** completed **${chore.title}** (${chore.room_name}) for **${formatGbp(totalCoins)}** (+${totalXp} XP)${health.rescue_bonus ? ' 🛡️ Rescue Bonus!' : ''}${spotlightBonus ? ' 🎯 Spotlight Bonus!' : ''}${completionNote ? `\n📝 "${completionNote}"` : ''}`,
    color: 0x22c55e,
    meta: {
      kind: 'chore',
      chore_id: choreId,
      task_title: chore.title,
      room: chore.room_name,
      split: false,
      completed_by: [primaryUser.name],
      coins_pence: totalCoins,
      xp: totalXp,
      rescue_bonus: Boolean(health.rescue_bonus),
      spotlight_bonus: spotlightBonus,
      note: completionNote || null,
    },
  });

  const refreshedUser = enrichUser(db.prepare('SELECT * FROM users WHERE id = ?').get(primaryUser.id));

  return {
    status: 200,
    body: {
      chore_id: choreId,
      completed_by: { id: primaryUser.id, name: primaryUser.name, avatar: primaryUser.avatar },
      split: false,
      coins_earned: totalCoins,
      xp_earned: totalXp,
      rescue_bonus: health.rescue_bonus,
      spotlight_bonus: spotlightBonus,
      streak_mult: streakMult,
      maintenance_only: health.hp >= 92,
      unlocked_achievements: unlocked,
      ...progress,
      user: refreshedUser,
    },
  };
}

function performTodoCompletion(actorUser, todoId, { note = '' } = {}) {
  if (!actorUser || actorUser.role === 'household') {
    return { status: 400, body: { error: 'Please pick which household member completed this quest!' } };
  }
  const completionNote = String(note || '').trim().slice(0, 240);
  const todo = db.prepare('SELECT * FROM todos WHERE id = ?').get(todoId);
  if (!todo) return { status: 404, body: { error: 'Quest not found' } };
  if (todo.completed_at) return { status: 400, body: { error: 'Quest already completed' } };

  const today = todayIsoDate();
  const protectedDates = getUserProtectedDates(db, actorUser.id);
  const nextStreak = computeNextStreakOnActivity(actorUser, protectedDates, today);
  const streakMult = getStreakMultiplier(nextStreak);

  const coinsEarned = Math.round(todo.reward_pence * streakMult);
  const xpEarned = Math.round(todo.xp_reward * streakMult);

  db.prepare('UPDATE todos SET completed_at = ?, completed_by = ? WHERE id = ?')
    .run(new Date().toISOString(), actorUser.id, todoId);

  const progress = applyXpAndCoins(actorUser.id, coinsEarned, xpEarned, true);

  logActivity(
    actorUser.id,
    'todo',
    `${actorUser.name} finished quest "${todo.title}" (+${formatGbp(coinsEarned)})`,
    coinsEarned,
    { todo_id: todoId, category: todo.category, xp: xpEarned, ...(completionNote ? { note: completionNote } : {}) }
  );

  const unlocked = checkAchievementsForUser(db, actorUser.id, logActivity);
  evaluateMonthlyGoals(db, logActivity);
  creditMascotAndTrail(db, 1);

  dispatchWebhookEvent(db, 'task_completed', {
    title: `✅ Quest Completed: ${todo.title}`,
    message: `${actorUser.avatar || '⚡'} **${actorUser.name}** finished quest **${todo.title}** (+${formatGbp(coinsEarned)}, +${xpEarned} XP)${completionNote ? `\n📝 "${completionNote}"` : ''}`,
    color: 0x22c55e,
    meta: {
      kind: 'todo',
      todo_id: todoId,
      task_title: todo.title,
      category: todo.category,
      split: false,
      completed_by: [actorUser.name],
      coins_pence: coinsEarned,
      xp: xpEarned,
      note: completionNote || null,
    },
  });

  return {
    status: 200,
    body: {
      todo_id: todoId,
      completed_by: { id: actorUser.id, name: actorUser.name, avatar: actorUser.avatar },
      coins_earned: coinsEarned,
      xp_earned: xpEarned,
      streak_mult: streakMult,
      unlocked_achievements: unlocked,
      ...progress,
      user: enrichUser(db.prepare('SELECT * FROM users WHERE id = ?').get(actorUser.id)),
    },
  };
}

function buildHaStatePayload() {
  refreshRecurringTodos();
  const packs = getPacksFromDb(db, false);
  const milestones = getMilestonesFromDb(db);
  const rawUsers = db.prepare(`SELECT * FROM users WHERE role != 'household' ORDER BY (role = 'admin') DESC, id ASC`).all();
  const users = rawUsers.map(u => {
    const e = enrichUser(u, packs, milestones);
    return {
      id: e.id,
      username: e.username,
      name: e.name,
      avatar: e.avatar,
      label: `${e.avatar} ${e.name}`,
      role: e.role,
      coins_pence: e.coins_pence,
      coins_gbp: Number((e.coins_pence / 100).toFixed(2)),
      level: e.level,
      xp: e.xp,
      streak_days: e.streak_days,
      effective_streak: e.effective_streak,
      streak_multiplier: e.streak_multiplier,
      vault_count: e.vault_stats?.card_count || 0,
      vault_value_pence: e.vault_stats?.total_value_pence || 0,
      vault_value_gbp: Number(((e.vault_stats?.total_value_pence || 0) / 100).toFixed(2)),
      can_spin_today: e.can_spin_today,
      can_claim_free_pack_today: e.can_claim_free_pack_today,
    };
  });

  const nowMs = Date.now();
  const todayStr = todayIsoDate();
  const householdHolidays = getHouseholdHolidays(db);
  const activeHolidays = db.prepare(`
    SELECT h.*, u.name AS user_name, u.avatar AS user_avatar
    FROM holidays h
    LEFT JOIN users u ON u.id = h.user_id
    WHERE h.start_date <= ? AND h.end_date >= ?
    ORDER BY h.scope ASC, h.start_date ASC
  `).all(todayStr, todayStr);
  const holidayActive = activeHolidays.some(h => h.scope === 'household');

  const rooms = db.prepare('SELECT * FROM rooms ORDER BY sort_order ASC, id ASC').all();
  const choresRaw = db.prepare(`
    SELECT c.*, u.name AS completed_by_name, a.name AS assigned_to_name
    FROM chores c
    LEFT JOIN users u ON u.id = c.last_completed_by
    LEFT JOIN users a ON a.id = c.assigned_to
    WHERE c.is_active = 1
    ORDER BY c.id ASC
  `).all();

  let hpSum = 0;
  let totalChores = 0;
  let criticalChores = 0;

  const roomsOut = rooms.map(r => {
    const rChores = choresRaw
      .filter(c => c.room_id === r.id)
      .map(c => {
        const h = computeChoreHealth(c, nowMs, householdHolidays);
        hpSum += h.hp;
        totalChores += 1;
        if (h.hp <= 25) criticalChores += 1;
        return {
          id: c.id,
          room_id: r.id,
          room_name: r.name,
          room_icon: r.icon,
          title: c.title,
          description: c.description || '',
          reward_pence: c.reward_pence,
          reward_gbp: Number((c.reward_pence / 100).toFixed(2)),
          xp_reward: c.xp_reward,
          interval_hours: c.interval_hours,
          hp: h.hp,
          status: h.hp <= 25 ? 'critical' : h.hp <= 60 ? 'warning' : 'healthy',
          rescue_bonus: h.rescue_bonus,
          paused: h.paused,
          last_completed_at: c.last_completed_at,
          last_completed_by_name: c.completed_by_name || null,
          assigned_to_name: c.assigned_to_name || null,
        };
      });
    const avgHp = rChores.length ? Math.round(rChores.reduce((s, c) => s + c.hp, 0) / rChores.length) : 100;
    return {
      id: r.id,
      name: r.name,
      icon: r.icon,
      avg_hp: avgHp,
      chores: rChores,
    };
  });

  const todos = db.prepare(`
    SELECT t.*, u.name AS completed_by_name, a.name AS assigned_to_name
    FROM todos t
    LEFT JOIN users u ON u.id = t.completed_by
    LEFT JOIN users a ON a.id = t.assigned_to
    ORDER BY (t.completed_at IS NOT NULL) ASC, t.id DESC
  `).all().map(t => ({
    id: t.id,
    title: t.title,
    notes: t.notes || '',
    category: t.category,
    reward_pence: t.reward_pence,
    reward_gbp: Number((t.reward_pence / 100).toFixed(2)),
    xp_reward: t.xp_reward,
    due_date: t.due_date || null,
    completed_at: t.completed_at || null,
    completed_by_name: t.completed_by_name || null,
    assigned_to_name: t.assigned_to_name || null,
  }));

  const monthlyGoals = evaluateMonthlyGoals(db, logActivity);
  const recentActivity = db.prepare(`
    SELECT a.id, a.type, a.summary, a.delta_pence, a.meta_json, a.created_at,
           u.name AS user_name, u.avatar AS user_avatar
    FROM activity_log a
    LEFT JOIN users u ON u.id = a.user_id
    ORDER BY a.id DESC
    LIMIT 15
  `).all().map(row => ({
    id: row.id,
    type: row.type,
    summary: row.summary,
    note: extractActivityNote(row.meta_json),
    delta_pence: row.delta_pence,
    user_name: row.user_name || '',
    user_avatar: row.user_avatar || '⚡',
    created_at: row.created_at,
  }));

  const shoppingShared = db.prepare(`
    SELECT id, name, quantity, category, notes, is_checked
    FROM shopping_items
    WHERE list_scope = 'shared' AND is_checked = 0
    ORDER BY category ASC, id DESC
  `).all();

  return {
    household_name: getSetting('household_name', 'HouseQuest HQ'),
    server_time: new Date().toISOString(),
    summary: {
      avg_house_hp: totalChores ? Math.round(hpSum / totalChores) : 100,
      critical_chores: criticalChores,
      total_chores: totalChores,
      pending_todos: todos.filter(t => !t.completed_at).length,
      shopping_shared_count: shoppingShared.length,
      holiday_active: holidayActive,
    },
    users,
    rooms: roomsOut,
    todos,
    shopping_shared: shoppingShared,
    monthly_goals: {
      month_key: monthlyGoals.month_key,
      month_label: monthlyGoals.month_label,
      goals: (monthlyGoals.goals || []).map(g => ({
        id: g.id,
        icon: g.icon,
        title: g.title,
        status: g.status,
        progress: g.progress,
        target: g.target,
        progress_pct: g.progress_pct,
        at_risk_warning: g.at_risk_warning || '',
        broken_reason: g.broken_reason || '',
      })),
    },
    active_holidays: activeHolidays,
    recent_activity: recentActivity,
  };
}

function clientIp(req) {
  return req.headers['x-forwarded-for']?.split(',')[0]?.trim() || req.socket?.remoteAddress || 'unknown';
}

function resolveRequestHouseholdSlug(req, urlObj) {
  const pathname = urlObj.pathname;
  if (pathname.startsWith('/api/ha/')) {
    const authHeader = String(req.headers.authorization || '');
    const bearer = authHeader.startsWith('Bearer ') ? authHeader.slice(7).trim() : '';
    const key = String(req.headers['x-api-key'] || bearer || '').trim();
    if (key) {
      const matched = findHouseholdByHaApiKey(key);
      if (matched) return matched;
    }
  }
  const candidate = extractHouseholdSlugFromReq(req, urlObj);
  if (candidate && getHouseholdBySlug(candidate)) return candidate;
  return 'default';
}

async function handleApi(req, res, urlObj) {
  res._hqSecHeaders = buildSecurityHeaders(req);
  const resolvedSlug = resolveRequestHouseholdSlug(req, urlObj);
  return runWithHousehold(resolvedSlug, () => handleApiInTenant(req, res, urlObj, resolvedSlug));
}

async function handleApiInTenant(req, res, urlObj, currentSlug) {
  const pathname = urlObj.pathname;
  const method = req.method;

  try {
    // ========================================================================
    // APP VERSION, LIVE UPDATE CHECKER & CHANGELOG
    // ========================================================================
    if (method === 'GET' && pathname === '/api/version') {
      const wantForce = urlObj.searchParams.get('force') === '1' || urlObj.searchParams.get('force') === 'true';
      const force = wantForce && Boolean(getAuthenticatedUser(db, req, currentSlug));
      const local = getLocalVersionInfo();
      const updateCheck = await checkLatestVersion({ force });
      return json(res, 200, {
        version: local.version,
        commit_sha: local.commit_sha,
        build_date: local.build_date,
        repo_url: local.repo_url,
        update_check: updateCheck,
        changelog: local.changelog,
      });
    }

    // ========================================================================
    // PUBLIC MULTI-HOUSEHOLD PICKER & AUTH ENDPOINTS
    // ========================================================================
    if (method === 'GET' && pathname === '/api/households/public') {
      const curMeta = getHouseholdBySlug(currentSlug) || { slug: 'default', name: getSetting('household_name', 'HouseQuest HQ'), icon: '⚡' };
      return json(res, 200, {
        current_household: curMeta,
        households: listHouseholds(),
      });
    }

    if (method === 'POST' && pathname === '/api/households/select') {
      const body = await readJsonBody(req);
      const targetSlug = String(body.slug || 'default').trim().toLowerCase();
      const hh = getHouseholdBySlug(targetSlug);
      if (!hh) return json(res, 404, { error: 'Household not found' });
      return json(
        res,
        200,
        { ok: true, household: hh },
        { 'Set-Cookie': [buildHouseholdCookie(hh.slug, undefined, req), clearSessionCookie(req)] }
      );
    }

    if (method === 'GET' && pathname === '/api/auth/avatars') {
      const users = db.prepare(`
        SELECT username, name, avatar, color, role, level, must_change_password
        FROM users
        WHERE can_login != 0 OR role = 'admin'
        ORDER BY (role = 'admin') DESC, name ASC
      `).all();
      const hasDefaultPasswords = users.some(u => u.must_change_password === 1);
      const curMeta = getHouseholdBySlug(currentSlug) || { slug: 'default', name: getSetting('household_name', 'HouseQuest HQ'), icon: '⚡' };
      const extraHeaders = urlObj.searchParams.get('h')
        ? { 'Set-Cookie': buildHouseholdCookie(currentSlug, undefined, req) }
        : {};
      return json(res, 200, {
        household_slug: currentSlug,
        household_icon: curMeta.icon || '⚡',
        household_name: getSetting('household_name', curMeta.name || 'HouseQuest HQ'),
        household_seasonal_effect: getSetting('household_seasonal_effect', 'none'),
        pack_arena_enabled: getSetting('pack_arena_enabled', '1') !== '0',
        casino_enabled: getSetting('casino_enabled', '1') !== '0',
        households: listHouseholds(),
        registration_enabled: getSetting('registration_enabled', '0') !== '0',
        has_users: users.length > 0,
        has_default_passwords: hasDefaultPasswords,
        users: users.map(({ must_change_password: _m, ...u }) => u),
      }, extraHeaders);
    }

    if (method === 'POST' && pathname === '/api/auth/login') {
      const body = await readJsonBody(req);
      const username = String(body.username || '').trim().toLowerCase();
      const password = String(body.password || '');
      if (!username || !password) {
        return json(res, 400, { error: 'Username and password are required' });
      }

      const ipKey = `ip:${clientIp(req)}`;
      const userKey = `user:${currentSlug}:${username}`;
      if (!checkRateLimit(ipKey) || !checkRateLimit(userKey)) {
        return json(res, 429, { error: 'Too many failed login attempts. Please wait a few minutes.' });
      }

      const user = db.prepare('SELECT * FROM users WHERE username = ? COLLATE NOCASE').get(username);
      if (!user || !verifyPassword(password, user.password_hash)) {
        recordLoginFailure(ipKey);
        recordLoginFailure(userKey);
        return json(res, 401, { error: 'Invalid username or password' });
      }
      if (user.role !== 'admin' && user.can_login === 0) {
        return json(res, 403, { error: 'An admin disabled login for this account' });
      }

      clearLoginFailures(userKey);
      const token = signToken(db, user, currentSlug);
      return json(
        res,
        200,
        { token, household_slug: currentSlug, user: enrichUser(user) },
        { 'Set-Cookie': [buildSessionCookie(token, undefined, req), buildHouseholdCookie(currentSlug, undefined, req)] }
      );
    }

    if (method === 'POST' && pathname === '/api/auth/register') {
      const regIpKey = `reg:${clientIp(req)}`;
      if (!checkRateLimit(regIpKey, 5)) {
        return json(res, 429, { error: 'Too many account registration attempts. Please wait 15 minutes.' });
      }
      recordLoginFailure(regIpKey);

      const body = await readJsonBody(req);
      const username = String(body.username || '').trim().toLowerCase().replace(/[^a-z0-9._-]/g, '');
      const password = String(body.password || '');
      const name = String(body.name || username).trim().slice(0, 36);
      const avatar = String(body.avatar || '🧢').slice(0, 8);
      const color = String(body.color || '#6366f1').slice(0, 20);

      if (!username || username.length < 2) {
        return json(res, 400, { error: 'Username must be at least 2 characters (letters, numbers, . _ -)' });
      }
      if (password.length < 4) {
        return json(res, 400, { error: 'Password must be at least 4 characters' });
      }

      const userCount = db.prepare('SELECT COUNT(*) AS cnt FROM users').get().cnt;
      if (userCount > 0 && getSetting('registration_enabled', '0') === '0') {
        return json(res, 403, { error: 'Registration is currently disabled by the household admin.' });
      }

      const existing = db.prepare('SELECT id FROM users WHERE username = ? COLLATE NOCASE').get(username);
      if (existing) {
        return json(res, 409, { error: 'That username is already taken' });
      }

      const role = userCount === 0 ? 'admin' : 'member';
      const info = db.prepare(`
        INSERT INTO users (username, password_hash, must_change_password, name, avatar, color, role, coins_pence)
        VALUES (?, ?, 0, ?, ?, ?, ?, 80)
      `).run(username, hashPassword(password), name, avatar, color, role);

      const created = db.prepare('SELECT * FROM users WHERE id = ?').get(info.lastInsertRowid);
      const token = signToken(db, created, currentSlug);
      logActivity(created.id, 'user_join', `${created.name} created a HouseQuest account!`, 80);
      return json(
        res,
        201,
        { token, household_slug: currentSlug, user: enrichUser(created) },
        { 'Set-Cookie': [buildSessionCookie(token, undefined, req), buildHouseholdCookie(currentSlug, undefined, req)] }
      );
    }

    if (method === 'POST' && pathname === '/api/auth/logout') {
      return json(res, 200, { ok: true }, { 'Set-Cookie': clearSessionCookie(req) });
    }

    // ========================================================================
    // HOME ASSISTANT INTEGRATION API (X-API-Key / Bearer Token Auth)
    // Lets Home Assistant read household state & complete chores/quests as
    // any selected household member without logging in or switching accounts.
    // ========================================================================
    if (pathname.startsWith('/api/ha/')) {
      const haIpKey = `ha:${clientIp(req)}`;
      if (!checkRateLimit(haIpKey, 15)) {
        return json(res, 429, { error: 'Too many invalid Home Assistant API key attempts. Please wait a few minutes.' });
      }
      if (!verifyHaApiKey(req)) {
        recordLoginFailure(haIpKey);
        return json(res, 401, { error: 'Invalid or missing HouseQuest Home Assistant API key' });
      }
      clearLoginFailures(haIpKey);

      if (method === 'GET' && pathname === '/api/ha/state') {
        return json(res, 200, buildHaStatePayload());
      }

      const haChoreMatch = pathname.match(/^\/api\/ha\/chores\/(\d+)\/complete$/);
      if (haChoreMatch && method === 'POST') {
        const choreId = Number(haChoreMatch[1]);
        const body = await readJsonBody(req);
        if (body.split_household) {
          const result = performChoreCompletion(null, choreId, { splitHousehold: true, note: body.note || '' });
          return json(res, result.status, result.body);
        }
        const actor = resolveHaUser(body, 'user_id', 'username', 'player');
        if (!actor) {
          return json(res, 400, { error: 'Specify which household member completed the chore (user_id, username, or player)' });
        }
        const splitPartner = resolveHaUser(body, 'split_with_user_id', 'split_with_username', 'split_with');
        const splitWithId = splitPartner && splitPartner.id !== actor.id ? splitPartner.id : null;
        const result = performChoreCompletion(actor, choreId, { splitWithId, note: body.note || '' });
        return json(res, result.status, result.body);
      }

      const haTodoMatch = pathname.match(/^\/api\/ha\/todos\/(\d+)\/complete$/);
      if (haTodoMatch && method === 'POST') {
        const todoId = Number(haTodoMatch[1]);
        const body = await readJsonBody(req);
        const actor = resolveHaUser(body, 'user_id', 'username', 'player');
        if (!actor) {
          return json(res, 400, { error: 'Specify which household member completed the quest (user_id, username, or player)' });
        }
        const result = performTodoCompletion(actor, todoId, { note: body.note || '' });
        return json(res, result.status, result.body);
      }

      if (method === 'POST' && pathname === '/api/ha/holidays') {
        const body = await readJsonBody(req);
        const todayStr = todayIsoDate();
        const startDate = /^\d{4}-\d{2}-\d{2}$/.test(String(body.start_date || '')) ? String(body.start_date) : todayStr;
        const defaultEnd = new Date(Date.now() + 7 * 86400000).toISOString().slice(0, 10);
        const endDate = /^\d{4}-\d{2}-\d{2}$/.test(String(body.end_date || '')) ? String(body.end_date) : defaultEnd;
        if (endDate < startDate) return json(res, 400, { error: 'End date must be on or after start date' });
        const title = String(body.title || 'Home Assistant Holiday Mode').trim().slice(0, 60);
        const icon = String(body.icon || '✈️').trim().slice(0, 8) || '✈️';
        const scope = body.scope === 'user' ? 'user' : 'household';
        const actor = resolveHaUser(body, 'user_id', 'username', 'player') || db.prepare('SELECT * FROM users ORDER BY (role = \'admin\') DESC, id ASC LIMIT 1').get();
        const targetUserId = scope === 'user' ? (actor?.id || null) : null;
        const info = db.prepare(`
          INSERT INTO holidays (user_id, scope, title, icon, start_date, end_date, created_by)
          VALUES (?, ?, ?, ?, ?, ?, ?)
        `).run(targetUserId, scope, title, icon, startDate, endDate, actor?.id || null);
        return json(res, 201, { ok: true, id: Number(info.lastInsertRowid) });
      }

      if (method === 'POST' && pathname === '/api/ha/holidays/end-active') {
        const todayStr = todayIsoDate();
        const yesterdayStr = new Date(Date.now() - 86400000).toISOString().slice(0, 10);
        const active = db.prepare(`SELECT * FROM holidays WHERE scope = 'household' AND start_date <= ? AND end_date >= ?`).all(todayStr, todayStr);
        for (const h of active) {
          if (h.start_date >= todayStr) {
            db.prepare('DELETE FROM holidays WHERE id = ?').run(h.id);
          } else {
            db.prepare('UPDATE holidays SET end_date = ? WHERE id = ?').run(yesterdayStr, h.id);
          }
        }
        return json(res, 200, { ok: true, ended: active.length });
      }

      if (method === 'POST' && pathname === '/api/ha/shopping') {
        const body = await readJsonBody(req);
        const name = String(body.name || '').trim().slice(0, 120);
        if (!name) return json(res, 400, { error: 'Item name is required' });
        const quantity = String(body.quantity || '').trim().slice(0, 40);
        const category = String(body.category || 'Groceries').trim().slice(0, 40) || 'Groceries';
        const notes = String(body.notes || '').trim().slice(0, 200);
        const actor = resolveHaUser(body, 'user_id', 'username', 'player');
        const info = db.prepare(`
          INSERT INTO shopping_items (list_scope, owner_user_id, name, quantity, category, notes, added_by)
          VALUES ('shared', NULL, ?, ?, ?, ?, ?)
        `).run(name, quantity, category, notes, actor?.id || null);
        return json(res, 201, { ok: true, id: Number(info.lastInsertRowid) });
      }

      const haShopMatch = pathname.match(/^\/api\/ha\/shopping\/(\d+)$/);
      if (haShopMatch && method === 'PATCH') {
        const id = Number(haShopMatch[1]);
        const existing = db.prepare(`SELECT * FROM shopping_items WHERE id = ? AND list_scope = 'shared'`).get(id);
        if (!existing) return json(res, 404, { error: 'Shared shopping item not found' });
        const body = await readJsonBody(req);
        const name = body.name !== undefined ? String(body.name).trim().slice(0, 120) : existing.name;
        const quantity = body.quantity !== undefined ? String(body.quantity).trim().slice(0, 40) : existing.quantity;
        const notes = body.notes !== undefined ? String(body.notes).trim().slice(0, 200) : existing.notes;
        let isChecked = existing.is_checked;
        let checkedAt = existing.checked_at;
        if (typeof body.is_checked === 'boolean') {
          isChecked = body.is_checked ? 1 : 0;
          checkedAt = body.is_checked ? new Date().toISOString() : null;
        }
        db.prepare(`UPDATE shopping_items SET name = ?, quantity = ?, notes = ?, is_checked = ?, checked_at = ? WHERE id = ?`)
          .run(name || existing.name, quantity, notes, isChecked, checkedAt, id);
        return json(res, 200, { ok: true, id, is_checked: Boolean(isChecked) });
      }

      if (haShopMatch && method === 'DELETE') {
        db.prepare(`DELETE FROM shopping_items WHERE id = ? AND list_scope = 'shared'`).run(Number(haShopMatch[1]));
        return json(res, 200, { ok: true });
      }

      return json(res, 404, { error: 'Unknown Home Assistant endpoint' });
    }

    // ========================================================================
    // REQUIRE AUTHENTICATION FOR ALL OTHER API ENDPOINTS
    // ========================================================================
    const authUser = getAuthenticatedUser(db, req, currentSlug);
    if (!authUser) {
      return json(res, 401, { error: 'Please sign in to continue', code: 'auth_required' });
    }
    const isAdmin = authUser.role === 'admin';
    const isServerAdmin = isAdmin && currentSlug === 'default';

    // === SERVER ADMIN MULTI-HOUSEHOLD MANAGEMENT (Primary Household Admin Only) ===
    if (method === 'GET' && pathname === '/api/server-admin/households') {
      if (!isServerAdmin) return json(res, 403, { error: 'Server Admin only (available from the primary household)' });
      return json(res, 200, { households: listHouseholds({ includeStats: true }) });
    }

    if (method === 'POST' && pathname === '/api/server-admin/households') {
      if (!isServerAdmin) return json(res, 403, { error: 'Server Admin only — only the primary household admin can create new households' });
      const body = await readJsonBody(req);
      try {
        const created = createHousehold({
          name: body.name,
          slug: body.slug,
          icon: body.icon || '🏡',
          adminUsername: body.admin_username || 'admin',
          adminName: body.admin_name || 'Admin',
          adminPassword: body.admin_password || 'housequest',
          packArenaEnabled: body.pack_arena_enabled !== false,
          casinoEnabled: body.casino_enabled !== false,
        });
        return json(res, 201, { ok: true, household: created, households: listHouseholds({ includeStats: true }) });
      } catch (err) {
        return json(res, 400, { error: err.message });
      }
    }

    const srvHhMatch = pathname.match(/^\/api\/server-admin\/households\/([a-z0-9-]+)$/);
    if (srvHhMatch && method === 'PATCH') {
      if (!isServerAdmin) return json(res, 403, { error: 'Server Admin only' });
      const body = await readJsonBody(req);
      try {
        const updated = updateHouseholdMeta(srvHhMatch[1], { name: body.name, icon: body.icon });
        return json(res, 200, { ok: true, household: updated, households: listHouseholds({ includeStats: true }) });
      } catch (err) {
        return json(res, 400, { error: err.message });
      }
    }

    if (srvHhMatch && method === 'DELETE') {
      if (!isServerAdmin) return json(res, 403, { error: 'Server Admin only' });
      try {
        const result = deleteHousehold(srvHhMatch[1]);
        return json(res, 200, { ...result, households: listHouseholds({ includeStats: true }) });
      } catch (err) {
        return json(res, 400, { error: err.message });
      }
    }

    if (method === 'GET' && pathname === '/api/auth/me') {
      return json(res, 200, { user: enrichUser(authUser) });
    }

    if (method === 'POST' && pathname === '/api/auth/change-password') {
      const body = await readJsonBody(req);
      const currentPw = String(body.current_password || '');
      const newPw = String(body.new_password || '');
      if (newPw.length < 4) return json(res, 400, { error: 'New password must be at least 4 characters' });
      if (!verifyPassword(currentPw, authUser.password_hash)) {
        return json(res, 401, { error: 'Current password is incorrect' });
      }
      db.prepare(`
        UPDATE users
        SET password_hash = ?, must_change_password = 0, token_version = token_version + 1
        WHERE id = ?
      `).run(hashPassword(newPw), authUser.id);
      const updated = db.prepare('SELECT * FROM users WHERE id = ?').get(authUser.id);
      const freshToken = signToken(db, updated, currentSlug);
      return json(
        res,
        200,
        { ok: true, token: freshToken, user: enrichUser(updated) },
        { 'Set-Cookie': [buildSessionCookie(freshToken, undefined, req), buildHouseholdCookie(currentSlug, undefined, req)] }
      );
    }

    if (method === 'POST' && pathname === '/api/auth/logout-others') {
      db.prepare('UPDATE users SET token_version = token_version + 1 WHERE id = ?').run(authUser.id);
      const updated = db.prepare('SELECT * FROM users WHERE id = ?').get(authUser.id);
      const freshToken = signToken(db, updated, currentSlug);
      return json(
        res,
        200,
        { ok: true, token: freshToken },
        { 'Set-Cookie': [buildSessionCookie(freshToken, undefined, req), buildHouseholdCookie(currentSlug, undefined, req)] }
      );
    }

    // === BOOTSTRAP ===
    if (method === 'GET' && pathname === '/api/bootstrap') {
      return json(res, 200, getBootstrapData(authUser));
    }

    // === EXTRAS MODULE (Staples, Meals, Trades, Pulldex, Undo, Webhooks, Backups, Reset) ===
    const extrasHandled = await handleExtrasApi({
      req, res, method, pathname, urlObj, authUser, isAdmin, db, json, readJsonBody, logActivity, formatGbp, evaluateMonthlyGoals,
    });
    if (extrasHandled !== false) return extrasHandled;

    // === EXTENDED FEATURES MODULE (Mascot, Quest Trail, Forge, Cheers, Approvals, Insights, Web Push) ===
    const featuresHandled = await handleFeaturesApi(req, res, urlObj, {
      db, authUser, isAdmin, isShared: authUser.role === 'household', json, readJsonBody, logActivity, performChoreCompletion,
    });
    if (featuresHandled !== false) return featuresHandled;

    // === CASINO MODULE (7 Games + Play 4 Fun) ===
    const casinoHandled = await handleCasinoApi(req, res, urlObj, {
      db, authUser, isAdmin, isShared: authUser.role === 'household', householdSlug: currentSlug, json, readJsonBody, logActivity,
    });
    if (casinoHandled !== false) return casinoHandled;

    // === HOUSEHOLD HUB MODULE (Bins, Pantry, Home Vault, Bills, Events, Pets, Birthdays, Trip Checklists) ===
    const hubHandled = await handleHouseholdHubApi(req, res, urlObj, {
      db, authUser, isAdmin, isShared: authUser.role === 'household', json, readJsonBody, logActivity,
    });
    if (hubHandled !== false) return hubHandled;

    // === FULL FILTERABLE HOUSEHOLD ACTIVITY LOG ===
    if (method === 'GET' && pathname === '/api/activity') {
      const filterUserId = Number(urlObj.searchParams.get('userId')) || 0;
      const category = String(urlObj.searchParams.get('category') || 'all');
      const limit = Math.max(10, Math.min(250, Number(urlObj.searchParams.get('limit')) || 100));

      const where = [];
      const params = [];
      if (filterUserId > 0) {
        where.push('a.user_id = ?');
        params.push(filterUserId);
      }
      const catTypes = {
        chores: ['chore', 'chore_split', 'todo'],
        packs: ['pack_open', 'pack_pull', 'free_pack', 'spin'],
        vault: ['card_sell', 'card_vault'],
        rewards: ['reward_redeem', 'reward_fulfilled', 'reward_refund'],
        badges: ['achievement', 'level_up', 'monthly_goal', 'monthly_goal_failed'],
      };
      if (catTypes[category]) {
        const ph = catTypes[category].map(() => '?').join(',');
        where.push(`a.type IN (${ph})`);
        params.push(...catTypes[category]);
      }

      const sqlWhere = where.length ? `WHERE ${where.join(' AND ')}` : '';
      const rows = db.prepare(`
        SELECT a.*, u.name AS user_name, u.avatar AS user_avatar, u.color AS user_color, u.equipped_badge AS user_badge,
               (SELECT COUNT(*) FROM activity_cheers ac WHERE ac.activity_id = a.id) AS cheer_count,
               EXISTS(SELECT 1 FROM activity_cheers ac WHERE ac.activity_id = a.id AND ac.user_id = ?) AS cheered_by_me
        FROM activity_log a
        LEFT JOIN users u ON u.id = a.user_id
        ${sqlWhere}
        ORDER BY a.id DESC
        LIMIT ?
      `).all(authUser.id, ...params, limit).map(row => {
        const meta = extractActivityMeta(row.meta_json);
        return {
          ...row,
          note: typeof meta.note === 'string' ? meta.note : '',
          can_undo: ['chore', 'chore_split', 'todo'].includes(row.type) && !meta.undone,
          is_undone: Boolean(meta.undone),
          cheer_count: Number(row.cheer_count || 0),
          cheered_by_me: Boolean(row.cheered_by_me),
          user_badge_icon: row.user_badge ? (getBadgeById(db, row.user_badge)?.icon || '') : '',
        };
      });

      return json(res, 200, { activity: rows });
    }

    // === MONTHLY CALENDAR SCHEDULE (CHORE DUE/EXPIRE, REWARDS, DAY-OFF PASSES) ===
    if (method === 'GET' && pathname === '/api/calendar') {
      const now = new Date();
      const nowMs = now.getTime();
      const todayStr = todayIsoDate();
      const rawMonth = String(urlObj.searchParams.get('month') || '').trim();
      const validMonth = /^\d{4}-\d{2}$/.test(rawMonth) ? rawMonth : todayStr.slice(0, 7);
      const [yearNum, monthNum] = validMonth.split('-').map(Number);
      const safeYear = Math.max(2020, Math.min(2099, yearNum || now.getUTCFullYear()));
      const safeMonth = Math.max(1, Math.min(12, monthNum || (now.getUTCMonth() + 1)));
      const monthKey = `${safeYear}-${String(safeMonth).padStart(2, '0')}`;

      const monthStartDate = new Date(Date.UTC(safeYear, safeMonth - 1, 1));
      const nextMonthStartDate = new Date(Date.UTC(safeYear, safeMonth, 1));
      const daysInMonth = Math.round((nextMonthStartDate.getTime() - monthStartDate.getTime()) / 86400000);
      // Monday = 0 .. Sunday = 6
      const firstWeekdayMon = (monthStartDate.getUTCDay() + 6) % 7;
      const monthLabel = monthStartDate.toLocaleString('en-GB', { month: 'long', year: 'numeric', timeZone: 'UTC' });

      const monthStartStr = `${monthKey}-01`;
      const monthEndStr = `${monthKey}-${String(daysInMonth).padStart(2, '0')}`;
      const monthEndMs = nextMonthStartDate.getTime() - 1;

      const eventsByDate = {};
      const ensureDay = (ds) => {
        if (!ds || !ds.startsWith(`${monthKey}-`)) return null;
        if (!eventsByDate[ds]) {
          eventsByDate[ds] = {
            expiring: [],
            due_soon: [],
            completed: [],
            todos: [],
            rewards: [],
            holidays: [],
            goals: [],
            bins: [],
            bills: [],
            family_events: [],
            occasions: [],
            maintenance: [],
            pet_meds: [],
          };
        }
        return eventsByDate[ds];
      };

      const allHolidays = getAllHolidays(db);
      const householdHolidays = allHolidays.filter(h => h.scope === 'household');
      const householdHolidayDates = new Set();
      let holidayDaysCount = 0;

      for (const h of allHolidays) {
        for (const ds of expandDateRange(h.start_date, h.end_date)) {
          if (h.scope === 'household') householdHolidayDates.add(ds);
          const d = ensureDay(ds);
          if (d) {
            if (h.scope === 'household') holidayDaysCount++;
            d.holidays.push({
              id: h.id,
              title: h.title,
              icon: h.icon || '✈️',
              scope: h.scope,
              user_id: h.user_id,
              user_name: h.user_name,
              user_avatar: h.user_avatar,
              start_date: h.start_date,
              end_date: h.end_date,
              created_by: h.created_by,
            });
          }
        }
      }

      // 1. Active chores -> Due Soon (25% HP) & Expire / Overdue (0% HP) + monthly projections (skipping household holidays!)
      const activeChores = db.prepare(`
        SELECT c.*, r.name AS room_name, r.icon AS room_icon, r.color AS room_color
        FROM chores c
        JOIN rooms r ON r.id = c.room_id
        WHERE c.is_active = 1
        ORDER BY r.sort_order ASC, c.id ASC
      `).all();

      let overdueCount = 0;
      let dueSoonCount = 0;
      const weekAheadStr = new Date(nowMs + 7 * 86400000).toISOString().slice(0, 10);

      for (const ch of activeChores) {
        const health = computeChoreHealth(ch, nowMs, householdHolidays);
        const intervalMs = Math.max(1, ch.interval_hours || 24) * 3600000;
        const baseItem = {
          chore_id: ch.id,
          title: ch.title,
          room_name: ch.room_name,
          room_icon: ch.room_icon,
          room_color: ch.room_color,
          interval_hours: ch.interval_hours,
          reward_pence: ch.reward_pence,
          hp: health.hp,
          status: health.status,
          paused: health.paused,
        };

        if (!ch.last_completed_at) {
          if (!health.paused) {
            overdueCount++;
            const d = ensureDay(todayStr);
            if (d) d.expiring.push({ ...baseItem, kind: 'overdue', is_projected: false, expires_at: now.toISOString() });
          }
          continue;
        }

        const lastMs = Date.parse(ch.last_completed_at);
        if (Number.isNaN(lastMs)) continue;

        const firstExpireMs = advanceSkippingHolidays(lastMs, intervalMs, householdHolidays);
        const firstWarnMs = advanceSkippingHolidays(lastMs, intervalMs * 0.75, householdHolidays);
        const firstExpireStr = new Date(firstExpireMs).toISOString().slice(0, 10);
        const firstWarnStr = new Date(firstWarnMs).toISOString().slice(0, 10);

        if (firstExpireMs <= nowMs) {
          if (!health.paused) overdueCount++;
          const dToday = ensureDay(todayStr);
          if (dToday && !health.paused) {
            dToday.expiring.push({ ...baseItem, kind: 'overdue', is_projected: false, expires_at: new Date(firstExpireMs).toISOString() });
          }
          if (firstExpireStr !== todayStr && firstExpireStr.startsWith(`${monthKey}-`) && !householdHolidayDates.has(firstExpireStr)) {
            const dExp = ensureDay(firstExpireStr);
            if (dExp) dExp.expiring.push({ ...baseItem, kind: 'expired', is_projected: false, expires_at: new Date(firstExpireMs).toISOString() });
          }
        } else {
          if (firstExpireStr <= weekAheadStr) dueSoonCount++;
          const dExp = ensureDay(firstExpireStr);
          if (dExp) {
            dExp.expiring.push({ ...baseItem, kind: 'expires', is_projected: false, expires_at: new Date(firstExpireMs).toISOString() });
          }
          if (firstWarnStr !== firstExpireStr && !householdHolidayDates.has(firstWarnStr)) {
            const dWarn = ensureDay(firstWarnStr);
            if (dWarn) {
              dWarn.due_soon.push({ ...baseItem, kind: 'due_soon', is_projected: false, due_at: new Date(firstWarnMs).toISOString() });
            }
          }
        }

        // Project recurring expiration cycles across the viewed month, pausing cleanly over household holidays!
        if (ch.interval_hours >= 24) {
          let cycleMs = advanceSkippingHolidays(Math.max(firstExpireMs, nowMs), intervalMs, householdHolidays);
          let guard = 0;
          while (cycleMs <= monthEndMs && guard < 120) {
            guard++;
            const ds = new Date(cycleMs).toISOString().slice(0, 10);
            if (ds > todayStr && ds !== firstExpireStr && !householdHolidayDates.has(ds)) {
              const dProj = ensureDay(ds);
              if (dProj && !dProj.expiring.some(e => e.chore_id === ch.id)) {
                dProj.expiring.push({ ...baseItem, kind: 'projected', is_projected: true, expires_at: new Date(cycleMs).toISOString() });
              }
            }
            cycleMs = advanceSkippingHolidays(cycleMs, intervalMs, householdHolidays);
          }
        }
      }

      // 2. Completed chores & quests logged during this month
      const completedLogs = db.prepare(`
        SELECT a.id, a.type, a.summary, a.delta_pence, a.meta_json, a.created_at,
               u.name AS user_name, u.avatar AS user_avatar
        FROM activity_log a
        LEFT JOIN users u ON u.id = a.user_id
        WHERE a.type IN ('chore', 'todo')
          AND substr(a.created_at, 1, 7) = ?
        ORDER BY a.created_at DESC
        LIMIT 300
      `).all(monthKey);

      for (const l of completedLogs) {
        const ds = String(l.created_at).slice(0, 10);
        const d = ensureDay(ds);
        if (d) {
          d.completed.push({
            id: l.id,
            type: l.type,
            summary: l.summary,
            note: extractActivityNote(l.meta_json),
            delta_pence: l.delta_pence,
            user_name: l.user_name,
            user_avatar: l.user_avatar,
            created_at: l.created_at,
          });
        }
      }

      // 3. Active To-Dos / Quests with due_date (or uncompleted daily/weekly quests on today)
      const todos = db.prepare(`
        SELECT t.*, a.name AS assigned_name, a.avatar AS assigned_avatar
        FROM todos t
        LEFT JOIN users a ON a.id = t.assigned_to
        WHERE t.completed_at IS NULL
      `).all();

      for (const t of todos) {
        const targetDate = t.due_date && /^\d{4}-\d{2}-\d{2}/.test(t.due_date)
          ? String(t.due_date).slice(0, 10)
          : todayStr;
        const d = ensureDay(targetDate);
        if (d) {
          d.todos.push({
            id: t.id,
            title: t.title,
            category: t.category,
            reward_pence: t.reward_pence,
            due_date: t.due_date,
            assigned_name: t.assigned_name,
            assigned_avatar: t.assigned_avatar,
          });
        }
      }

      // 4. Scheduled Rewards & Day Off / No-Chore Passes (all household members, non-refunded)
      const scheduledRewards = db.prepare(`
        SELECT r.*, u.name AS user_name, u.avatar AS user_avatar, u.color AS user_color
        FROM reward_redemptions r
        JOIN users u ON u.id = r.user_id
        WHERE r.status != 'refunded'
          AND r.scheduled_date IS NOT NULL
          AND substr(r.scheduled_date, 1, 7) = ?
        ORDER BY r.scheduled_date ASC, r.id ASC
      `).all(monthKey);

      let dayOffCount = 0;
      for (const rw of scheduledRewards) {
        const ds = String(rw.scheduled_date).slice(0, 10);
        const d = ensureDay(ds);
        if (rw.protects_streak) dayOffCount++;
        if (d) {
          d.rewards.push({
            id: rw.id,
            user_id: rw.user_id,
            user_name: rw.user_name,
            user_avatar: rw.user_avatar,
            reward_title: rw.reward_title,
            reward_icon: rw.reward_icon,
            status: rw.status,
            note: rw.note,
            scheduled_date: ds,
            protects_streak: Boolean(rw.protects_streak),
          });
        }
      }

      // 5. Monthly Co-Op Goals deadline on last day of month
      const mGoals = db.prepare(`SELECT id, icon, title, status, progress, target FROM monthly_goals WHERE month_key = ?`).all(monthKey);
      if (mGoals.length) {
        const dLast = ensureDay(monthEndStr);
        if (dLast) {
          for (const mg of mGoals) {
            dLast.goals.push(mg);
          }
        }
      }

      // 6. Household Hub calendar overlays (Bins, Bills, Family Events, Birthdays, Maintenance, Pet Meds)
      const hubByDate = getHubItemsForMonth(db, monthKey, getSetting('pet_care_enabled', '1') !== '0');
      for (const [ds, hItems] of Object.entries(hubByDate)) {
        const dSlot = ensureDay(ds);
        if (!dSlot) continue;
        dSlot.bins.push(...(hItems.bins || []));
        dSlot.bills.push(...(hItems.bills || []));
        dSlot.family_events.push(...(hItems.family_events || []));
        dSlot.occasions.push(...(hItems.occasions || []));
        dSlot.maintenance.push(...(hItems.maintenance || []));
        dSlot.pet_meds.push(...(hItems.pet_meds || []));
      }

      return json(res, 200, {
        month_key: monthKey,
        month_label: monthLabel,
        today: todayStr,
        days_in_month: daysInMonth,
        first_weekday: firstWeekdayMon,
        summary: {
          overdue_count: overdueCount,
          due_this_week: dueSoonCount,
          scheduled_rewards_count: scheduledRewards.length,
          day_off_count: dayOffCount,
          holiday_days_count: holidayDaysCount,
          completed_count: completedLogs.length,
        },
        holidays: allHolidays,
        events_by_date: eventsByDate,
      });
    }

    // === HOLIDAYS / AWAY MODE (PAUSE EVERYTHING TILL RETURN) ===
    if (method === 'GET' && pathname === '/api/holidays') {
      return json(res, 200, { holidays: getAllHolidays(db) });
    }

    if (method === 'POST' && pathname === '/api/holidays') {
      const body = await readJsonBody(req);
      const title = String(body.title || '').trim().slice(0, 80);
      if (!title) return json(res, 400, { error: 'Holiday name is required (e.g. Spain Trip)' });
      const dateRe = /^\d{4}-\d{2}-\d{2}$/;
      const startDate = String(body.start_date || '').trim();
      const endDate = String(body.end_date || '').trim();
      if (!dateRe.test(startDate) || !dateRe.test(endDate)) {
        return json(res, 400, { error: 'Please select both a departure date and a return date.' });
      }
      if (endDate < startDate) {
        return json(res, 400, { error: 'Return date must be on or after the departure date.' });
      }
      const scope = body.scope === 'user' ? 'user' : 'household';
      const targetUserId = scope === 'user'
        ? (isAdmin && body.user_id ? Number(body.user_id) : authUser.id)
        : null;
      const icon = String(body.icon || '✈️').slice(0, 8);

      const info = db.prepare(`
        INSERT INTO holidays (title, scope, user_id, start_date, end_date, icon, created_by)
        VALUES (?, ?, ?, ?, ?, ?, ?)
      `).run(title, scope, targetUserId, startDate, endDate, icon, authUser.id);

      const scopeLabel = scope === 'household' ? 'Whole Household paused' : `${authUser.name} away`;
      logActivity(
        authUser.id,
        'holiday',
        `${authUser.name} scheduled ${icon} "${title}" (${startDate} → ${endDate} • ${scopeLabel})`,
        0,
        { holiday_id: Number(info.lastInsertRowid), scope, start_date: startDate, end_date: endDate }
      );
      evaluateMonthlyGoals(db, logActivity);
      return json(res, 201, { id: Number(info.lastInsertRowid) });
    }

    const holidayEndEarlyMatch = pathname.match(/^\/api\/holidays\/(\d+)\/end-early$/);
    if (holidayEndEarlyMatch && method === 'POST') {
      const id = Number(holidayEndEarlyMatch[1]);
      const h = db.prepare('SELECT * FROM holidays WHERE id = ?').get(id);
      if (!h) return json(res, 404, { error: 'Holiday not found' });
      if (!isAdmin && h.created_by !== authUser.id && h.user_id !== authUser.id) {
        return json(res, 403, { error: 'Only the creator or Admin can end this holiday early' });
      }
      const yesterday = yesterdayIsoDate();
      if (yesterday < h.start_date) {
        db.prepare('DELETE FROM holidays WHERE id = ?').run(id);
      } else {
        db.prepare('UPDATE holidays SET end_date = ? WHERE id = ?').run(yesterday, id);
      }
      logActivity(authUser.id, 'holiday', `${authUser.name} ended holiday "${h.icon} ${h.title}" early — welcome back!`, 0, { holiday_id: id });
      evaluateMonthlyGoals(db, logActivity);
      return json(res, 200, { ok: true });
    }

    const holidayMatch = pathname.match(/^\/api\/holidays\/(\d+)$/);
    if (holidayMatch && method === 'DELETE') {
      const id = Number(holidayMatch[1]);
      const h = db.prepare('SELECT * FROM holidays WHERE id = ?').get(id);
      if (!h) return json(res, 404, { error: 'Holiday not found' });
      if (!isAdmin && h.created_by !== authUser.id && h.user_id !== authUser.id) {
        return json(res, 403, { error: 'Only the creator or Admin can delete this holiday' });
      }
      db.prepare('DELETE FROM holidays WHERE id = ?').run(id);
      evaluateMonthlyGoals(db, logActivity);
      return json(res, 200, { ok: true });
    }

    // === MONTHLY CO-OP GOALS: CLAIM REWARD & ADMIN REROLL ===
    const monthlyClaimMatch = pathname.match(/^\/api\/monthly-goals\/(\d+)\/claim$/);
    if (monthlyClaimMatch && method === 'POST') {
      const goalId = Number(monthlyClaimMatch[1]);
      evaluateMonthlyGoals(db, logActivity);
      const goal = db.prepare('SELECT * FROM monthly_goals WHERE id = ?').get(goalId);
      if (!goal) return json(res, 404, { error: 'Monthly goal not found' });
      if (goal.status === 'failed') {
        return json(res, 400, { error: `This monthly goal was broken (${goal.broken_reason || 'failed'}) and cannot be claimed.` });
      }
      if (goal.status !== 'completed') {
        return json(res, 400, { error: `Goal not completed yet (${goal.progress}/${goal.target}). Keep working together!` });
      }

      const existingClaim = db.prepare('SELECT 1 FROM monthly_goal_claims WHERE goal_id = ? AND user_id = ?').get(goalId, authUser.id);
      if (existingClaim) {
        return json(res, 400, { error: 'You already claimed your reward for this monthly goal!' });
      }

      db.prepare('INSERT INTO monthly_goal_claims (goal_id, user_id) VALUES (?, ?)').run(goalId, authUser.id);

      const packs = getPacksFromDb(db, false);
      const milestones = getMilestonesFromDb(db);
      const pack = getPackById(db, goal.reward_pack_id) || packs[0];
      const packCount = Math.max(0, Number(goal.reward_pack_count) || 0);
      const progress = applyXpAndCoins(authUser.id, goal.reward_coins_pence, goal.reward_xp, false);
      const perks = getLevelPerks(progress.new_level, packs, milestones);

      const pulls = [];
      if (pack && packCount > 0) {
        db.prepare('UPDATE users SET total_packs_opened = total_packs_opened + ? WHERE id = ?').run(packCount, authUser.id);
        const insertVault = db.prepare(`
          INSERT INTO vault_cards
            (user_id, catalog_id, card_name, set_name, rarity, image_url, grade, band, market_value_pence, pack_id, pack_cost_pence)
          VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 0)
        `);
        for (let i = 0; i < packCount; i++) {
          const rolled = rollPackCardFromDb(db, pack, 'normal', progress.new_level);
          const resInsert = insertVault.run(
            authUser.id, rolled.catalog_id, rolled.card_name, rolled.set_name, rolled.rarity,
            rolled.image_url, rolled.grade, rolled.band, rolled.market_value_pence, pack.id
          );
          const vaultId = Number(resInsert.lastInsertRowid);
          recordPulldexEntry(db, authUser.id, rolled.catalog_id, rolled.grade, rolled.market_value_pence);
          pulls.push({
            vault_id: vaultId,
            ...rolled,
            sell_value_pence: Math.max(5, Math.round(rolled.market_value_pence * perks.sell_back_rate)),
            sell_back_rate: perks.sell_back_rate,
            profit_pence: rolled.market_value_pence,
          });
        }
      }

      logActivity(
        authUser.id,
        'monthly_goal',
        `${authUser.name} claimed Co-Op Goal "${goal.icon} ${goal.title}" (+${formatGbp(goal.reward_coins_pence)}, +${goal.reward_xp} XP${packCount ? ` & ${packCount}× ${pack.name}` : ''})!`,
        goal.reward_coins_pence,
        { goal_id: goalId }
      );

      const unlocked = checkAchievementsForUser(db, authUser.id, logActivity);
      return json(res, 200, {
        goal,
        coins_earned: goal.reward_coins_pence,
        xp_earned: goal.reward_xp,
        pack,
        pulls,
        unlocked_achievements: unlocked,
        ...progress,
        user: enrichUser(db.prepare('SELECT * FROM users WHERE id = ?').get(authUser.id)),
      });
    }

    // ========================================================================
    // ADMIN CRUD: MONTHLY GOAL POOL TEMPLATES (No Reroll of Active Month!)
    // ========================================================================
    if (method === 'POST' && pathname === '/api/admin/monthly-templates') {
      if (!isAdmin) return json(res, 403, { error: 'Admin only' });
      const body = await readJsonBody(req);
      const title = String(body.title || '').trim().slice(0, 70);
      if (!title) return json(res, 400, { error: 'Title is required' });
      const ruleType = MONTHLY_RULE_TYPES.some(r => r.id === body.rule_type) ? body.rule_type : 'team_blitz';
      const ruleMeta = MONTHLY_RULE_TYPES.find(r => r.id === ruleType);
      const category = body.category === 'pact' || body.category === 'grind' ? body.category : (ruleMeta?.category || 'grind');
      const icon = String(body.icon || '🤝').slice(0, 8);
      const description = String(body.description || title).trim().slice(0, 220);
      const breakRule = String(body.break_rule || 'Fails if the month ends before reaching target.').trim().slice(0, 220);
      const target = Math.max(1, Math.min(5000, Math.round(Number(body.target) || 30)));
      const rewardCoins = Math.max(0, Math.min(50000, Math.round(Number(body.reward_coins_pence) || 150)));
      const rewardPackCount = Math.max(0, Math.min(10, Math.round(Number(body.reward_pack_count) || 2)));
      const rewardXp = Math.max(0, Math.min(5000, Math.round(Number(body.reward_xp) || 120)));
      const key = `custom_${title.toLowerCase().replace(/[^a-z0-9]+/g, '_').slice(0, 24)}_${Date.now().toString().slice(-4)}`;

      const info = db.prepare(`
        INSERT INTO monthly_goal_templates
          (template_key, category, rule_type, icon, title, description, break_rule, target, reward_coins_pence, reward_pack_id, reward_pack_count, reward_xp, is_active)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 'poke-penny', ?, ?, 1)
      `).run(key, category, ruleType, icon, title, description, breakRule, target, rewardCoins, rewardPackCount, rewardXp);
      return json(res, 201, { id: Number(info.lastInsertRowid) });
    }

    const monthlyTmplMatch = pathname.match(/^\/api\/admin\/monthly-templates\/(\d+)$/);
    if (monthlyTmplMatch && method === 'PATCH') {
      if (!isAdmin) return json(res, 403, { error: 'Admin only' });
      const id = Number(monthlyTmplMatch[1]);
      const ex = db.prepare('SELECT * FROM monthly_goal_templates WHERE id = ?').get(id);
      if (!ex) return json(res, 404, { error: 'Template not found' });
      const body = await readJsonBody(req);
      const title = body.title ? String(body.title).trim().slice(0, 70) : ex.title;
      const icon = body.icon ? String(body.icon).slice(0, 8) : ex.icon;
      const description = body.description !== undefined ? String(body.description).trim().slice(0, 220) : ex.description;
      const breakRule = body.break_rule !== undefined ? String(body.break_rule).trim().slice(0, 220) : ex.break_rule;
      const ruleType = MONTHLY_RULE_TYPES.some(r => r.id === body.rule_type) ? body.rule_type : ex.rule_type;
      const category = body.category === 'pact' || body.category === 'grind' ? body.category : ex.category;
      const target = body.target !== undefined ? Math.max(1, Math.min(5000, Math.round(Number(body.target)))) : ex.target;
      const rewardCoins = body.reward_coins_pence !== undefined ? Math.max(0, Math.round(Number(body.reward_coins_pence))) : ex.reward_coins_pence;
      const rewardPackCount = body.reward_pack_count !== undefined ? Math.max(0, Math.min(10, Math.round(Number(body.reward_pack_count)))) : ex.reward_pack_count;
      const rewardXp = body.reward_xp !== undefined ? Math.max(0, Math.round(Number(body.reward_xp))) : ex.reward_xp;
      const isActive = typeof body.is_active === 'boolean' ? (body.is_active ? 1 : 0) : ex.is_active;

      db.prepare(`
        UPDATE monthly_goal_templates
        SET title=?, icon=?, description=?, break_rule=?, rule_type=?, category=?, target=?,
            reward_coins_pence=?, reward_pack_count=?, reward_xp=?, is_active=?
        WHERE id=?
      `).run(title, icon, description, breakRule, ruleType, category, target, rewardCoins, rewardPackCount, rewardXp, isActive, id);
      return json(res, 200, { ok: true });
    }

    if (monthlyTmplMatch && method === 'DELETE') {
      if (!isAdmin) return json(res, 403, { error: 'Admin only' });
      const cnt = db.prepare('SELECT COUNT(*) AS cnt FROM monthly_goal_templates').get().cnt;
      if (cnt <= 1) return json(res, 400, { error: 'Must keep at least one monthly goal template in the pool' });
      db.prepare('DELETE FROM monthly_goal_templates WHERE id = ?').run(Number(monthlyTmplMatch[1]));
      return json(res, 200, { ok: true });
    }

    // ========================================================================
    // ADMIN CRUD: ACHIEVEMENTS & WEEKLY GOALS
    // ========================================================================
    if (method === 'POST' && pathname === '/api/admin/achievements') {
      if (!isAdmin) return json(res, 403, { error: 'Admin only' });
      const body = await readJsonBody(req);
      const name = String(body.name || '').trim().slice(0, 60);
      if (!name) return json(res, 400, { error: 'Badge/Goal name is required' });
      const metric = ACHIEVEMENT_METRICS.some(m => m.id === body.metric) ? body.metric : 'total_chores';
      const metricInfo = ACHIEVEMENT_METRICS.find(m => m.id === metric);
      const scope = body.scope === 'weekly' || body.scope === 'lifetime' ? body.scope : (metricInfo?.scope || 'lifetime');
      const icon = String(body.icon || '🏅').slice(0, 8);
      const description = String(body.description || name).trim().slice(0, 180);
      const target = Math.max(1, Math.min(10000000, Math.round(Number(body.target) || 10)));
      const rewardPence = Math.max(0, Math.min(50000, Math.round(Number(body.reward_pence) || 25)));
      const isCurrency = metricInfo?.is_currency ? 1 : 0;
      const id = `ach_${name.toLowerCase().replace(/[^a-z0-9]+/g, '_').slice(0, 24)}_${Date.now().toString().slice(-4)}`;
      const maxSort = db.prepare('SELECT COALESCE(MAX(sort_order), 0) AS m FROM achievement_configs').get().m;

      db.prepare(`
        INSERT INTO achievement_configs
          (id, scope, icon, name, description, target, reward_pence, metric, is_currency, is_active, sort_order)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 1, ?)
      `).run(id, scope, icon, name, description, target, rewardPence, metric, isCurrency, maxSort + 1);
      return json(res, 201, { id });
    }

    const achMatch = pathname.match(/^\/api\/admin\/achievements\/([a-zA-Z0-9_-]+)$/);
    if (achMatch && method === 'PATCH') {
      if (!isAdmin) return json(res, 403, { error: 'Admin only' });
      const id = achMatch[1];
      const ex = db.prepare('SELECT * FROM achievement_configs WHERE id = ?').get(id);
      if (!ex) return json(res, 404, { error: 'Achievement not found' });
      const body = await readJsonBody(req);
      const name = body.name ? String(body.name).trim().slice(0, 60) : ex.name;
      const icon = body.icon ? String(body.icon).slice(0, 8) : ex.icon;
      const description = body.description !== undefined ? String(body.description).trim().slice(0, 180) : ex.description;
      const metric = ACHIEVEMENT_METRICS.some(m => m.id === body.metric) ? body.metric : ex.metric;
      const metricInfo = ACHIEVEMENT_METRICS.find(m => m.id === metric);
      const scope = body.scope === 'weekly' || body.scope === 'lifetime' ? body.scope : ex.scope;
      const target = body.target !== undefined ? Math.max(1, Math.round(Number(body.target))) : ex.target;
      const rewardPence = body.reward_pence !== undefined ? Math.max(0, Math.round(Number(body.reward_pence))) : ex.reward_pence;
      const isCurrency = metricInfo?.is_currency ? 1 : 0;
      const isActive = typeof body.is_active === 'boolean' ? (body.is_active ? 1 : 0) : ex.is_active;

      db.prepare(`
        UPDATE achievement_configs
        SET name=?, icon=?, description=?, scope=?, metric=?, target=?, reward_pence=?, is_currency=?, is_active=?
        WHERE id=?
      `).run(name, icon, description, scope, metric, target, rewardPence, isCurrency, isActive, id);
      return json(res, 200, { ok: true });
    }

    if (achMatch && method === 'DELETE') {
      if (!isAdmin) return json(res, 403, { error: 'Admin only' });
      const id = achMatch[1];
      db.prepare(`UPDATE users SET equipped_badge = '' WHERE equipped_badge = ?`).run(id);
      db.prepare('DELETE FROM achievement_configs WHERE id = ?').run(id);
      return json(res, 200, { ok: true });
    }

    // ========================================================================
    // ADMIN CRUD: LEVEL PROGRESSION MILESTONES
    // ========================================================================
    if (method === 'POST' && pathname === '/api/admin/milestones') {
      if (!isAdmin) return json(res, 403, { error: 'Admin only' });
      const body = await readJsonBody(req);
      const level = Math.max(1, Math.min(100, Math.round(Number(body.level) || 1)));
      const title = String(body.title || '').trim().slice(0, 60);
      if (!title) return json(res, 400, { error: 'Milestone title is required' });
      const perk = String(body.perk || '').trim().slice(0, 200);
      const freePackCount = body.free_pack_count === '' || body.free_pack_count == null ? null : Math.max(0, Math.min(10, Math.round(Number(body.free_pack_count))));
      const spinTier = body.spin_tier === '' || body.spin_tier == null ? null : Math.max(0, Math.min(4, Math.round(Number(body.spin_tier))));

      const dup = db.prepare('SELECT id FROM level_milestones WHERE level = ?').get(level);
      if (dup) return json(res, 409, { error: `A milestone for Level ${level} already exists — edit it instead.` });

      const info = db.prepare(`
        INSERT INTO level_milestones (level, title, perk, free_pack_count, spin_tier)
        VALUES (?, ?, ?, ?, ?)
      `).run(level, title, perk, freePackCount, spinTier);
      return json(res, 201, { id: Number(info.lastInsertRowid) });
    }

    const msMatch = pathname.match(/^\/api\/admin\/milestones\/(\d+)$/);
    if (msMatch && method === 'PATCH') {
      if (!isAdmin) return json(res, 403, { error: 'Admin only' });
      const id = Number(msMatch[1]);
      const ex = db.prepare('SELECT * FROM level_milestones WHERE id = ?').get(id);
      if (!ex) return json(res, 404, { error: 'Milestone not found' });
      const body = await readJsonBody(req);
      const level = body.level !== undefined ? Math.max(1, Math.min(100, Math.round(Number(body.level)))) : ex.level;
      const title = body.title ? String(body.title).trim().slice(0, 60) : ex.title;
      const perk = body.perk !== undefined ? String(body.perk).trim().slice(0, 200) : ex.perk;
      const freePackCount = body.free_pack_count === undefined ? ex.free_pack_count : (body.free_pack_count === '' || body.free_pack_count == null ? null : Math.max(0, Math.min(10, Math.round(Number(body.free_pack_count)))));
      const spinTier = body.spin_tier === undefined ? ex.spin_tier : (body.spin_tier === '' || body.spin_tier == null ? null : Math.max(0, Math.min(4, Math.round(Number(body.spin_tier)))));

      const dup = db.prepare('SELECT id FROM level_milestones WHERE level = ? AND id != ?').get(level, id);
      if (dup) return json(res, 409, { error: `Level ${level} already has a milestone.` });

      db.prepare('UPDATE level_milestones SET level=?, title=?, perk=?, free_pack_count=?, spin_tier=? WHERE id=?')
        .run(level, title, perk, freePackCount, spinTier, id);
      return json(res, 200, { ok: true });
    }

    if (msMatch && method === 'DELETE') {
      if (!isAdmin) return json(res, 403, { error: 'Admin only' });
      db.prepare('DELETE FROM level_milestones WHERE id = ?').run(Number(msMatch[1]));
      return json(res, 200, { ok: true });
    }

    // === SAVE USER THEME PREFERENCE ===
    if (method === 'POST' && pathname === '/api/users/theme') {
      const body = await readJsonBody(req);
      const allowed = [
        'vault-dark', 'daylight', 'nordic-mint', 'midnight-dracula',
        'charizard-flame', 'pikachu-volt', 'umbreon-moon', 'gengar-phantom',
      ];
      const theme = allowed.includes(body.theme) ? body.theme : 'vault-dark';
      db.prepare('UPDATE users SET theme = ? WHERE id = ?').run(theme, authUser.id);
      return json(res, 200, { ok: true, theme });
    }

    // === SAVE USER SEASONAL OVERLAY PREFERENCE ===
    if (method === 'POST' && pathname === '/api/users/seasonal') {
      const body = await readJsonBody(req);
      const allowed = ['inherit', 'none', 'auto', 'christmas', 'halloween', 'spring', 'summer', 'autumn', 'newyear'];
      const seasonal = allowed.includes(body.seasonal_effect) ? body.seasonal_effect : 'inherit';
      db.prepare('UPDATE users SET seasonal_effect = ? WHERE id = ?').run(seasonal, authUser.id);
      return json(res, 200, { ok: true, seasonal_effect: seasonal });
    }

    // === SAVE USER BOOSTER PACK STYLE PREFERENCE ===
    if (method === 'POST' && pathname === '/api/users/pack-style') {
      const body = await readJsonBody(req);
      const allowed = [
        'classic', 'holo-prism', 'vintage-wotc', 'crown-luxury',
        'cyber-pokeball', 'jp-highclass', 'pop-arcade', 'tribal-flame',
      ];
      const packStyle = allowed.includes(body.pack_style) ? body.pack_style : 'classic';
      db.prepare('UPDATE users SET pack_style = ? WHERE id = ?').run(packStyle, authUser.id);
      return json(res, 200, { ok: true, pack_style: packStyle });
    }

    // === EQUIP / UNEQUIP BADGE ===
    if (method === 'POST' && pathname === '/api/users/equip-badge') {
      const body = await readJsonBody(req);
      const badgeId = String(body.badge_id || '').trim();
      if (!badgeId) {
        db.prepare(`UPDATE users SET equipped_badge = '' WHERE id = ?`).run(authUser.id);
        return json(res, 200, { ok: true, equipped_badge: '' });
      }
      const badge = getBadgeById(db, badgeId);
      if (!badge) return json(res, 404, { error: 'Badge not found' });
      const hasUnlocked = db.prepare(`SELECT 1 FROM user_achievements WHERE user_id = ? AND achievement_id = ? LIMIT 1`).get(authUser.id, badgeId);
      if (!hasUnlocked) return json(res, 400, { error: 'Unlock this badge before equipping it!' });

      db.prepare('UPDATE users SET equipped_badge = ? WHERE id = ?').run(badgeId, authUser.id);
      return json(res, 200, { ok: true, equipped_badge: badgeId, badge });
    }

    // === HOUSEHOLD SETTINGS (Admin) ===
    if (method === 'PATCH' && pathname === '/api/settings') {
      if (!isAdmin) return json(res, 403, { error: 'Admin only' });
      const body = await readJsonBody(req);
      if (body.household_name && String(body.household_name).trim()) {
        const nextName = String(body.household_name).trim().slice(0, 60);
        db.prepare(`INSERT OR REPLACE INTO settings (key, value) VALUES ('household_name', ?)`)
          .run(nextName);
        try { updateHouseholdMeta(currentSlug, { name: nextName }); } catch {}
      }
      if (typeof body.registration_enabled === 'boolean') {
        db.prepare(`INSERT OR REPLACE INTO settings (key, value) VALUES ('registration_enabled', ?)`)
          .run(body.registration_enabled ? '1' : '0');
      }
      if (typeof body.pack_arena_enabled === 'boolean') {
        db.prepare(`INSERT OR REPLACE INTO settings (key, value) VALUES ('pack_arena_enabled', ?)`)
          .run(body.pack_arena_enabled ? '1' : '0');
      }
      if (typeof body.casino_enabled === 'boolean') {
        db.prepare(`INSERT OR REPLACE INTO settings (key, value) VALUES ('casino_enabled', ?)`)
          .run(body.casino_enabled ? '1' : '0');
      }
      if (typeof body.pet_care_enabled === 'boolean') {
        db.prepare(`INSERT OR REPLACE INTO settings (key, value) VALUES ('pet_care_enabled', ?)`)
          .run(body.pet_care_enabled ? '1' : '0');
      }
      if (typeof body.household_seasonal_effect === 'string') {
        const allowed = ['none', 'auto', 'christmas', 'halloween', 'spring', 'summer', 'autumn', 'newyear'];
        const val = allowed.includes(body.household_seasonal_effect) ? body.household_seasonal_effect : 'none';
        db.prepare(`INSERT OR REPLACE INTO settings (key, value) VALUES ('household_seasonal_effect', ?)`).run(val);
      }
      return json(res, 200, {
        ok: true,
        pack_arena_enabled: getSetting('pack_arena_enabled', '1') !== '0',
        casino_enabled: getSetting('casino_enabled', '1') !== '0',
        pet_care_enabled: getSetting('pet_care_enabled', '1') !== '0',
        household_seasonal_effect: getSetting('household_seasonal_effect', 'none'),
      });
    }

    // === HOME ASSISTANT API KEY MANAGEMENT (Admin) ===
    if (method === 'POST' && pathname === '/api/admin/ha-key/generate') {
      if (!isAdmin) return json(res, 403, { error: 'Admin only' });
      const newKey = `hq_${crypto.randomBytes(32).toString('hex')}`;
      db.prepare(`INSERT OR REPLACE INTO settings (key, value) VALUES ('ha_api_key', ?)`).run(newKey);
      return json(res, 200, { ok: true, ha_api_key: newKey });
    }

    if (method === 'DELETE' && pathname === '/api/admin/ha-key') {
      if (!isAdmin) return json(res, 403, { error: 'Admin only' });
      db.prepare(`DELETE FROM settings WHERE key = 'ha_api_key'`).run();
      return json(res, 200, { ok: true });
    }

    // === USERS MANAGEMENT (Admin) ===
    if (method === 'POST' && pathname === '/api/users') {
      if (!isAdmin) return json(res, 403, { error: 'Admin only' });
      const body = await readJsonBody(req);
      const name = String(body.name || '').trim().slice(0, 32);
      const username = String(body.username || name).trim().toLowerCase().replace(/[^a-z0-9._-]/g, '');
      const password = String(body.password || 'housequest');
      if (!name || !username) return json(res, 400, { error: 'Name and username are required' });
      if (password.length < 4) return json(res, 400, { error: 'Password must be at least 4 characters' });

      const dup = db.prepare('SELECT id FROM users WHERE username = ? COLLATE NOCASE').get(username);
      if (dup) return json(res, 409, { error: 'Username already exists' });

      const avatar = String(body.avatar || '🧢').slice(0, 8);
      const color = String(body.color || '#6366f1').slice(0, 20);
      const role = ['admin', 'member', 'child', 'household'].includes(body.role) ? body.role : 'member';
      const startingCoins = role === 'household'
        ? 0
        : (Number.isFinite(Number(body.coins_pence)) ? Math.max(0, Math.round(Number(body.coins_pence))) : 240);

      const info = db.prepare(`
        INSERT INTO users (username, password_hash, must_change_password, name, avatar, color, role, coins_pence)
        VALUES (?, ?, 0, ?, ?, ?, ?, ?)
      `).run(username, hashPassword(password), name, avatar, color, role, startingCoins);

      const user = enrichUser(db.prepare('SELECT * FROM users WHERE id = ?').get(info.lastInsertRowid));
      logActivity(user.id, 'user_join', `${user.name} (@${user.username}) joined the household!`, startingCoins);
      return json(res, 201, { user });
    }

    const userMatch = pathname.match(/^\/api\/users\/(\d+)$/);
    if (userMatch && method === 'PATCH') {
      const id = Number(userMatch[1]);
      if (!isAdmin && id !== authUser.id) return json(res, 403, { error: 'Forbidden' });
      const existing = db.prepare('SELECT * FROM users WHERE id = ?').get(id);
      if (!existing) return json(res, 404, { error: 'User not found' });

      const body = await readJsonBody(req);
      const name = body.name !== undefined ? String(body.name).trim().slice(0, 32) : existing.name;
      if (!name) return json(res, 400, { error: 'Display name is required' });
      const avatar = body.avatar !== undefined ? (String(body.avatar).trim().slice(0, 8) || existing.avatar || '⚡') : existing.avatar;
      const color = body.color ? String(body.color).slice(0, 20) : existing.color;
      const allowedThemes = [
        'vault-dark', 'daylight', 'nordic-mint', 'midnight-dracula',
        'charizard-flame', 'pikachu-volt', 'umbreon-moon', 'gengar-phantom',
      ];
      const allowedPackStyles = [
        'classic', 'holo-prism', 'vintage-wotc', 'crown-luxury',
        'cyber-pokeball', 'jp-highclass', 'pop-arcade', 'tribal-flame',
      ];
      const allowedSeasonals = ['inherit', 'none', 'auto', 'christmas', 'halloween', 'spring', 'summer', 'autumn', 'newyear'];
      const theme = body.theme !== undefined && allowedThemes.includes(body.theme) ? body.theme : (existing.theme || 'vault-dark');
      const packStyle = body.pack_style !== undefined && allowedPackStyles.includes(body.pack_style) ? body.pack_style : (existing.pack_style || 'classic');
      const seasonalEffect = body.seasonal_effect !== undefined && allowedSeasonals.includes(body.seasonal_effect) ? body.seasonal_effect : (existing.seasonal_effect || 'inherit');
      let role = existing.role;
      let coinsPence = existing.coins_pence;
      let canLogin = existing.can_login;
      let kidMode = typeof body.kid_mode === 'boolean' ? (body.kid_mode ? 1 : 0) : Number(existing.kid_mode || 0);

      if (isAdmin) {
        if (['admin', 'member', 'child', 'household'].includes(body.role)) {
          // Prevent removing the last admin
          if (existing.role === 'admin' && body.role !== 'admin') {
            const adminCount = db.prepare(`SELECT COUNT(*) AS cnt FROM users WHERE role = 'admin'`).get().cnt;
            if (adminCount <= 1) return json(res, 400, { error: 'At least one admin account is required' });
          }
          role = body.role;
        }
        if (body.coins_pence !== undefined && Number.isFinite(Number(body.coins_pence))) {
          coinsPence = Math.max(0, Math.round(Number(body.coins_pence)));
        }
        if (typeof body.can_login === 'boolean') {
          canLogin = body.can_login ? 1 : 0;
        }
      }

      db.prepare('UPDATE users SET name = ?, avatar = ?, color = ?, theme = ?, pack_style = ?, seasonal_effect = ?, role = ?, coins_pence = ?, can_login = ?, kid_mode = ? WHERE id = ?')
        .run(name, avatar, color, theme, packStyle, seasonalEffect, role, coinsPence, canLogin, kidMode, id);

      if (isAdmin && body.new_password && String(body.new_password).length >= 4) {
        db.prepare('UPDATE users SET password_hash = ?, must_change_password = 0, token_version = token_version + 1 WHERE id = ?')
          .run(hashPassword(String(body.new_password)), id);
      }

      return json(res, 200, { user: enrichUser(db.prepare('SELECT * FROM users WHERE id = ?').get(id)) });
    }

    if (userMatch && method === 'DELETE') {
      if (!isAdmin) return json(res, 403, { error: 'Admin only' });
      const id = Number(userMatch[1]);
      if (id === authUser.id) return json(res, 400, { error: 'You cannot delete your own active account' });
      const count = db.prepare('SELECT COUNT(*) AS cnt FROM users').get().cnt;
      if (count <= 1) return json(res, 400, { error: 'Cannot delete the last household profile' });
      db.prepare('DELETE FROM users WHERE id = ?').run(id);
      return json(res, 200, { ok: true });
    }

    // === SHOPPING LISTS (Shared Household + Personal Private per User) ===
    if (method === 'GET' && pathname === '/api/shopping') {
      const mapRow = r => ({
        ...r,
        is_checked: Boolean(r.is_checked),
      });
      const shared = db.prepare(`
        SELECT s.*,
               u_add.name AS added_by_name, u_add.avatar AS added_by_avatar,
               u_chk.name AS checked_by_name, u_chk.avatar AS checked_by_avatar
        FROM shopping_items s
        LEFT JOIN users u_add ON u_add.id = s.added_by
        LEFT JOIN users u_chk ON u_chk.id = s.checked_by
        WHERE s.list_scope = 'shared'
        ORDER BY s.is_checked ASC, s.category ASC, s.id DESC
      `).all().map(mapRow);

      const priv = authUser.role === 'household'
        ? []
        : db.prepare(`
            SELECT s.*,
                   u_add.name AS added_by_name, u_add.avatar AS added_by_avatar,
                   u_chk.name AS checked_by_name, u_chk.avatar AS checked_by_avatar
            FROM shopping_items s
            LEFT JOIN users u_add ON u_add.id = s.added_by
            LEFT JOIN users u_chk ON u_chk.id = s.checked_by
            WHERE s.list_scope = 'private' AND s.owner_user_id = ?
            ORDER BY s.is_checked ASC, s.category ASC, s.id DESC
          `).all(authUser.id).map(mapRow);

      return json(res, 200, { shared, private: priv });
    }

    if (method === 'POST' && pathname === '/api/shopping') {
      const body = await readJsonBody(req);
      const listScope = body.list_scope === 'private' ? 'private' : 'shared';
      if (listScope === 'private' && authUser.role === 'household') {
        return json(res, 403, { error: 'Sign into your personal account to add items to your Private Shopping List.' });
      }
      const name = String(body.name || '').trim().slice(0, 120);
      if (!name) return json(res, 400, { error: 'Item name is required' });
      const quantity = String(body.quantity || '').trim().slice(0, 40);
      const category = String(body.category || 'Groceries').trim().slice(0, 40) || 'Groceries';
      const notes = String(body.notes || '').trim().slice(0, 200);
      const ownerUserId = listScope === 'private' ? authUser.id : null;

      const info = db.prepare(`
        INSERT INTO shopping_items (list_scope, owner_user_id, name, quantity, category, notes, added_by)
        VALUES (?, ?, ?, ?, ?, ?, ?)
      `).run(listScope, ownerUserId, name, quantity, category, notes, authUser.id);

      return json(res, 201, { id: Number(info.lastInsertRowid), list_scope: listScope });
    }

    if (method === 'POST' && pathname === '/api/shopping/clear-checked') {
      const body = await readJsonBody(req);
      const listScope = body.list_scope === 'private' ? 'private' : 'shared';
      if (listScope === 'private') {
        if (authUser.role === 'household') return json(res, 403, { error: 'Private lists require a personal account' });
        const info = db.prepare(`DELETE FROM shopping_items WHERE list_scope = 'private' AND owner_user_id = ? AND is_checked = 1`).run(authUser.id);
        return json(res, 200, { ok: true, deleted: info.changes });
      }
      const info = db.prepare(`DELETE FROM shopping_items WHERE list_scope = 'shared' AND is_checked = 1`).run();
      return json(res, 200, { ok: true, deleted: info.changes });
    }

    const shoppingMatch = pathname.match(/^\/api\/shopping\/(\d+)$/);
    if (shoppingMatch && method === 'PATCH') {
      const itemId = Number(shoppingMatch[1]);
      const existing = db.prepare('SELECT * FROM shopping_items WHERE id = ?').get(itemId);
      if (!existing) return json(res, 404, { error: 'Shopping item not found' });
      if (existing.list_scope === 'private' && existing.owner_user_id !== authUser.id) {
        return json(res, 403, { error: 'This item belongs to another user\'s private list' });
      }

      const body = await readJsonBody(req);
      const name = body.name !== undefined ? String(body.name).trim().slice(0, 120) : existing.name;
      if (!name) return json(res, 400, { error: 'Item name is required' });
      const quantity = body.quantity !== undefined ? String(body.quantity).trim().slice(0, 40) : existing.quantity;
      const category = body.category !== undefined ? (String(body.category).trim().slice(0, 40) || 'Groceries') : existing.category;
      const notes = body.notes !== undefined ? String(body.notes).trim().slice(0, 200) : existing.notes;
      let isChecked = existing.is_checked;
      let checkedBy = existing.checked_by;
      let checkedAt = existing.checked_at;
      if (typeof body.is_checked === 'boolean') {
        isChecked = body.is_checked ? 1 : 0;
        checkedBy = body.is_checked ? authUser.id : null;
        checkedAt = body.is_checked ? new Date().toISOString() : null;
      }

      db.prepare(`
        UPDATE shopping_items
        SET name = ?, quantity = ?, category = ?, notes = ?, is_checked = ?, checked_by = ?, checked_at = ?
        WHERE id = ?
      `).run(name, quantity, category, notes, isChecked, checkedBy, checkedAt, itemId);

      return json(res, 200, { ok: true, id: itemId, is_checked: Boolean(isChecked) });
    }

    if (shoppingMatch && method === 'DELETE') {
      const itemId = Number(shoppingMatch[1]);
      const existing = db.prepare('SELECT * FROM shopping_items WHERE id = ?').get(itemId);
      if (!existing) return json(res, 404, { error: 'Shopping item not found' });
      if (existing.list_scope === 'private' && existing.owner_user_id !== authUser.id) {
        return json(res, 403, { error: 'This item belongs to another user\'s private list' });
      }
      db.prepare('DELETE FROM shopping_items WHERE id = ?').run(itemId);
      return json(res, 200, { ok: true });
    }

    // === ROOMS ===
    if (method === 'POST' && pathname === '/api/rooms') {
      if (!isAdmin) return json(res, 403, { error: 'Admin only' });
      const body = await readJsonBody(req);
      const name = String(body.name || '').trim().slice(0, 40);
      if (!name) return json(res, 400, { error: 'Room name is required' });
      const icon = String(body.icon || '🏠').slice(0, 8);
      const color = String(body.color || '#38bdf8').slice(0, 20);
      const zone = String(body.zone || '').trim().slice(0, 32);
      const maxSort = db.prepare('SELECT COALESCE(MAX(sort_order), 0) AS m FROM rooms').get().m;
      const info = db.prepare('INSERT INTO rooms (name, icon, color, zone, sort_order) VALUES (?, ?, ?, ?, ?)')
        .run(name, icon, color, zone, maxSort + 1);
      return json(res, 201, { id: Number(info.lastInsertRowid) });
    }

    const roomMatch = pathname.match(/^\/api\/rooms\/(\d+)$/);
    if (roomMatch && method === 'PATCH') {
      if (!isAdmin) return json(res, 403, { error: 'Admin only' });
      const roomId = Number(roomMatch[1]);
      const existing = db.prepare('SELECT * FROM rooms WHERE id = ?').get(roomId);
      if (!existing) return json(res, 404, { error: 'Room not found' });
      const body = await readJsonBody(req);
      const name = String(body.name !== undefined ? body.name : existing.name).trim().slice(0, 40);
      if (!name) return json(res, 400, { error: 'Room name is required' });
      const icon = String(body.icon !== undefined ? body.icon : existing.icon || '🏠').trim().slice(0, 8) || '🏠';
      const color = String(body.color !== undefined ? body.color : existing.color || '#38bdf8').slice(0, 20);
      const zone = String(body.zone !== undefined ? body.zone : existing.zone || '').trim().slice(0, 32);
      db.prepare('UPDATE rooms SET name = ?, icon = ?, color = ?, zone = ? WHERE id = ?')
        .run(name, icon, color, zone, roomId);
      return json(res, 200, { ok: true, id: roomId, name, icon, color, zone });
    }

    if (roomMatch && method === 'DELETE') {
      if (!isAdmin) return json(res, 403, { error: 'Admin only' });
      db.prepare('DELETE FROM rooms WHERE id = ?').run(Number(roomMatch[1]));
      return json(res, 200, { ok: true });
    }

    // === CHORES ===
    if (method === 'POST' && pathname === '/api/chores') {
      if (!isAdmin) return json(res, 403, { error: 'Admin only' });
      const body = await readJsonBody(req);
      const roomId = Number(body.room_id);
      const title = String(body.title || '').trim().slice(0, 80);
      if (!roomId || !title) return json(res, 400, { error: 'Room and title are required' });

      const description = String(body.description || '').trim().slice(0, 200);
      const rewardPence = Math.max(10, Math.min(50000, Math.round(Number(body.reward_pence) || 80)));
      const xpReward = Math.max(5, Math.min(2000, Math.round(Number(body.xp_reward) || Math.round(rewardPence * 0.4))));
      const intervalHours = Math.max(1, Math.min(8760, Math.round(Number(body.interval_hours) || 24)));
      const assignedTo = body.assigned_to ? Number(body.assigned_to) : null;
      const scheduleType = ['interval', 'weekdays', 'monthly_nth'].includes(body.schedule_type) ? body.schedule_type : 'interval';
      const scheduleDays = String(body.schedule_days || '').trim().slice(0, 40);
      const requireApproval = body.require_approval ? 1 : 0;

      const initialLastDone = new Date(Date.now() - intervalHours * 0.55 * 3600000).toISOString();
      const info = db.prepare(`
        INSERT INTO chores (room_id, title, description, reward_pence, xp_reward, interval_hours, last_completed_at, assigned_to, schedule_type, schedule_days, require_approval)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
      `).run(roomId, title, description, rewardPence, xpReward, intervalHours, initialLastDone, assignedTo, scheduleType, scheduleDays, requireApproval);

      return json(res, 201, { id: Number(info.lastInsertRowid) });
    }

    const choreMatch = pathname.match(/^\/api\/chores\/(\d+)$/);
    if (choreMatch && method === 'PATCH') {
      if (!isAdmin) return json(res, 403, { error: 'Admin only — only admins can edit chores' });
      const choreId = Number(choreMatch[1]);
      const existing = db.prepare('SELECT * FROM chores WHERE id = ?').get(choreId);
      if (!existing) return json(res, 404, { error: 'Chore not found' });

      const body = await readJsonBody(req);
      const roomId = body.room_id !== undefined ? Number(body.room_id) : existing.room_id;
      const roomExists = db.prepare('SELECT id FROM rooms WHERE id = ?').get(roomId);
      if (!roomExists) return json(res, 400, { error: 'Selected room does not exist' });

      const title = body.title !== undefined ? String(body.title).trim().slice(0, 100) : existing.title;
      if (!title) return json(res, 400, { error: 'Chore title is required' });
      const description = body.description !== undefined ? String(body.description).trim().slice(0, 240) : existing.description;
      const rewardPence = body.reward_pence !== undefined
        ? Math.max(10, Math.min(50000, Math.round(Number(body.reward_pence) || 80)))
        : existing.reward_pence;
      const xpReward = body.xp_reward !== undefined
        ? Math.max(5, Math.min(2000, Math.round(Number(body.xp_reward) || 30)))
        : existing.xp_reward;
      const intervalHours = body.interval_hours !== undefined
        ? Math.max(1, Math.min(8760, Math.round(Number(body.interval_hours) || 24)))
        : existing.interval_hours;
      const assignedTo = body.assigned_to !== undefined
        ? (body.assigned_to ? Number(body.assigned_to) : null)
        : existing.assigned_to;
      const scheduleType = body.schedule_type !== undefined && ['interval', 'weekdays', 'monthly_nth'].includes(body.schedule_type)
        ? body.schedule_type
        : (existing.schedule_type || 'interval');
      const scheduleDays = body.schedule_days !== undefined
        ? String(body.schedule_days || '').trim().slice(0, 40)
        : (existing.schedule_days || '');
      const requireApproval = body.require_approval !== undefined
        ? (body.require_approval ? 1 : 0)
        : Number(existing.require_approval || 0);

      db.prepare(`
        UPDATE chores
        SET room_id = ?, title = ?, description = ?, reward_pence = ?, xp_reward = ?, interval_hours = ?, assigned_to = ?, schedule_type = ?, schedule_days = ?, require_approval = ?
        WHERE id = ?
      `).run(roomId, title, description, rewardPence, xpReward, intervalHours, assignedTo, scheduleType, scheduleDays, requireApproval, choreId);

      return json(res, 200, { ok: true, id: choreId });
    }

    if (choreMatch && method === 'DELETE') {
      db.prepare('DELETE FROM chores WHERE id = ?').run(Number(choreMatch[1]));
      return json(res, 200, { ok: true });
    }

    const choreCompleteMatch = pathname.match(/^\/api\/chores\/(\d+)\/complete$/);
    if (choreCompleteMatch && method === 'POST') {
      const choreId = Number(choreCompleteMatch[1]);
      const body = await readJsonBody(req);
      const isShared = authUser.role === 'household';
      let targetActor = authUser;
      if (authUser.role !== 'child' && body.completed_by_user_id) {
        const chosen = db.prepare(`SELECT * FROM users WHERE id = ? AND role != 'household'`).get(Number(body.completed_by_user_id));
        if (!chosen) return json(res, 404, { error: 'Selected household member not found' });
        targetActor = chosen;
      }
      const splitWithId = body.split_with_user_id ? Number(body.split_with_user_id) : null;
      const splitUserIds = Array.isArray(body.split_user_ids) ? body.split_user_ids : null;
      const splitRatios = Array.isArray(body.split_ratios) ? body.split_ratios : null;
      const splitHousehold = Boolean(body.split_household);
      const result = performChoreCompletion(targetActor, choreId, {
        splitWithId,
        splitUserIds,
        splitRatios,
        splitHousehold,
        note: body.note || '',
        proofImageData: body.proof_image_data || '',
        isAdminActor: isAdmin,
      });
      return json(res, result.status, result.body);
    }

    // === TODOS / QUESTS ===
    if (method === 'POST' && pathname === '/api/todos') {
      if (!isAdmin) return json(res, 403, { error: 'Admin only' });
      const body = await readJsonBody(req);
      const title = String(body.title || '').trim().slice(0, 100);
      if (!title) return json(res, 400, { error: 'Title is required' });
      const notes = String(body.notes || '').trim().slice(0, 250);
      const category = VALID_TODO_CATEGORIES.includes(body.category) ? body.category : 'one_off';
      const rewardPence = Math.max(10, Math.min(50000, Math.round(Number(body.reward_pence) || 100)));
      const xpReward = Math.max(5, Math.min(2000, Math.round(Number(body.xp_reward) || Math.round(rewardPence * 0.45))));
      const assignedTo = body.assigned_to ? Number(body.assigned_to) : null;
      const dueDate = body.due_date ? String(body.due_date).slice(0, 20) : null;

      const info = db.prepare(`
        INSERT INTO todos (title, notes, category, reward_pence, xp_reward, assigned_to, due_date)
        VALUES (?, ?, ?, ?, ?, ?, ?)
      `).run(title, notes, category, rewardPence, xpReward, assignedTo, dueDate);

      return json(res, 201, { id: Number(info.lastInsertRowid) });
    }

    const todoMatch = pathname.match(/^\/api\/todos\/(\d+)$/);
    if (todoMatch && method === 'PATCH') {
      if (!isAdmin) return json(res, 403, { error: 'Admin only' });
      const todoId = Number(todoMatch[1]);
      const existing = db.prepare('SELECT * FROM todos WHERE id = ?').get(todoId);
      if (!existing) return json(res, 404, { error: 'Quest not found' });

      const body = await readJsonBody(req);
      const title = String(body.title !== undefined ? body.title : existing.title).trim().slice(0, 100);
      if (!title) return json(res, 400, { error: 'Title is required' });
      const notes = String(body.notes !== undefined ? body.notes : existing.notes || '').trim().slice(0, 250);
      const category = VALID_TODO_CATEGORIES.includes(body.category) ? body.category : existing.category;
      const rewardPence = body.reward_pence !== undefined
        ? Math.max(10, Math.min(50000, Math.round(Number(body.reward_pence) || 100)))
        : existing.reward_pence;
      const xpReward = body.xp_reward !== undefined
        ? Math.max(5, Math.min(2000, Math.round(Number(body.xp_reward) || 45)))
        : existing.xp_reward;
      const assignedTo = body.assigned_to !== undefined
        ? (body.assigned_to ? Number(body.assigned_to) : null)
        : existing.assigned_to;
      const dueDate = body.due_date !== undefined
        ? (body.due_date ? String(body.due_date).slice(0, 20) : null)
        : existing.due_date;
      const completedAt = body.reset_completion ? null : existing.completed_at;
      const completedBy = body.reset_completion ? null : existing.completed_by;

      db.prepare(`
        UPDATE todos
        SET title = ?, notes = ?, category = ?, reward_pence = ?, xp_reward = ?, assigned_to = ?, due_date = ?, completed_at = ?, completed_by = ?
        WHERE id = ?
      `).run(title, notes, category, rewardPence, xpReward, assignedTo, dueDate, completedAt, completedBy, todoId);

      return json(res, 200, { ok: true, id: todoId });
    }

    if (todoMatch && method === 'DELETE') {
      if (!isAdmin) return json(res, 403, { error: 'Admin only' });
      db.prepare('DELETE FROM todos WHERE id = ?').run(Number(todoMatch[1]));
      return json(res, 200, { ok: true });
    }

    const todoCompleteMatch = pathname.match(/^\/api\/todos\/(\d+)\/complete$/);
    if (todoCompleteMatch && method === 'POST') {
      const todoId = Number(todoCompleteMatch[1]);
      const body = await readJsonBody(req);
      const isShared = authUser.role === 'household';
      let targetActor = authUser;
      if (authUser.role !== 'child' && body.completed_by_user_id) {
        const chosen = db.prepare(`SELECT * FROM users WHERE id = ? AND role != 'household'`).get(Number(body.completed_by_user_id));
        if (!chosen) return json(res, 404, { error: 'Selected household member not found' });
        targetActor = chosen;
      }
      const result = performTodoCompletion(targetActor, todoId, { note: body.note || '' });
      return json(res, result.status, result.body);
    }

    // ========================================================================
    // REAL-LIFE HOUSEHOLD REWARDS SHOP (TidyQuest Style)
    // ========================================================================
    const shopRedeemMatch = pathname.match(/^\/api\/rewards\/shop\/(\d+)\/redeem$/);
    if (shopRedeemMatch && method === 'POST') {
      if (authUser.role === 'household') return json(res, 403, { error: 'Sign into your personal account to redeem rewards!' });
      const rewardId = Number(shopRedeemMatch[1]);
      const body = await readJsonBody(req);
      const note = String(body.note || '').trim().slice(0, 160);
      const useLater = Boolean(body.use_later);
      const rawDate = String(body.scheduled_date || '').trim();
      const dateRe = /^\d{4}-\d{2}-\d{2}$/;

      if (!useLater && !dateRe.test(rawDate)) {
        return json(res, 400, { error: 'Please choose when you want to use this reward (or select Save for Later).' });
      }
      const scheduledDate = useLater ? null : rawDate;

      const reward = db.prepare('SELECT * FROM shop_rewards WHERE id = ? AND is_active = 1').get(rewardId);
      if (!reward) return json(res, 404, { error: 'Reward not found or inactive' });

      const freshUser = db.prepare('SELECT * FROM users WHERE id = ?').get(authUser.id);
      if (freshUser.coins_pence < reward.cost_pence) {
        return json(res, 400, {
          error: `Not enough coins! Need ${formatGbp(reward.cost_pence)}, you have ${formatGbp(freshUser.coins_pence)}.`,
        });
      }

      db.prepare('UPDATE users SET coins_pence = coins_pence - ? WHERE id = ?')
        .run(reward.cost_pence, authUser.id);

      const protectsStreak = reward.protects_streak ? 1 : 0;
      const info = db.prepare(`
        INSERT INTO reward_redemptions
          (reward_id, reward_title, reward_icon, user_id, cost_pence, status, scheduled_date, protects_streak, note)
        VALUES (?, ?, ?, ?, ?, 'pending', ?, ?, ?)
      `).run(reward.id, reward.title, reward.icon, authUser.id, reward.cost_pence, scheduledDate, protectsStreak, note);

      const whenLabel = scheduledDate ? ` for ${scheduledDate}` : ' (saved for later)';
      const shieldTag = protectsStreak && scheduledDate ? ' 🛡️ Streak & Co-Op Goal Shield active!' : '';
      logActivity(
        authUser.id,
        'reward_redeem',
        `${authUser.name} redeemed "${reward.icon} ${reward.title}"${whenLabel} (${formatGbp(reward.cost_pence)})${shieldTag}`,
        -reward.cost_pence,
        { redemption_id: Number(info.lastInsertRowid), reward_id: reward.id, scheduled_date: scheduledDate, protects_streak: Boolean(protectsStreak) }
      );

      const unlocked = checkAchievementsForUser(db, authUser.id, logActivity);
      evaluateMonthlyGoals(db, logActivity);

      dispatchWebhookEvent(db, 'reward_redeem', {
        title: `🎁 Reward Redeemed: ${reward.icon} ${reward.title}`,
        message: `${authUser.name} redeemed ${reward.title} (${formatGbp(reward.cost_pence)})${whenLabel}.${note ? ` Note: "${note}"` : ''}`,
        color: 0xec4899,
      });

      return json(res, 201, {
        redemption_id: Number(info.lastInsertRowid),
        scheduled_date: scheduledDate,
        protects_streak: Boolean(protectsStreak),
        unlocked_achievements: unlocked,
        user: enrichUser(db.prepare('SELECT * FROM users WHERE id = ?').get(authUser.id)),
      });
    }

    // Schedule or reschedule a pending reward / pass
    const scheduleRedeemMatch = pathname.match(/^\/api\/rewards\/redemptions\/(\d+)\/schedule$/);
    if (scheduleRedeemMatch && method === 'PATCH') {
      const id = Number(scheduleRedeemMatch[1]);
      const red = db.prepare('SELECT * FROM reward_redemptions WHERE id = ?').get(id);
      if (!red) return json(res, 404, { error: 'Reward pass not found' });
      if (red.user_id !== authUser.id && !isAdmin) return json(res, 403, { error: 'Not allowed to reschedule another player’s pass' });
      if (red.status !== 'pending') return json(res, 400, { error: 'Only pending rewards can be scheduled or rescheduled' });

      const body = await readJsonBody(req);
      const rawDate = String(body.scheduled_date || '').trim();
      const dateRe = /^\d{4}-\d{2}-\d{2}$/;
      const scheduledDate = rawDate ? (dateRe.test(rawDate) ? rawDate : null) : null;
      if (rawDate && !scheduledDate) {
        return json(res, 400, { error: 'Invalid date format (expected YYYY-MM-DD)' });
      }

      db.prepare('UPDATE reward_redemptions SET scheduled_date = ? WHERE id = ?').run(scheduledDate, id);
      if (scheduledDate) {
        logActivity(
          red.user_id,
          'reward_redeem',
          `${authUser.name} scheduled "${red.reward_icon} ${red.reward_title}" for ${scheduledDate}${red.protects_streak ? ' (🛡️ Streak & Goal Shield)' : ''}`,
          0,
          { redemption_id: id, scheduled_date: scheduledDate }
        );
      }
      evaluateMonthlyGoals(db, logActivity);
      return json(res, 200, { ok: true, scheduled_date: scheduledDate });
    }

    if (method === 'POST' && pathname === '/api/admin/rewards/shop') {
      if (!isAdmin) return json(res, 403, { error: 'Admin only' });
      const body = await readJsonBody(req);
      const title = String(body.title || '').trim().slice(0, 80);
      if (!title) return json(res, 400, { error: 'Title is required' });
      const description = String(body.description || '').trim().slice(0, 220);
      const icon = String(body.icon || '🎁').slice(0, 8);
      const costPence = Math.max(10, Math.min(1000000, Math.round(Number(body.cost_pence) || 500)));
      const protectsStreak = body.protects_streak ? 1 : 0;

      const info = db.prepare(`
        INSERT INTO shop_rewards (title, description, icon, cost_pence, protects_streak, is_active, created_by)
        VALUES (?, ?, ?, ?, ?, 1, ?)
      `).run(title, description, icon, costPence, protectsStreak, authUser.id);
      return json(res, 201, { id: Number(info.lastInsertRowid) });
    }

    const adminRewardMatch = pathname.match(/^\/api\/admin\/rewards\/shop\/(\d+)$/);
    if (adminRewardMatch && method === 'PATCH') {
      if (!isAdmin) return json(res, 403, { error: 'Admin only' });
      const id = Number(adminRewardMatch[1]);
      const existing = db.prepare('SELECT * FROM shop_rewards WHERE id = ?').get(id);
      if (!existing) return json(res, 404, { error: 'Reward not found' });
      const body = await readJsonBody(req);
      const title = body.title ? String(body.title).trim().slice(0, 80) : existing.title;
      const description = body.description !== undefined ? String(body.description).trim().slice(0, 220) : existing.description;
      const icon = body.icon ? String(body.icon).slice(0, 8) : existing.icon;
      const costPence = body.cost_pence !== undefined ? Math.max(10, Math.round(Number(body.cost_pence))) : existing.cost_pence;
      const isActive = typeof body.is_active === 'boolean' ? (body.is_active ? 1 : 0) : existing.is_active;
      const protectsStreak = typeof body.protects_streak === 'boolean' ? (body.protects_streak ? 1 : 0) : existing.protects_streak;

      db.prepare('UPDATE shop_rewards SET title = ?, description = ?, icon = ?, cost_pence = ?, protects_streak = ?, is_active = ? WHERE id = ?')
        .run(title, description, icon, costPence, protectsStreak, isActive, id);
      return json(res, 200, { ok: true });
    }

    if (adminRewardMatch && method === 'DELETE') {
      if (!isAdmin) return json(res, 403, { error: 'Admin only' });
      db.prepare('DELETE FROM shop_rewards WHERE id = ?').run(Number(adminRewardMatch[1]));
      return json(res, 200, { ok: true });
    }

    const redeemResolveMatch = pathname.match(/^\/api\/admin\/rewards\/redemptions\/(\d+)\/resolve$/);
    if (redeemResolveMatch && method === 'POST') {
      if (!isAdmin) return json(res, 403, { error: 'Admin only' });
      const id = Number(redeemResolveMatch[1]);
      const body = await readJsonBody(req);
      const action = body.action === 'refund' ? 'refunded' : 'fulfilled';

      const red = db.prepare('SELECT * FROM reward_redemptions WHERE id = ?').get(id);
      if (!red) return json(res, 404, { error: 'Redemption not found' });
      if (red.status !== 'pending') return json(res, 400, { error: 'Redemption already resolved' });

      db.prepare(`UPDATE reward_redemptions SET status = ?, resolved_at = datetime('now'), resolved_by = ? WHERE id = ?`)
        .run(action, authUser.id, id);

      if (action === 'refunded') {
        db.prepare('UPDATE users SET coins_pence = coins_pence + ? WHERE id = ?').run(red.cost_pence, red.user_id);
        logActivity(red.user_id, 'reward_refund', `Refunded "${red.reward_title}" (+${formatGbp(red.cost_pence)})`, red.cost_pence);
      } else {
        logActivity(red.user_id, 'reward_fulfilled', `Approved & fulfilled "${red.reward_icon} ${red.reward_title}"!`, 0);
      }
      return json(res, 200, { ok: true, status: action });
    }

    // ========================================================================
    // PACK ARENA, ODDS, DAILY SPIN & DAILY FREE PACK
    // ========================================================================
    if (method === 'GET' && pathname === '/api/packs/odds') {
      const packId = urlObj.searchParams.get('packId') || 'poke-penny';
      const volatility = urlObj.searchParams.get('volatility') || 'normal';
      const level = Math.max(1, Number(urlObj.searchParams.get('level')) || authUser.level);
      const pack = getPackById(db, packId) || getPacksFromDb(db, false)[0];
      if (!pack) return json(res, 404, { error: 'No packs configured' });
      return json(res, 200, getPackOddsPreview(db, pack, volatility, level));
    }

    // CrownCards-style Pack Detail Preview (Live Odds + Real Cards Inside This Pack!)
    const packPreviewMatch = pathname.match(/^\/api\/packs\/([a-zA-Z0-9_-]+)\/preview$/);
    if (packPreviewMatch && method === 'GET') {
      const packId = packPreviewMatch[1];
      const volatility = urlObj.searchParams.get('volatility') || 'normal';
      const pack = getPackById(db, packId);
      if (!pack) return json(res, 404, { error: 'Pack not found' });

      const odds = getPackOddsPreview(db, pack, volatility, authUser.level);

      // Build SQL filter matching this pack's pool_filter
      let filterSql = '1=1';
      const params = [];
      const pf = String(pack.pool_filter || 'ALL');
      if (pf === 'tier:basic') filterSql = 'base_value_pence <= 350';
      else if (pf === 'tier:standard') filterSql = 'base_value_pence <= 1800';
      else if (pf === 'tier:mid') filterSql = 'base_value_pence <= 8500';
      else if (pf === 'tier:premium') filterSql = 'base_value_pence BETWEEN 80 AND 45000';
      else if (pf === 'tier:grail') filterSql = 'base_value_pence >= 250';
      else if (pf.startsWith('set:')) { filterSql = 'set_id = ?'; params.push(pf.slice(4)); }
      else if (pf.startsWith('series:')) { filterSql = 'series_id = ?'; params.push(pf.slice(7)); }
      else if (pf === 'vintage') filterSql = `series_id IN ('base','gym','neo','lc','ecard','ex','pop')`;
      else if (pf === 'modern') filterSql = `series_id IN ('swsh','sv','me')`;

      // Gather pinned custom cards first (if any), then top chase cards + sample mid/floor cards from pool
      const sampleCards = [];
      const seenIds = new Set();

      const customIds = Array.isArray(pack.custom_card_ids) ? pack.custom_card_ids.filter(Boolean) : [];
      if (customIds.length > 0) {
        const ph = customIds.map(() => '?').join(',');
        const pinned = db.prepare(`SELECT * FROM cards_catalog WHERE id IN (${ph}) ORDER BY base_value_pence DESC LIMIT 8`).all(...customIds);
        for (const c of pinned) {
          seenIds.add(c.id);
          sampleCards.push({ ...c, preview_tier: 'grail', is_pinned: true });
        }
      }

      if (pf !== 'CUSTOM_ONLY') {
        const grailMax = odds.bands.find(b => b.id === 'grail')?.max_pence || pack.price_pence * 8;
        const chaseMin = odds.bands.find(b => b.id === 'chase')?.min_pence || pack.price_pence * 2;
        const hitMin = odds.bands.find(b => b.id === 'hit')?.min_pence || pack.price_pence * 1.3;
        const floorMax = odds.bands.find(b => b.id === 'sub')?.max_pence || pack.price_pence;

        // Top Chases / Grails inside this pack
        const idealTop = Math.round(grailMax / (pack.slab_chance_boost >= 0.4 ? 4.8 : 2.2));
        const topHits = db.prepare(`
          SELECT * FROM cards_catalog
          WHERE ${filterSql}
          ORDER BY ABS(base_value_pence - ?) ASC, is_curated DESC
          LIMIT 10
        `).all(...params, idealTop);

        for (const c of topHits) {
          if (seenIds.has(c.id) || sampleCards.length >= 6) continue;
          seenIds.add(c.id);
          const estVal = Math.min(grailMax, Math.max(chaseMin, Math.round(c.base_value_pence * (pack.slab_chance_boost >= 0.4 ? 4.8 : 2.2))));
          const grade = pack.slab_chance_boost >= 0.75 ? 'BGS 10' : pack.slab_chance_boost >= 0.25 ? 'PSA 10' : pack.slab_chance_boost >= 0.05 ? 'PSA 9' : 'RAW';
          sampleCards.push({ ...c, preview_tier: sampleCards.length < 2 ? 'grail' : 'chase', preview_grade: grade, preview_value_pence: estVal });
        }

        // Mid / Big Hit cards
        const midHits = db.prepare(`
          SELECT * FROM cards_catalog
          WHERE ${filterSql}
          ORDER BY ABS(base_value_pence - ?) ASC
          LIMIT 8
        `).all(...params, Math.round(hitMin));

        for (const c of midHits) {
          if (seenIds.has(c.id) || sampleCards.length >= 10) continue;
          seenIds.add(c.id);
          const grade = pack.slab_chance_boost >= 0.35 ? 'PSA 9' : 'RAW';
          sampleCards.push({ ...c, preview_tier: 'hit', preview_grade: grade, preview_value_pence: Math.max(hitMin, c.base_value_pence) });
        }

        // Basic / Floor examples
        const baseCards = db.prepare(`
          SELECT * FROM cards_catalog
          WHERE ${filterSql} AND base_value_pence <= ?
          ORDER BY RANDOM()
          LIMIT 6
        `).all(...params, Math.max(50, floorMax));

        for (const c of baseCards) {
          if (seenIds.has(c.id) || sampleCards.length >= 14) continue;
          seenIds.add(c.id);
          sampleCards.push({ ...c, preview_tier: 'floor', preview_grade: 'RAW', preview_value_pence: Math.min(floorMax, c.base_value_pence) });
        }
      }

      const poolCount = pf === 'CUSTOM_ONLY'
        ? customIds.length
        : db.prepare(`SELECT COUNT(*) AS cnt FROM cards_catalog WHERE ${filterSql}`).get(...params).cnt;

      return json(res, 200, {
        pack,
        odds,
        pool_count: poolCount,
        sample_cards: sampleCards,
      });
    }

    if (method === 'POST' && pathname === '/api/packs/open') {
      if (getSetting('pack_arena_enabled', '1') === '0') {
        return json(res, 403, { error: 'Pack Arena & Card Vault are disabled for this household' });
      }
      const body = await readJsonBody(req);
      const isDemo = Boolean(body.demo || body.for_fun);
      if (!isDemo && authUser.role === 'household') {
        return json(res, 403, { error: 'Sign into your personal account to open Pokémon packs!' });
      }
      const packId = String(body.pack_id || 'poke-penny');
      const volatility = String(body.volatility || 'normal');
      const count = body.count === 3 ? 3 : 1;

      const user = db.prepare('SELECT * FROM users WHERE id = ?').get(authUser.id);
      const pack = getPackById(db, packId);
      if (!pack || !pack.is_active) return json(res, 404, { error: 'Pack not available' });

      const totalCost = pack.price_pence * count;
      const packs = getPacksFromDb(db, false);
      const milestones = getMilestonesFromDb(db);
      const perks = getLevelPerks(user.level, packs, milestones);

      // Open 4 Fun (Free Preview): roll authentic cards using real pack odds, ZERO DB writes, ZERO coins spent/saved!
      if (isDemo) {
        const pulls = [];
        for (let i = 0; i < count; i++) {
          const rolled = rollPackCardFromDb(db, pack, volatility, user.level);
          const sellValuePence = Math.max(5, Math.round(rolled.market_value_pence * perks.sell_back_rate));
          pulls.push({
            vault_id: null,
            demo: true,
            ...rolled,
            sell_value_pence: sellValuePence,
            sell_back_rate: perks.sell_back_rate,
            profit_pence: rolled.market_value_pence - pack.price_pence,
          });
        }
        return json(res, 200, {
          pack,
          volatility,
          demo: true,
          total_cost_pence: 0,
          would_cost_pence: totalCost,
          pulls,
        });
      }

      if (user.coins_pence < totalCost) {
        return json(res, 400, {
          error: `Not enough coins! Need ${formatGbp(totalCost)}, you have ${formatGbp(user.coins_pence)}.`,
        });
      }

      const pulls = [];
      const insertVault = db.prepare(`
        INSERT INTO vault_cards
          (user_id, catalog_id, card_name, set_name, rarity, image_url, grade, band, market_value_pence, pack_id, pack_cost_pence)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
      `);

      db.prepare(`
        UPDATE users
        SET coins_pence = coins_pence - ?,
            total_packs_opened = total_packs_opened + ?,
            total_spent_pence = total_spent_pence + ?
        WHERE id = ?
      `).run(totalCost, count, totalCost, user.id);

      logActivity(
        user.id,
        'pack_open',
        `${user.name} bought ${count > 1 ? `${count}× ` : ''}${pack.name} (${volatility.toUpperCase()}) for ${formatGbp(totalCost)}`,
        -totalCost,
        { pack_id: pack.id, count, volatility }
      );

      for (let i = 0; i < count; i++) {
        const rolled = rollPackCardFromDb(db, pack, volatility, user.level);
        const resInsert = insertVault.run(
          user.id, rolled.catalog_id, rolled.card_name, rolled.set_name, rolled.rarity,
          rolled.image_url, rolled.grade, rolled.band, rolled.market_value_pence,
          pack.id, pack.price_pence
        );
        const vaultId = Number(resInsert.lastInsertRowid);
        recordPulldexEntry(db, user.id, rolled.catalog_id, rolled.grade, rolled.market_value_pence);
        if (rolled.band === 'chase' || rolled.band === 'grail') {
          dispatchWebhookEvent(db, 'big_pull', {
            title: rolled.band === 'grail' ? `👑 GRAIL PULLED by ${user.name}!` : `🔥 CHASE CARD PULLED by ${user.name}!`,
            message: `${user.name} pulled ${rolled.grade !== 'Raw' ? `[${rolled.grade}] ` : ''}${rolled.card_name} (${rolled.set_name}) worth ${formatGbp(rolled.market_value_pence)} from ${pack.name}!`,
            color: rolled.band === 'grail' ? 0xec4899 : 0xf59e0b,
          });
        }
        const sellValuePence = Math.max(5, Math.round(rolled.market_value_pence * perks.sell_back_rate));

        pulls.push({
          vault_id: vaultId,
          ...rolled,
          sell_value_pence: sellValuePence,
          sell_back_rate: perks.sell_back_rate,
          profit_pence: rolled.market_value_pence - pack.price_pence,
        });

        const tag =
          rolled.band === 'grail' ? '👑 GRAIL! ' :
          rolled.band === 'chase' ? '🔥 CHASE! ' :
          rolled.band === 'hit' ? '✨ BIG HIT! ' : '';
        logActivity(
          user.id,
          'pack_pull',
          `${user.name} pulled ${tag}${rolled.grade !== 'RAW' ? `[${rolled.grade}] ` : ''}${rolled.card_name} (${formatGbp(rolled.market_value_pence)}) from ${pack.name}`,
          rolled.market_value_pence,
          { vault_id: vaultId, band: rolled.band, pack_id: pack.id, grade: rolled.grade }
        );
      }

      const progress = applyXpAndCoins(user.id, 0, 2 * count, false);
      const unlocked = checkAchievementsForUser(db, user.id, logActivity);
      evaluateMonthlyGoals(db, logActivity);
      return json(res, 200, {
        pack,
        volatility,
        total_cost_pence: totalCost,
        pulls,
        unlocked_achievements: unlocked,
        ...progress,
        user: enrichUser(db.prepare('SELECT * FROM users WHERE id = ?').get(user.id)),
      });
    }

    if (method === 'POST' && pathname === '/api/rewards/daily-free-pack') {
      if (getSetting('pack_arena_enabled', '1') === '0') {
        return json(res, 403, { error: 'Pack Arena & Card Vault are disabled for this household' });
      }
      if (authUser.role === 'household') return json(res, 403, { error: 'Sign into your personal account to claim your daily free pack!' });
      const body = await readJsonBody(req);
      const volatility = String(body.volatility || 'normal');
      const user = db.prepare('SELECT * FROM users WHERE id = ?').get(authUser.id);
      const packs = getPacksFromDb(db, false);
      const milestones = getMilestonesFromDb(db);
      const perks = getLevelPerks(user.level, packs, milestones);
      const today = todayIsoDate();

      if (!perks.daily_free_pack_unlocked) {
        return json(res, 400, { error: 'Daily Free Pack unlocks at Level 3! Complete chores to level up.' });
      }
      if (user.last_free_pack_date === today) {
        return json(res, 400, { error: 'You already claimed your Daily Free Packs today!' });
      }

      const pack = getPackById(db, perks.free_pack_id) || packs[0];
      const count = Math.max(1, perks.free_pack_count || 1);

      db.prepare(`UPDATE users SET last_free_pack_date = ?, total_packs_opened = total_packs_opened + ? WHERE id = ?`)
        .run(today, count, user.id);

      const insertVault = db.prepare(`
        INSERT INTO vault_cards
          (user_id, catalog_id, card_name, set_name, rarity, image_url, grade, band, market_value_pence, pack_id, pack_cost_pence)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 0)
      `);

      const pulls = [];
      let totalVal = 0;
      for (let i = 0; i < count; i++) {
        const rolled = rollPackCardFromDb(db, pack, volatility, user.level);
        const resInsert = insertVault.run(
          user.id, rolled.catalog_id, rolled.card_name, rolled.set_name, rolled.rarity,
          rolled.image_url, rolled.grade, rolled.band, rolled.market_value_pence, pack.id
        );
        const vaultId = Number(resInsert.lastInsertRowid);
        recordPulldexEntry(db, user.id, rolled.catalog_id, rolled.grade, rolled.market_value_pence);
        if (rolled.band === 'chase' || rolled.band === 'grail') {
          dispatchWebhookEvent(db, 'big_pull', {
            title: rolled.band === 'grail' ? `👑 GRAIL PULLED by ${user.name}!` : `🔥 CHASE CARD PULLED by ${user.name}!`,
            message: `${user.name} pulled ${rolled.card_name} (${formatGbp(rolled.market_value_pence)}) from Free ${pack.name}!`,
            color: 0xf59e0b,
          });
        }
        const sellValuePence = Math.max(5, Math.round(rolled.market_value_pence * perks.sell_back_rate));
        totalVal += rolled.market_value_pence;
        pulls.push({
          vault_id: vaultId,
          ...rolled,
          sell_value_pence: sellValuePence,
          sell_back_rate: perks.sell_back_rate,
          profit_pence: rolled.market_value_pence,
        });
      }

      logActivity(
        user.id,
        'free_pack',
        `${user.name} ripped ${count}× Daily Free ${pack.name} (total ${formatGbp(totalVal)})`,
        totalVal
      );

      for (const p of pulls) {
        logActivity(
          user.id,
          'pack_pull',
          `${user.name} pulled ${p.grade !== 'RAW' ? `[${p.grade}] ` : ''}${p.card_name} (${formatGbp(p.market_value_pence)}) from Free ${pack.name}`,
          p.market_value_pence,
          { vault_id: p.vault_id, band: p.band, pack_id: pack.id }
        );
      }

      const unlocked = checkAchievementsForUser(db, user.id, logActivity);

      return json(res, 200, {
        pack,
        count,
        volatility,
        pulls,
        unlocked_achievements: unlocked,
        user: enrichUser(db.prepare('SELECT * FROM users WHERE id = ?').get(user.id)),
      });
    }

    if (method === 'POST' && pathname === '/api/rewards/daily-spin') {
      if (authUser.role === 'household') return json(res, 403, { error: 'Sign into your personal account to spin your Daily Prize Wheel!' });
      const user = db.prepare('SELECT * FROM users WHERE id = ?').get(authUser.id);
      const packs = getPacksFromDb(db, false);
      const milestones = getMilestonesFromDb(db);
      const perks = getLevelPerks(user.level, packs, milestones);
      const today = todayIsoDate();

      if (!perks.daily_spin_unlocked) {
        return json(res, 400, { error: 'Daily Spin unlocks at Level 2!' });
      }
      if (user.last_spin_date === today) {
        return json(res, 400, { error: 'You already used your Daily Spin today!' });
      }

      const packArenaOn = getSetting('pack_arena_enabled', '1') !== '0';
      const { index, segment, segments } = rollDailySpin(perks.spin_tier, packArenaOn);
      db.prepare('UPDATE users SET last_spin_date = ? WHERE id = ?').run(today, user.id);

      let bonusPack = null;
      let bonusPulls = [];
      let progress = { leveled_up: false, new_level: user.level };

      if (segment.type === 'coins') {
        progress = applyXpAndCoins(user.id, segment.value, 5, false);
        logActivity(user.id, 'spin', `${user.name} spun the ${perks.spin_label} and won ${segment.label}!`, segment.value);
      } else if (segment.type === 'xp') {
        progress = applyXpAndCoins(user.id, 0, segment.value, false);
        logActivity(user.id, 'spin', `${user.name} spun the ${perks.spin_label} and won ${segment.label}!`, 0);
      } else if (segment.type === 'pack') {
        const pack = getPackById(db, segment.pack_id) || packs[0];
        const packCount = Math.max(1, Number(segment.count) || 1);
        bonusPack = pack;

        db.prepare('UPDATE users SET total_packs_opened = total_packs_opened + ? WHERE id = ?').run(packCount, user.id);
        const insertVault = db.prepare(`
          INSERT INTO vault_cards
            (user_id, catalog_id, card_name, set_name, rarity, image_url, grade, band, market_value_pence, pack_id, pack_cost_pence)
          VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 0)
        `);

        let totalVal = 0;
        for (let i = 0; i < packCount; i++) {
          const rolled = rollPackCardFromDb(db, pack, 'normal', user.level);
          const resInsert = insertVault.run(
            user.id, rolled.catalog_id, rolled.card_name, rolled.set_name, rolled.rarity,
            rolled.image_url, rolled.grade, rolled.band, rolled.market_value_pence, pack.id
          );
          const vaultId = Number(resInsert.lastInsertRowid);
          recordPulldexEntry(db, user.id, rolled.catalog_id, rolled.grade, rolled.market_value_pence);
          const sellValuePence = Math.max(5, Math.round(rolled.market_value_pence * perks.sell_back_rate));
          totalVal += rolled.market_value_pence;
          bonusPulls.push({
            vault_id: vaultId,
            pack,
            ...rolled,
            sell_value_pence: sellValuePence,
            sell_back_rate: perks.sell_back_rate,
          });
        }
        progress = applyXpAndCoins(user.id, 0, 8, false);
        logActivity(
          user.id,
          'spin',
          `${user.name} won ${segment.label} on the wheel → pulled ${packCount} card${packCount > 1 ? 's' : ''} (${formatGbp(totalVal)})!`,
          totalVal
        );
      }

      const unlocked = checkAchievementsForUser(db, user.id, logActivity);

      return json(res, 200, {
        segment_index: index,
        segment,
        segments,
        bonus_pack: bonusPack,
        bonus_pulls: bonusPulls,
        unlocked_achievements: unlocked,
        ...progress,
        user: enrichUser(db.prepare('SELECT * FROM users WHERE id = ?').get(user.id)),
      });
    }

    // ========================================================================
    // VAULT / BINDER (supports scope=mine | household | user&userId=<id>)
    // ========================================================================
    if (method === 'GET' && pathname === '/api/vault') {
      const rawScope = urlObj.searchParams.get('scope') || 'mine';
      const scope = ['mine', 'household', 'user'].includes(rawScope) ? rawScope : 'mine';
      const targetUserId = scope === 'user' ? Number(urlObj.searchParams.get('userId')) || authUser.id : authUser.id;
      const sellRate = getLevelPerks(authUser.level).sell_back_rate;

      let rows;
      let ownerInfo = null;
      if (scope === 'household') {
        rows = db.prepare(`
          SELECT v.*, u.name AS owner_name, u.avatar AS owner_avatar, u.color AS owner_color
          FROM vault_cards v
          JOIN users u ON u.id = v.user_id
          WHERE v.is_sold = 0
          ORDER BY v.market_value_pence DESC, v.id DESC
          LIMIT 250
        `).all();
      } else if (scope === 'user') {
        const target = db.prepare('SELECT id, username, name, avatar, color, level FROM users WHERE id = ?').get(targetUserId);
        if (!target) return json(res, 404, { error: 'Player not found' });
        ownerInfo = target;
        rows = db.prepare(`
          SELECT v.*, u.name AS owner_name, u.avatar AS owner_avatar, u.color AS owner_color
          FROM vault_cards v
          JOIN users u ON u.id = v.user_id
          WHERE v.user_id = ? AND v.is_sold = 0
          ORDER BY v.market_value_pence DESC, v.id DESC
          LIMIT 250
        `).all(targetUserId);
      } else {
        rows = db.prepare(`
          SELECT v.*, u.name AS owner_name, u.avatar AS owner_avatar, u.color AS owner_color
          FROM vault_cards v
          JOIN users u ON u.id = v.user_id
          WHERE v.user_id = ? AND v.is_sold = 0
          ORDER BY v.id DESC
        `).all(authUser.id);
      }

      const cards = rows.map(c => ({
        ...c,
        sell_value_pence: Math.max(5, Math.round(c.market_value_pence * sellRate)),
      }));
      const totalValue = cards.reduce((s, c) => s + c.market_value_pence, 0);
      return json(res, 200, {
        scope,
        owner: ownerInfo,
        sell_back_rate: sellRate,
        total_value_pence: totalValue,
        count: cards.length,
        cards,
      });
    }

    const vaultSellMatch = pathname.match(/^\/api\/vault\/(\d+)\/sell$/);
    if (vaultSellMatch && method === 'POST') {
      const vaultId = Number(vaultSellMatch[1]);
      const card = db.prepare('SELECT * FROM vault_cards WHERE id = ?').get(vaultId);
      if (!card) return json(res, 404, { error: 'Card not found' });
      if (card.user_id !== authUser.id) return json(res, 403, { error: 'You can only sell your own cards' });
      if (card.is_sold) return json(res, 400, { error: 'Card already sold' });
      if (card.is_locked) return json(res, 400, { error: 'Unlock this card before selling it' });

      const perks = getLevelPerks(authUser.level);
      const sellPence = Math.max(5, Math.round(card.market_value_pence * perks.sell_back_rate));

      db.prepare(`UPDATE vault_cards SET is_sold = 1, sold_pence = ?, sold_at = datetime('now') WHERE id = ?`)
        .run(sellPence, vaultId);
      db.prepare(`UPDATE users SET coins_pence = coins_pence + ?, total_sold_pence = total_sold_pence + ? WHERE id = ?`)
        .run(sellPence, sellPence, authUser.id);

      logActivity(
        authUser.id,
        'card_sell',
        `${authUser.name} sold ${card.grade !== 'RAW' ? `[${card.grade}] ` : ''}${card.card_name} for ${formatGbp(sellPence)}`,
        sellPence,
        { vault_id: vaultId, market_value_pence: card.market_value_pence }
      );

      return json(res, 200, {
        vault_id: vaultId,
        sold_pence: sellPence,
        user: enrichUser(db.prepare('SELECT * FROM users WHERE id = ?').get(authUser.id)),
      });
    }

    // Explicitly log when a player chooses "Vault" on the pack reveal screen
    const vaultConfirmMatch = pathname.match(/^\/api\/vault\/(\d+)\/confirm-vault$/);
    if (vaultConfirmMatch && method === 'POST') {
      const vaultId = Number(vaultConfirmMatch[1]);
      const card = db.prepare('SELECT * FROM vault_cards WHERE id = ?').get(vaultId);
      if (!card) return json(res, 404, { error: 'Card not found' });
      if (card.user_id !== authUser.id) return json(res, 403, { error: 'Not your card' });

      logActivity(
        authUser.id,
        'card_vault',
        `${authUser.name} vaulted ${card.grade !== 'RAW' ? `[${card.grade}] ` : ''}${card.card_name} (${formatGbp(card.market_value_pence)})`,
        0,
        { vault_id: vaultId }
      );

      const unlocked = checkAchievementsForUser(db, authUser.id, logActivity);
      return json(res, 200, { ok: true, unlocked_achievements: unlocked });
    }

    const vaultLockMatch = pathname.match(/^\/api\/vault\/(\d+)\/lock$/);
    if (vaultLockMatch && method === 'POST') {
      const vaultId = Number(vaultLockMatch[1]);
      const card = db.prepare('SELECT * FROM vault_cards WHERE id = ?').get(vaultId);
      if (!card) return json(res, 404, { error: 'Card not found' });
      if (card.user_id !== authUser.id) return json(res, 403, { error: 'Not your card' });

      const nextLocked = card.is_locked ? 0 : 1;
      db.prepare('UPDATE vault_cards SET is_locked = ? WHERE id = ?').run(nextLocked, vaultId);
      return json(res, 200, { vault_id: vaultId, is_locked: Boolean(nextLocked) });
    }

    if (method === 'POST' && pathname === '/api/vault/bulk-sell') {
      const body = await readJsonBody(req);
      const mode = String(body.mode || 'under_pence');
      const maxPence = Math.max(0, Number(body.max_pence) || 200);
      const perks = getLevelPerks(authUser.level);

      const owned = db.prepare(`
        SELECT * FROM vault_cards
        WHERE user_id = ? AND is_sold = 0 AND is_locked = 0
        ORDER BY market_value_pence DESC, id ASC
      `).all(authUser.id);

      let toSell = [];
      if (mode === 'under_pence') {
        toSell = owned.filter(c => c.market_value_pence <= maxPence);
      } else if (mode === 'low_bands') {
        toSell = owned.filter(c => c.band === 'floor' || c.band === 'sub');
      } else if (mode === 'duplicates') {
        const seen = new Set();
        const locked = db.prepare('SELECT card_name, grade FROM vault_cards WHERE user_id = ? AND is_sold = 0 AND is_locked = 1').all(authUser.id);
        for (const l of locked) seen.add(`${l.card_name}::${l.grade}`);
        for (const c of owned) {
          const key = `${c.card_name}::${c.grade}`;
          if (seen.has(key)) toSell.push(c);
          else seen.add(key);
        }
      }

      if (!toSell.length) {
        return json(res, 200, { sold_count: 0, total_sold_pence: 0, user: enrichUser(authUser) });
      }

      let totalSoldPence = 0;
      const updateCard = db.prepare(`UPDATE vault_cards SET is_sold = 1, sold_pence = ?, sold_at = datetime('now') WHERE id = ?`);
      for (const c of toSell) {
        const sellPence = Math.max(5, Math.round(c.market_value_pence * perks.sell_back_rate));
        totalSoldPence += sellPence;
        updateCard.run(sellPence, c.id);
      }

      db.prepare(`UPDATE users SET coins_pence = coins_pence + ?, total_sold_pence = total_sold_pence + ? WHERE id = ?`)
        .run(totalSoldPence, totalSoldPence, authUser.id);

      logActivity(
        authUser.id,
        'card_sell',
        `${authUser.name} bulk-sold ${toSell.length} card${toSell.length === 1 ? '' : 's'} for ${formatGbp(totalSoldPence)}`,
        totalSoldPence
      );

      return json(res, 200, {
        sold_count: toSell.length,
        total_sold_pence: totalSoldPence,
        user: enrichUser(db.prepare('SELECT * FROM users WHERE id = ?').get(authUser.id)),
      });
    }

    // ========================================================================
    // ADMIN STUDIO: PACKS, PULL RATES, CUSTOM CARD POOLS & FULL CARD SYNC
    // ========================================================================
    if (method === 'GET' && pathname === '/api/admin/cards/search') {
      if (!isAdmin) return json(res, 403, { error: 'Admin only' });
      const q = String(urlObj.searchParams.get('q') || '').trim();
      const setId = String(urlObj.searchParams.get('setId') || '').trim();
      const seriesId = String(urlObj.searchParams.get('seriesId') || '').trim();

      const where = [];
      const params = [];
      if (q) {
        where.push('(name LIKE ? OR set_name LIKE ? OR tcgdex_id LIKE ?)');
        params.push(`%${q}%`, `%${q}%`, `%${q}%`);
      }
      if (setId) {
        where.push('set_id = ?');
        params.push(setId);
      }
      if (seriesId) {
        where.push('series_id = ?');
        params.push(seriesId);
      }
      const sqlWhere = where.length ? `WHERE ${where.join(' AND ')}` : '';
      const cards = db.prepare(`
        SELECT id, tcgdex_id, name, set_id, set_name, series_id, series_name, rarity, image_url, base_value_pence
        FROM cards_catalog
        ${sqlWhere}
        ORDER BY base_value_pence DESC, id ASC
        LIMIT 40
      `).all(...params);
      return json(res, 200, { cards });
    }

    if (method === 'POST' && pathname === '/api/admin/cards/sync-all') {
      if (!isAdmin) return json(res, 403, { error: 'Admin only' });
      const result = await syncAllPokemonCards();
      logActivity(
        authUser.id,
        'card_sync',
        `${authUser.name} synced full Pokémon catalog (${result.total_cards.toLocaleString()} cards across ${result.total_sets} sets!)`,
        0
      );
      return json(res, 200, result);
    }

    if (method === 'POST' && pathname === '/api/cards/sync') {
      if (!isAdmin) return json(res, 403, { error: 'Admin only' });
      const body = await readJsonBody(req);
      const setId = String(body.set_id || 'sv03.5');
      const result = await syncSetFromTcgdex(setId);
      return json(res, 200, result);
    }

    if (method === 'GET' && pathname === '/api/admin/packs') {
      if (!isAdmin) return json(res, 403, { error: 'Admin only' });
      const packs = getPacksFromDb(db, true);
      // Resolve custom pinned card details for each pack
      const enriched = packs.map(p => {
        let customCards = [];
        if (p.custom_card_ids.length > 0) {
          const ph = p.custom_card_ids.map(() => '?').join(',');
          customCards = db.prepare(`SELECT id, name, set_name, image_url, base_value_pence FROM cards_catalog WHERE id IN (${ph})`).all(...p.custom_card_ids);
        }
        return { ...p, custom_cards: customCards };
      });
      return json(res, 200, {
        packs: enriched,
        volatilities: getVolatilitiesFromDb(db),
      });
    }

    if (method === 'POST' && pathname === '/api/admin/packs') {
      if (!isAdmin) return json(res, 403, { error: 'Admin only' });
      const body = await readJsonBody(req);
      const name = String(body.name || '').trim().slice(0, 60);
      if (!name) return json(res, 400, { error: 'Pack name is required' });
      const rawId = String(body.id || name.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || `pack-${Date.now()}`);
      const existing = db.prepare('SELECT id FROM pack_configs WHERE id = ?').get(rawId);
      const id = existing ? `${rawId}-${Date.now().toString().slice(-4)}` : rawId;

      const pricePence = Math.max(10, Math.min(5000000, Math.round(Number(body.price_pence) || 100)));
      const subtitle = String(body.subtitle || '').trim().slice(0, 140);
      const icon = String(body.icon || '🎴').slice(0, 8);
      const accent = String(body.accent || '#a855f7').slice(0, 20);
      const gradient = String(body.gradient || `linear-gradient(135deg, #1e1b4b 0%, ${accent} 100%)`);
      const featuredCard = String(body.featured_card || 'Custom Pack Pool').slice(0, 80);
      const slabBoost = Math.max(0, Math.min(1, Number(body.slab_chance_boost) || 0.05));
      const pullTier = PULL_TIER_PROFILES[body.pull_tier] ? body.pull_tier : 'basic';
      const poolFilter = String(body.pool_filter || 'tier:basic').slice(0, 60);
      const customIds = Array.isArray(body.custom_card_ids) ? body.custom_card_ids.map(Number).filter(Boolean) : [];
      const maxSort = db.prepare('SELECT COALESCE(MAX(sort_order), 0) AS m FROM pack_configs').get().m;

      db.prepare(`
        INSERT INTO pack_configs
          (id, name, subtitle, price_pence, min_level, accent, gradient, badge, icon, featured_card, slab_chance_boost, pull_tier, pool_filter, custom_card_ids_json, sort_order, is_active)
        VALUES (?, ?, ?, ?, 1, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 1)
      `).run(
        id, name, subtitle, pricePence, accent, gradient, formatGbp(pricePence), icon,
        featuredCard, slabBoost, pullTier, poolFilter, JSON.stringify(customIds), maxSort + 1
      );
      return json(res, 201, { id, pack: getPackById(db, id) });
    }

    const adminPackMatch = pathname.match(/^\/api\/admin\/packs\/([a-zA-Z0-9_-]+)$/);
    if (adminPackMatch && method === 'PATCH') {
      if (!isAdmin) return json(res, 403, { error: 'Admin only' });
      const packId = adminPackMatch[1];
      const existing = getPackById(db, packId);
      if (!existing) return json(res, 404, { error: 'Pack not found' });

      const body = await readJsonBody(req);
      const name = body.name ? String(body.name).trim().slice(0, 60) : existing.name;
      const subtitle = body.subtitle !== undefined ? String(body.subtitle).trim().slice(0, 140) : existing.subtitle;
      const pricePence = body.price_pence !== undefined ? Math.max(10, Math.round(Number(body.price_pence))) : existing.price_pence;
      const icon = body.icon ? String(body.icon).slice(0, 8) : existing.icon;
      const featuredCard = body.featured_card !== undefined ? String(body.featured_card).trim().slice(0, 80) : existing.featured_card;
      const slabBoost = body.slab_chance_boost !== undefined ? Math.max(0, Math.min(1, Number(body.slab_chance_boost))) : existing.slab_chance_boost;
      const pullTier = body.pull_tier && PULL_TIER_PROFILES[body.pull_tier] ? body.pull_tier : (existing.pull_tier || 'basic');
      const poolFilter = body.pool_filter !== undefined ? String(body.pool_filter).trim().slice(0, 60) : existing.pool_filter;
      const customIds = Array.isArray(body.custom_card_ids)
        ? body.custom_card_ids.map(Number).filter(Boolean)
        : existing.custom_card_ids;
      const isActive = typeof body.is_active === 'boolean' ? (body.is_active ? 1 : 0) : (existing.is_active ? 1 : 0);
      const sortOrder = body.sort_order !== undefined ? Number(body.sort_order) : existing.sort_order;

      db.prepare(`
        UPDATE pack_configs
        SET name = ?, subtitle = ?, price_pence = ?, badge = ?, icon = ?, featured_card = ?,
            slab_chance_boost = ?, pull_tier = ?, pool_filter = ?, custom_card_ids_json = ?, is_active = ?, sort_order = ?
        WHERE id = ?
      `).run(
        name, subtitle, pricePence, formatGbp(pricePence), icon, featuredCard,
        slabBoost, pullTier, poolFilter, JSON.stringify(customIds), isActive, sortOrder, packId
      );
      return json(res, 200, { pack: getPackById(db, packId) });
    }

    if (adminPackMatch && method === 'DELETE') {
      if (!isAdmin) return json(res, 403, { error: 'Admin only' });
      const count = db.prepare('SELECT COUNT(*) AS cnt FROM pack_configs').get().cnt;
      if (count <= 1) return json(res, 400, { error: 'Must keep at least one pack' });
      db.prepare('DELETE FROM pack_configs WHERE id = ?').run(adminPackMatch[1]);
      return json(res, 200, { ok: true });
    }

    const adminVolMatch = pathname.match(/^\/api\/admin\/volatilities\/(normal|high|ultra)$/);
    if (adminVolMatch && method === 'PUT') {
      if (!isAdmin) return json(res, 403, { error: 'Admin only' });
      const volId = adminVolMatch[1];
      const existing = db.prepare('SELECT * FROM volatility_configs WHERE id = ?').get(volId);
      if (!existing) return json(res, 404, { error: 'Volatility profile not found' });

      const body = await readJsonBody(req);
      const curWeights = JSON.parse(existing.weights_json);
      const curMults = JSON.parse(existing.multipliers_json);

      const newWeights = { ...curWeights };
      if (body.weights && typeof body.weights === 'object') {
        for (const b of BAND_ORDER) {
          if (body.weights[b] !== undefined) {
            newWeights[b] = Math.max(0, Math.min(100, Number(body.weights[b]) || 0));
          }
        }
      }
      const sumW = BAND_ORDER.reduce((s, b) => s + (Number(newWeights[b]) || 0), 0);
      if (sumW <= 0) return json(res, 400, { error: 'Total pull probabilities must be greater than 0%' });

      const newMults = { ...curMults };
      if (body.multipliers && typeof body.multipliers === 'object') {
        for (const b of BAND_ORDER) {
          if (body.multipliers[b]) {
            const minM = Math.max(0.05, Number(body.multipliers[b].minMult) || curMults[b].minMult);
            const maxM = Math.max(minM + 0.05, Number(body.multipliers[b].maxMult) || curMults[b].maxMult);
            newMults[b] = { ...curMults[b], minMult: minM, maxMult: maxM };
          }
        }
      }

      const tagline = body.tagline ? String(body.tagline).slice(0, 100) : existing.tagline;
      db.prepare('UPDATE volatility_configs SET tagline = ?, weights_json = ?, multipliers_json = ? WHERE id = ?')
        .run(tagline, JSON.stringify(newWeights), JSON.stringify(newMults), volId);

      logActivity(authUser.id, 'admin_odds', `${authUser.name} updated ${existing.name} pull rates`, 0);
      return json(res, 200, { ok: true, volatilities: getVolatilitiesFromDb(db) });
    }

    if (method === 'POST' && pathname === '/api/admin/packs/reset-defaults') {
      if (!isAdmin) return json(res, 403, { error: 'Admin only' });
      db.exec('BEGIN');
      try {
        db.prepare('DELETE FROM pack_configs').run();
        const insP = db.prepare(`
          INSERT INTO pack_configs
            (id, name, subtitle, price_pence, min_level, accent, gradient, badge, icon, featured_card, slab_chance_boost, pull_tier, pool_filter, custom_card_ids_json, sort_order, is_active)
          VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 1)
        `);
        for (const p of DEFAULT_PACKS) {
          insP.run(
            p.id, p.name, p.subtitle, p.price_pence, p.min_level, p.accent, p.gradient,
            p.badge, p.icon, p.featured_card, p.slab_chance_boost, p.pull_tier || 'basic', p.pool_filter,
            p.custom_card_ids_json, p.sort_order
          );
        }
        db.prepare('DELETE FROM volatility_configs').run();
        const insV = db.prepare(`
          INSERT INTO volatility_configs (id, name, tagline, weights_json, multipliers_json)
          VALUES (?, ?, ?, ?, ?)
        `);
        for (const v of DEFAULT_VOLATILITY_CONFIGS) {
          insV.run(v.id, v.name, v.tagline, JSON.stringify(v.weights), JSON.stringify(v.multipliers));
        }
        db.exec('COMMIT');
      } catch (err) {
        db.exec('ROLLBACK');
        throw err;
      }
      return json(res, 200, { ok: true });
    }

    // ========================================================================
    // TIDYQUEST IMPORTER (JSON Backup OR Raw tidyquest.db SQLite File)
    // ========================================================================
    if (method === 'POST' && pathname === '/api/admin/import/tidyquest-json') {
      if (!isAdmin) return json(res, 403, { error: 'Admin only' });
      const body = await readJsonBody(req, 30 * 1e6);
      const backup = body.backup || body;
      const summary = importTidyQuestPayload(backup, authUser, {
        pencePerTqCoin: Number(body.pence_per_tq_coin) || 10,
        defaultMemberPassword: String(body.default_member_password || 'housequest'),
        replaceExisting: body.replace_existing !== false,
      });
      logActivity(
        authUser.id,
        'tidyquest_import',
        `${authUser.name} imported TidyQuest setup (${summary.imported_rooms} rooms, ${summary.imported_chores} chores, ${summary.imported_rewards} rewards!)`,
        0
      );
      return json(res, 200, { ok: true, ...summary });
    }

    if (method === 'POST' && pathname === '/api/admin/import/tidyquest-db') {
      if (!isAdmin) return json(res, 403, { error: 'Admin only' });
      const body = await readJsonBody(req, 35 * 1e6);
      if (!body.db_base64 || typeof body.db_base64 !== 'string') {
        return json(res, 400, { error: 'Missing base64 SQLite file data' });
      }
      const buf = Buffer.from(body.db_base64, 'base64');
      if (buf.length < 100 || buf.subarray(0, 15).toString('utf8') !== 'SQLite format 3') {
        return json(res, 400, { error: 'File is not a valid SQLite 3 database (expected tidyquest.db)' });
      }
      const extracted = readTidyQuestSqlite(buf);
      const summary = importTidyQuestPayload(extracted, authUser, {
        pencePerTqCoin: Number(body.pence_per_tq_coin) || 10,
        defaultMemberPassword: String(body.default_member_password || 'housequest'),
        replaceExisting: body.replace_existing !== false,
      });
      logActivity(
        authUser.id,
        'tidyquest_import',
        `${authUser.name} imported TidyQuest SQLite DB (${summary.imported_rooms} rooms, ${summary.imported_chores} chores, ${summary.imported_rewards} rewards!)`,
        0
      );
      return json(res, 200, { ok: true, ...summary });
    }

    return json(res, 404, { error: 'Endpoint not found' });
  } catch (err) {
    if (err && (err.statusCode === 400 || err.statusCode === 413)) {
      return json(res, err.statusCode, { error: err.message });
    }
    console.error('[API Error]', method, pathname, err);
    return json(res, 500, { error: 'Internal server error' });
  }
}

module.exports = { handleApi };
