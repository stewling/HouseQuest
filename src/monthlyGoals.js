'use strict';

const { computeChoreHealth, getHouseholdProtectedDates, getHouseholdHolidays } = require('./economy');
const { dispatchWebhookEvent } = require('./webhooks');

// ============================================================================
// Monthly Co-Op Household Goals (DB-Driven Template Pool)
// Picks 4 random goals from active `monthly_goal_templates` at the start of
// every month (and tops up to 4 if fewer exist). No reroll allowed once generated!
// ============================================================================

const MONTHLY_GOAL_COUNT = 4;

const MONTHLY_RULE_TYPES = [
  { id: 'no_zero_hp', label: 'Zero Neglect (Breaks if ANY chore hits 0% HP)', category: 'pact' },
  { id: 'rapid_rescue', label: 'Rapid Rescue (Breaks if 3+ chores ≤25% HP at once)', category: 'pact' },
  { id: 'unbroken_chain', label: 'Daily Chain (Breaks if a day passes with 0 chores)', category: 'pact' },
  { id: 'chore_first_budget', label: 'Chore-First (Breaks if packs bought > chores after 5 packs)', category: 'pact' },
  { id: 'balanced_teamwork', label: 'Balanced Teamwork (Breaks if 1 player does >82% after 16 chores)', category: 'pact' },
  { id: 'kitchen_guardians', label: 'Kitchen Pact (Breaks if any Kitchen chore hits 0% HP)', category: 'pact' },
  { id: 'team_blitz', label: 'Team Chore Blitz (Hit total household chores & quests target)', category: 'grind' },
  { id: 'quest_masters', label: 'Quest Masters (Hit total Daily/Weekly/One-Off quests target)', category: 'grind' },
  { id: 'team_hit_hunters', label: 'Hit Hunters (25 chores + Big Hit/Chase/Grail pulls target)', category: 'grind' },
];

function getMonthKey(date = new Date()) {
  const y = date.getUTCFullYear();
  const m = String(date.getUTCMonth() + 1).padStart(2, '0');
  return `${y}-${m}`;
}

function getMonthLabel(monthKey) {
  const [y, m] = String(monthKey).split('-').map(Number);
  const d = new Date(Date.UTC(y, (m || 1) - 1, 1));
  return d.toLocaleString('en-GB', { month: 'long', year: 'numeric', timeZone: 'UTC' });
}

function shuffleArray(arr) {
  const copy = [...arr];
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}

function getMonthlyTemplatesFromDb(db, includeInactive = false) {
  const sql = includeInactive
    ? 'SELECT * FROM monthly_goal_templates ORDER BY is_active DESC, category DESC, id ASC'
    : 'SELECT * FROM monthly_goal_templates WHERE is_active = 1 ORDER BY id ASC';
  return db.prepare(sql).all().map(r => ({ ...r, is_active: Boolean(r.is_active) }));
}

function generateMonthlyGoalsForMonth(db, monthKey) {
  const existingRows = db
    .prepare('SELECT template_key, rule_type FROM monthly_goals WHERE month_key = ?')
    .all(monthKey);
  if (existingRows.length >= MONTHLY_GOAL_COUNT) return;

  const existingKeys = new Set(existingRows.map(r => r.template_key));
  const needed = MONTHLY_GOAL_COUNT - existingRows.length;

  const hasKitchen = Boolean(
    db.prepare(`SELECT id FROM rooms WHERE LOWER(name) LIKE '%kitchen%' LIMIT 1`).get()
  );
  const userCount = db.prepare(`SELECT COUNT(*) AS cnt FROM users WHERE role != 'household'`).get().cnt;

  const activeTemplates = getMonthlyTemplatesFromDb(db, false).filter(t => {
    if (existingKeys.has(t.template_key)) return false;
    if (t.rule_type === 'kitchen_guardians' && !hasKitchen) return false;
    if (t.rule_type === 'balanced_teamwork' && userCount < 2) return false;
    return true;
  });

  if (!activeTemplates.length) return;

  const pacts = shuffleArray(activeTemplates.filter(t => t.category === 'pact'));
  const grinds = shuffleArray(activeTemplates.filter(t => t.category !== 'pact'));

  // Aim for 2 Pacts + 2 Grinds across the 4 monthly goals, topping up cleanly if some already exist
  const existingPactCount = existingRows.filter(r =>
    ['no_zero_hp', 'rapid_rescue', 'unbroken_chain', 'chore_first_budget', 'balanced_teamwork', 'kitchen_guardians'].includes(r.rule_type)
  ).length;
  const existingGrindCount = existingRows.length - existingPactCount;
  const wantPacts = Math.max(0, 2 - existingPactCount);
  const wantGrinds = Math.max(0, 2 - existingGrindCount);

  const picked = [];
  for (const t of pacts.slice(0, wantPacts)) {
    if (picked.length < needed) picked.push(t);
  }
  for (const t of grinds.slice(0, wantGrinds)) {
    if (picked.length < needed) picked.push(t);
  }
  const remaining = shuffleArray(activeTemplates.filter(t => !picked.includes(t)));
  while (picked.length < needed && remaining.length > 0) {
    picked.push(remaining.shift());
  }

  const ins = db.prepare(`
    INSERT INTO monthly_goals
      (month_key, template_key, rule_type, icon, title, description, break_rule, target, progress, status, reward_coins_pence, reward_pack_id, reward_pack_count, reward_xp)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, 0, 'active', ?, ?, ?, ?)
  `);

  for (const t of picked) {
    ins.run(
      monthKey,
      t.template_key,
      t.rule_type,
      t.icon,
      t.title,
      t.description,
      t.break_rule,
      t.target,
      t.reward_coins_pence,
      t.reward_pack_id,
      t.reward_pack_count,
      t.reward_xp
    );
  }
}

function resolveRuleType(goal) {
  if (goal.rule_type) return goal.rule_type;
  const k = String(goal.template_key || '');
  if (k.startsWith('team_blitz')) return 'team_blitz';
  if (k.startsWith('quest_masters')) return 'quest_masters';
  if (k.startsWith('team_hit')) return 'team_hit_hunters';
  return k;
}

function evaluateMonthlyGoals(db, logActivityFn = null) {
  const now = new Date();
  const monthKey = getMonthKey(now);

  db.prepare(`
    UPDATE monthly_goals
    SET status = 'failed',
        broken_reason = COALESCE(broken_reason, 'Month ended before target was reached'),
        broken_at = COALESCE(broken_at, datetime('now'))
    WHERE month_key < ? AND status = 'active'
  `).run(monthKey);

  generateMonthlyGoalsForMonth(db, monthKey);

  const goals = db.prepare('SELECT * FROM monthly_goals WHERE month_key = ? ORDER BY id ASC').all(monthKey);
  const monthStartSql = `${monthKey}-01 00:00:00`;
  const todayStr = now.toISOString().slice(0, 10);
  const nowMs = now.getTime();

  const householdHolidays = getHouseholdHolidays(db);
  const allActiveChores = db.prepare(`
    SELECT c.*, r.name AS room_name
    FROM chores c
    JOIN rooms r ON r.id = c.room_id
    WHERE c.is_active = 1
  `).all().map(c => ({ ...c, health: computeChoreHealth(c, nowMs, householdHolidays) }));

  const choreLogs = db.prepare(`
    SELECT user_id, type, summary, meta_json, created_at
    FROM activity_log
    WHERE type IN ('chore', 'todo') AND created_at >= ?
  `).all(monthStartSql);

  const packsBoughtThisMonth = db.prepare(`
    SELECT COUNT(*) AS cnt FROM vault_cards
    WHERE pack_cost_pence > 0 AND pulled_at >= ?
  `).get(monthStartSql).cnt;

  const hitsThisMonth = db.prepare(`
    SELECT COUNT(*) AS cnt FROM vault_cards
    WHERE band IN ('hit', 'chase', 'grail') AND pulled_at >= ?
  `).get(monthStartSql).cnt;

  const totalUsers = Math.max(1, db.prepare(`SELECT COUNT(*) AS cnt FROM users WHERE role != 'household'`).get().cnt);
  const protectedDateMap = getHouseholdProtectedDates(db);
  const todayPasses = protectedDateMap.get(todayStr) || [];
  const dayOffToday = todayPasses.length > 0;
  const holidayToday = todayPasses.find(p => p.kind === 'holiday') || null;
  const dayOffNames = holidayToday
    ? `${holidayToday.reward_icon || '✈️'} ${holidayToday.reward_title} (until ${holidayToday.end_date})`
    : todayPasses.map(p => `${p.user_avatar || '🛡️'} ${p.user_name}`).join(', ');
  const shieldNoun = holidayToday ? 'Holiday Mode' : 'Day Off Pass';
  let monthDayOffCount = 0;
  for (const [ds, list] of protectedDateMap.entries()) {
    if (ds.startsWith(`${monthKey}-`)) monthDayOffCount += list.length;
  }

  const updateGoal = db.prepare(`
    UPDATE monthly_goals
    SET progress = ?, status = ?, broken_reason = ?, broken_at = ?, completed_at = ?
    WHERE id = ?
  `);

  const enriched = [];

  for (const g of goals) {
    let progress = g.progress;
    let status = g.status;
    let brokenReason = g.broken_reason;
    let brokenAt = g.broken_at;
    let completedAt = g.completed_at;
    let atRiskWarning = '';

    const goalCreatedMs = Date.parse((g.created_at || '').replace(' ', 'T') + 'Z') || nowMs;
    const pastGrace = (nowMs - goalCreatedMs) > 12 * 3600000;
    const rule = resolveRuleType(g);

    if (status === 'active') {
      if (rule === 'no_zero_hp') {
        progress = choreLogs.length;
        const zeroChore = allActiveChores.find(c => c.health.hp <= 0);
        const lowChore = allActiveChores.find(c => c.health.hp <= 15);
        if (dayOffToday) {
          if (zeroChore || lowChore) {
            atRiskWarning = `🛡️ Break check paused — ${shieldNoun} active (${dayOffNames})!`;
          }
        } else if (pastGrace && zeroChore) {
          status = 'failed';
          brokenReason = `"${zeroChore.title}" (${zeroChore.room_name}) hit 0% HP!`;
          brokenAt = new Date().toISOString();
        } else if (lowChore) {
          atRiskWarning = `⚠️ "${lowChore.title}" is at ${lowChore.health.hp}% HP!`;
        }
      } else if (rule === 'rapid_rescue') {
        progress = choreLogs.length;
        const critical = allActiveChores.filter(c => c.health.hp <= 25);
        if (dayOffToday) {
          if (critical.length >= 2) {
            atRiskWarning = `🛡️ Break check paused — ${shieldNoun} active (${dayOffNames})!`;
          }
        } else if (pastGrace && critical.length >= 3) {
          status = 'failed';
          brokenReason = `${critical.length} chores dropped to Critical (≤25% HP) at once!`;
          brokenAt = new Date().toISOString();
        } else if (critical.length === 2) {
          atRiskWarning = `⚠️ 2 chores are Critical — 1 more breaks this goal!`;
        }
      } else if (rule === 'unbroken_chain') {
        const activeDays = new Set(choreLogs.map(l => String(l.created_at).slice(0, 10)));
        progress = activeDays.size;
        const startDay = String(g.created_at || monthStartSql).slice(0, 10);
        let cursor = new Date(`${startDay}T00:00:00Z`);
        cursor.setUTCDate(cursor.getUTCDate() + 1);
        const todayMidnight = new Date(`${todayStr}T00:00:00Z`);
        while (cursor < todayMidnight) {
          const ds = cursor.toISOString().slice(0, 10);
          // Day Off / No-Chore Pass shields this calendar day from breaking the chain!
          if (!activeDays.has(ds) && !protectedDateMap.has(ds)) {
            status = 'failed';
            brokenReason = `No household chores were completed on ${ds}!`;
            brokenAt = new Date().toISOString();
            break;
          }
          cursor.setUTCDate(cursor.getUTCDate() + 1);
        }
        if (status === 'active' && !activeDays.has(todayStr)) {
          if (dayOffToday) {
            atRiskWarning = `🛡️ Chain shielded by ${shieldNoun} (${dayOffNames})!`;
          } else {
            atRiskWarning = `⚠️ Nobody has logged a chore today yet — keep the chain alive!`;
          }
        }
      } else if (rule === 'chore_first_budget') {
        progress = choreLogs.length;
        const effectiveChoresForRatio = choreLogs.length + monthDayOffCount * 2;
        if (!dayOffToday && packsBoughtThisMonth > 5 && packsBoughtThisMonth > effectiveChoresForRatio) {
          status = 'failed';
          brokenReason = `Household bought ${packsBoughtThisMonth} packs vs only ${choreLogs.length} chores completed!`;
          brokenAt = new Date().toISOString();
        } else if (packsBoughtThisMonth >= 4 && packsBoughtThisMonth >= effectiveChoresForRatio - 1) {
          atRiskWarning = `⚠️ Packs (${packsBoughtThisMonth}) nearly exceed Chores (${choreLogs.length})!`;
        }
      } else if (rule === 'balanced_teamwork') {
        progress = choreLogs.length;
        if (!dayOffToday && totalUsers >= 2 && choreLogs.length >= 16) {
          const counts = new Map();
          for (const l of choreLogs) {
            let splitIds = null;
            if (l.meta_json) {
              try {
                const parsed = JSON.parse(l.meta_json);
                if (parsed && Array.isArray(parsed.split_user_ids) && parsed.split_user_ids.length >= 2) {
                  splitIds = parsed.split_user_ids.map(Number).filter(Boolean);
                } else if (parsed && parsed.split_with_user_id) {
                  splitIds = [Number(l.user_id), Number(parsed.split_with_user_id)];
                }
              } catch {}
            }
            if (splitIds && splitIds.length >= 2) {
              const share = 1 / splitIds.length;
              for (const uid of splitIds) {
                counts.set(uid, (counts.get(uid) || 0) + share);
              }
            } else {
              counts.set(l.user_id, (counts.get(l.user_id) || 0) + 1);
            }
          }
          let maxShare = 0;
          for (const cnt of counts.values()) maxShare = Math.max(maxShare, cnt / choreLogs.length);
          // Give extra slack if someone took a deserved Day Off this month
          const limit = monthDayOffCount > 0 ? 0.90 : 0.82;
          if (maxShare > limit) {
            status = 'failed';
            brokenReason = `One player did ${Math.round(maxShare * 100)}% of all chores (over ${Math.round(limit * 100)}% limit)!`;
            brokenAt = new Date().toISOString();
          } else if (maxShare > limit - 0.10) {
            atRiskWarning = `⚠️ Teamwork imbalance (${Math.round(maxShare * 100)}%) — spread chores out!`;
          }
        }
      } else if (rule === 'kitchen_guardians') {
        const kitchenChores = allActiveChores.filter(c => c.room_name.toLowerCase().includes('kitchen'));
        const kitchenLogs = choreLogs.filter(l => String(l.summary || '').toLowerCase().includes('(kitchen)'));
        progress = kitchenLogs.length;
        const zeroKitchen = kitchenChores.find(c => c.health.hp <= 0);
        const lowKitchen = kitchenChores.find(c => c.health.hp <= 15);
        if (dayOffToday) {
          if (zeroKitchen || lowKitchen) {
            atRiskWarning = `🛡️ Kitchen check paused — ${shieldNoun} active (${dayOffNames})!`;
          }
        } else if (pastGrace && zeroKitchen) {
          status = 'failed';
          brokenReason = `Kitchen chore "${zeroKitchen.title}" hit 0% HP!`;
          brokenAt = new Date().toISOString();
        } else if (lowKitchen) {
          atRiskWarning = `⚠️ Kitchen "${lowKitchen.title}" is at ${lowKitchen.health.hp}% HP!`;
        }
      } else if (rule === 'quest_masters') {
        progress = choreLogs.filter(l => l.type === 'todo').length;
      } else if (rule === 'team_hit_hunters') {
        const hitGoal = Math.max(1, Math.min(8, Math.round(g.target * 0.15)));
        const choreGoal = Math.max(1, g.target - hitGoal);
        progress = Math.min(choreGoal, choreLogs.length) + Math.min(hitGoal, hitsThisMonth);
      } else {
        // Default: team_blitz (total chores & quests)
        progress = choreLogs.length;
      }

      if (status === 'active' && progress >= g.target) {
        status = 'completed';
        completedAt = new Date().toISOString();
        if (logActivityFn) {
          logActivityFn(
            null,
            'monthly_goal',
            `🎉 Monthly Co-Op Goal Completed: "${g.icon} ${g.title}"! Everyone can claim their reward!`,
            0,
            { goal_id: g.id, month_key: monthKey }
          );
        }
      } else if (status === 'failed' && g.status === 'active') {
        dispatchWebhookEvent(db, 'pact_risk', {
          title: `❌ Monthly Co-Op Pact Broken: ${g.icon} ${g.title}`,
          message: `Goal locked out for the rest of ${getMonthLabel(monthKey)}: ${brokenReason}`,
          color: 0xef4444,
        });
        if (logActivityFn) {
          logActivityFn(
            null,
            'monthly_goal_failed',
            `💔 Monthly Co-Op Goal Broken: "${g.icon} ${g.title}" — ${brokenReason}`,
            0,
            { goal_id: g.id, month_key: monthKey }
          );
        }
      }

      if (progress !== g.progress || status !== g.status || brokenReason !== g.broken_reason) {
        updateGoal.run(progress, status, brokenReason, brokenAt, completedAt, g.id);
      }
    }

    const claims = db.prepare('SELECT user_id, claimed_at FROM monthly_goal_claims WHERE goal_id = ?').all(g.id);
    enriched.push({
      ...g,
      rule_type: rule,
      month_label: getMonthLabel(monthKey),
      progress,
      status,
      broken_reason: brokenReason,
      broken_at: brokenAt,
      completed_at: completedAt,
      progress_pct: Math.min(100, Math.round((progress / Math.max(1, g.target)) * 100)),
      at_risk_warning: status === 'active' ? atRiskWarning : '',
      claimed_user_ids: claims.map(c => c.user_id),
    });
  }

  return {
    month_key: monthKey,
    month_label: getMonthLabel(monthKey),
    day_off_shield_today: dayOffToday,
    day_off_today_names: dayOffNames,
    goals: enriched,
  };
}

module.exports = {
  MONTHLY_RULE_TYPES,
  getMonthKey,
  getMonthLabel,
  getMonthlyTemplatesFromDb,
  generateMonthlyGoalsForMonth,
  evaluateMonthlyGoals,
};
