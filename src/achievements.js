'use strict';

// ============================================================================
// DB-Driven Badges, Lifetime Achievements & Repeatable Weekly Goals
// Admins can edit, add, enable/disable, or delete any achievement or goal!
// ============================================================================

const ACHIEVEMENT_METRICS = [
  { id: 'weekly_packs', label: 'Packs Opened This Week', scope: 'weekly', is_currency: false },
  { id: 'weekly_chores', label: 'Chores & Quests This Week', scope: 'weekly', is_currency: false },
  { id: 'weekly_hits', label: 'Big Hit / Chase / Grail Pulls This Week', scope: 'weekly', is_currency: false },
  { id: 'total_chores', label: 'Lifetime Chores & Quests Completed', scope: 'lifetime', is_currency: false },
  { id: 'streak_days', label: 'Current Daily Chore Streak (Days)', scope: 'lifetime', is_currency: false },
  { id: 'total_packs', label: 'Lifetime Packs Opened', scope: 'lifetime', is_currency: false },
  { id: 'total_chases', label: 'Lifetime Chase Cards Pulled', scope: 'lifetime', is_currency: false },
  { id: 'total_grails', label: 'Lifetime GRAIL Cards Pulled', scope: 'lifetime', is_currency: false },
  { id: 'vault_slabs', label: 'Graded Slabs (PSA/BGS) Held in Vault', scope: 'lifetime', is_currency: false },
  { id: 'vault_value_pence', label: 'Current Vault Value (in pence, e.g. 5000 = £50)', scope: 'lifetime', is_currency: true },
  { id: 'total_rewards', label: 'Real-Life Household Rewards Redeemed', scope: 'lifetime', is_currency: false },
];

function getCurrentWeekInfo(now = new Date()) {
  const d = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate()));
  const dayNum = d.getUTCDay() || 7;
  const monday = new Date(d.getTime() - (dayNum - 1) * 86400000);
  const weekStartSql = monday.toISOString().slice(0, 19).replace('T', ' ');

  const thursday = new Date(monday.getTime() + 3 * 86400000);
  const yearStart = new Date(Date.UTC(thursday.getUTCFullYear(), 0, 1));
  const weekNo = Math.ceil((((thursday - yearStart) / 86400000) + 1) / 7);
  const weekKey = `${thursday.getUTCFullYear()}-W${String(weekNo).padStart(2, '0')}`;

  return { weekKey, weekStartSql };
}

function getAchievementsFromDb(db, includeInactive = false) {
  const sql = includeInactive
    ? 'SELECT * FROM achievement_configs ORDER BY scope DESC, sort_order ASC, id ASC'
    : 'SELECT * FROM achievement_configs WHERE is_active = 1 ORDER BY scope DESC, sort_order ASC, id ASC';
  return db.prepare(sql).all().map(r => ({
    ...r,
    is_currency: Boolean(r.is_currency),
    is_active: Boolean(r.is_active),
  }));
}

function getBadgeById(db, id) {
  if (!id) return null;
  const row = db.prepare('SELECT * FROM achievement_configs WHERE id = ?').get(id);
  if (!row) return null;
  return { ...row, is_currency: Boolean(row.is_currency), is_active: Boolean(row.is_active) };
}

function getUserMetrics(db, userId) {
  const user = db.prepare('SELECT * FROM users WHERE id = ?').get(userId);
  if (!user) return null;

  const { weekKey, weekStartSql } = getCurrentWeekInfo();

  const weeklyChores = db.prepare(`
    SELECT COUNT(*) AS cnt FROM activity_log
    WHERE user_id = ? AND type IN ('chore', 'todo') AND created_at >= ?
  `).get(userId, weekStartSql).cnt;

  const weeklyPacks = db.prepare(`
    SELECT COUNT(*) AS cnt FROM vault_cards
    WHERE user_id = ? AND pulled_at >= ?
  `).get(userId, weekStartSql).cnt;

  const weeklyHits = db.prepare(`
    SELECT COUNT(*) AS cnt FROM vault_cards
    WHERE user_id = ? AND band IN ('hit', 'chase', 'grail') AND pulled_at >= ?
  `).get(userId, weekStartSql).cnt;

  const pullTotals = db.prepare(`
    SELECT
      SUM(CASE WHEN band = 'chase' THEN 1 ELSE 0 END) AS chases,
      SUM(CASE WHEN band = 'grail' THEN 1 ELSE 0 END) AS grails,
      SUM(CASE WHEN is_sold = 0 AND grade != 'RAW' THEN 1 ELSE 0 END) AS vault_slabs,
      COALESCE(SUM(CASE WHEN is_sold = 0 THEN market_value_pence ELSE 0 END), 0) AS vault_value_pence
    FROM vault_cards
    WHERE user_id = ?
  `).get(userId);

  const totalRewards = db.prepare(`
    SELECT COUNT(*) AS cnt FROM reward_redemptions
    WHERE user_id = ? AND status != 'refunded'
  `).get(userId).cnt;

  return {
    weekKey,
    total_chores: user.total_chores_done || 0,
    streak_days: user.streak_days || 0,
    total_packs: user.total_packs_opened || 0,
    weekly_chores: weeklyChores || 0,
    weekly_packs: weeklyPacks || 0,
    weekly_hits: weeklyHits || 0,
    total_chases: pullTotals.chases || 0,
    total_grails: pullTotals.grails || 0,
    vault_slabs: pullTotals.vault_slabs || 0,
    vault_value_pence: pullTotals.vault_value_pence || 0,
    total_rewards: totalRewards || 0,
  };
}

function getUserAchievementsState(db, userId) {
  const metrics = getUserMetrics(db, userId);
  if (!metrics) return [];

  const configs = getAchievementsFromDb(db, false);
  const unlockedRows = db.prepare(`
    SELECT achievement_id, period_key, unlocked_at, reward_pence
    FROM user_achievements
    WHERE user_id = ?
  `).all(userId);

  const unlockedMap = new Map();
  const lifetimeUnlockedIds = new Set();
  for (const r of unlockedRows) {
    unlockedMap.set(`${r.achievement_id}::${r.period_key}`, r);
    lifetimeUnlockedIds.add(r.achievement_id);
  }

  return configs.map(a => {
    const periodKey = a.scope === 'weekly' ? metrics.weekKey : 'lifetime';
    const rec = unlockedMap.get(`${a.id}::${periodKey}`);
    const current = metrics[a.metric] || 0;
    const progressPct = Math.min(100, Math.round((current / Math.max(1, a.target)) * 100));
    return {
      ...a,
      period_key: periodKey,
      current,
      progress_pct: progressPct,
      unlocked_this_period: Boolean(rec),
      unlocked_ever: lifetimeUnlockedIds.has(a.id),
      unlocked_at: rec ? rec.unlocked_at : null,
    };
  });
}

function checkAchievementsForUser(db, userId, logActivityFn) {
  const user = db.prepare('SELECT * FROM users WHERE id = ?').get(userId);
  if (!user) return [];

  const metrics = getUserMetrics(db, userId);
  if (!metrics) return [];

  const configs = getAchievementsFromDb(db, false);
  const ins = db.prepare(`
    INSERT OR IGNORE INTO user_achievements (user_id, achievement_id, period_key, reward_pence)
    VALUES (?, ?, ?, ?)
  `);

  const newlyUnlocked = [];
  for (const a of configs) {
    const current = metrics[a.metric] || 0;
    if (current < a.target) continue;

    const periodKey = a.scope === 'weekly' ? metrics.weekKey : 'lifetime';
    const res = ins.run(userId, a.id, periodKey, a.reward_pence);
    if (res.changes > 0) {
      if (a.reward_pence > 0) {
        db.prepare('UPDATE users SET coins_pence = coins_pence + ? WHERE id = ?')
          .run(a.reward_pence, userId);
      }
      if (!user.equipped_badge) {
        db.prepare('UPDATE users SET equipped_badge = ? WHERE id = ?').run(a.id, userId);
        user.equipped_badge = a.id;
      }
      newlyUnlocked.push(a);
      if (logActivityFn) {
        const gbpStr = `£${(a.reward_pence / 100).toFixed(2)}`;
        logActivityFn(
          userId,
          'achievement',
          `${user.name} unlocked badge "${a.icon} ${a.name}" (+${gbpStr} bonus!)`,
          a.reward_pence,
          { achievement_id: a.id, scope: a.scope }
        );
      }
    }
  }

  return newlyUnlocked;
}

module.exports = {
  ACHIEVEMENT_METRICS,
  getCurrentWeekInfo,
  getAchievementsFromDb,
  getBadgeById,
  getUserAchievementsState,
  checkAchievementsForUser,
};
