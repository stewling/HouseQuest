'use strict';

const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const crypto = require('node:crypto');
const { DatabaseSync } = require('node:sqlite');
const { db } = require('./db');
const { hashPassword } = require('./auth');
const { getLevelFromXp } = require('./economy');

// ============================================================================
// TidyQuest Importer
// Supports BOTH:
//   1) TidyQuest JSON export (Settings -> Export Data -> tidyquest-backup.json)
//   2) Raw TidyQuest SQLite database (data/tidyquest.db)
// ============================================================================

const ROOM_TYPE_ICONS = {
  kitchen: '🍳',
  living: '🛋️',
  living_room: '🛋️',
  lounge: '🛋️',
  bathroom: '🚿',
  bedroom: '🛏️',
  laundry: '🧺',
  utility: '🧺',
  garage: '🚗',
  garden: '🌿',
  yard: '🌿',
  outdoor: '🌿',
  office: '💻',
  study: '💻',
  dining: '🍽️',
  hallway: '🚪',
  kids: '🧸',
  nursery: '🧸',
  pets: '🐾',
  other: '🏠',
};

function iconForRoom(room) {
  const rt = String(room.roomType || '').toLowerCase();
  if (ROOM_TYPE_ICONS[rt]) return ROOM_TYPE_ICONS[rt];
  const name = String(room.name || '').toLowerCase();
  for (const [k, ico] of Object.entries(ROOM_TYPE_ICONS)) {
    if (name.includes(k)) return ico;
  }
  return '🏠';
}

function avatarForRole(role, idx) {
  const pool = ['⚡', '🔥', '💧', '🌿', '🦊', '🐉', '⭐', '🧢'];
  if (role === 'admin') return '👑';
  if (role === 'child') return '⭐';
  return pool[idx % pool.length];
}

// Convert a TidyQuest effort (1..5) or customCoins into GBP pence using pencePerTqCoin
function taskCoinsToPence(task, pencePerTqCoin) {
  const baseTqCoins =
    task.customCoins != null && Number(task.customCoins) > 0
      ? Number(task.customCoins)
      : Math.max(1, Number(task.effort) || 1) * 5; // TidyQuest default: effort 1..5 -> 5..25 coins
  return Math.max(20, Math.round(baseTqCoins * pencePerTqCoin));
}

function readTidyQuestSqlite(buffer) {
  const tmpFile = path.join(os.tmpdir(), `tq-import-${crypto.randomBytes(8).toString('hex')}.db`);
  fs.writeFileSync(tmpFile, buffer);
  let tqDb;
  try {
    tqDb = new DatabaseSync(tmpFile, { readOnly: true });
    const hasTable = (name) => {
      const r = tqDb.prepare(`SELECT 1 FROM sqlite_master WHERE type='table' AND name=?`).get(name);
      return Boolean(r);
    };
    const safeAll = (name) => (hasTable(name) ? tqDb.prepare(`SELECT * FROM ${name}`).all() : []);

    return {
      users: safeAll('users'),
      rooms: safeAll('rooms'),
      tasks: safeAll('tasks'),
      completions: safeAll('task_completions'),
      rewards: safeAll('rewards'),
      rewardRedemptions: safeAll('reward_redemptions'),
      settings: safeAll('app_settings'),
    };
  } finally {
    if (tqDb) {
      try { tqDb.close(); } catch {}
    }
    try { fs.unlinkSync(tmpFile); } catch {}
  }
}

function importTidyQuestPayload(payload, currentAdminUser, options = {}) {
  const {
    pencePerTqCoin = 10, // Default: 1 TidyQuest coin = £0.10 (e.g., 10 TQ coins -> £1.00)
    defaultMemberPassword = 'housequest',
    replaceExisting = true,
  } = options;

  const tqUsers = Array.isArray(payload.users) ? payload.users : [];
  const tqRooms = Array.isArray(payload.rooms) ? payload.rooms : [];
  const tqTasks = Array.isArray(payload.tasks) ? payload.tasks : [];
  const tqCompletions = Array.isArray(payload.completions) ? payload.completions : [];
  const tqRewards = Array.isArray(payload.rewards) ? payload.rewards : [];
  const tqSettings = Array.isArray(payload.settings) ? payload.settings : [];

  if (!tqRooms.length && !tqTasks.length && !tqUsers.length) {
    throw new Error('No TidyQuest users, rooms, or tasks found in this file.');
  }

  const rate = Math.max(1, Math.min(500, Number(pencePerTqCoin) || 10));
  const defaultHash = hashPassword(defaultMemberPassword || 'housequest');

  // Preserve existing users' password hashes & vaults by username!
  const existingUsers = db.prepare('SELECT * FROM users').all();
  const existingByUsername = new Map(
    existingUsers.map(u => [String(u.username || '').toLowerCase(), u])
  );

  // Compute completion counts per TidyQuest userId for realistic XP/level carry-over
  const completionsByTqUser = new Map();
  for (const c of tqCompletions) {
    const uid = c.userId;
    if (!uid) continue;
    completionsByTqUser.set(uid, (completionsByTqUser.get(uid) || 0) + 1);
  }

  const tqUserIdToHqId = new Map();
  const tqRoomIdToHqId = new Map();
  let importedUsers = 0;
  let importedRooms = 0;
  let importedChores = 0;
  let importedTodos = 0;
  let importedRewards = 0;

  db.exec('BEGIN');
  try {
    if (replaceExisting) {
      db.prepare('DELETE FROM chores').run();
      db.prepare('DELETE FROM rooms').run();
      db.prepare('DELETE FROM todos').run();
      if (tqRewards.length > 0) {
        db.prepare('DELETE FROM shop_rewards').run();
      }
    }

    // 1. Import / merge TidyQuest users (preserving existing admin login & passwords!)
    const insertUser = db.prepare(`
      INSERT INTO users
        (username, password_hash, must_change_password, name, avatar, color, role, coins_pence, xp, level, streak_days, total_chores_done, can_login)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `);
    const updateUser = db.prepare(`
      UPDATE users
      SET name = ?, color = ?, role = ?, coins_pence = ?, xp = ?, level = ?, streak_days = ?, total_chores_done = ?
      WHERE id = ?
    `);

    tqUsers.forEach((tu, idx) => {
      const uname = String(tu.username || tu.displayName || `member${idx + 1}`)
        .trim()
        .toLowerCase()
        .replace(/[^a-z0-9._-]/g, '');
      if (!uname) return;

      const displayName = String(tu.displayName || tu.username || uname).trim().slice(0, 40);
      const role = tu.role === 'admin' ? 'admin' : tu.role === 'child' ? 'child' : 'member';
      const color = String(tu.avatarColor || '#6366f1');
      const coinsPence = Math.max(0, Math.round((Number(tu.coins) || 0) * rate));
      const compCount = completionsByTqUser.get(tu.id) || 0;
      const xp = Math.max(compCount * 35, Math.round((Number(tu.coins) || 0) * 4));
      const level = getLevelFromXp(xp);
      const streak = Math.max(0, Number(tu.currentStreak) || 0);
      const canLogin = tu.canLogIn === 0 ? 0 : 1;

      const existing = existingByUsername.get(uname);
      if (existing) {
        // Keep current admin as admin so they never lock themselves out!
        const finalRole = existing.id === currentAdminUser.id ? 'admin' : role;
        updateUser.run(
          displayName,
          color,
          finalRole,
          Math.max(existing.coins_pence, coinsPence),
          Math.max(existing.xp, xp),
          Math.max(existing.level, level),
          Math.max(existing.streak_days, streak),
          Math.max(existing.total_chores_done, compCount),
          existing.id
        );
        tqUserIdToHqId.set(tu.id, existing.id);
      } else {
        const res = insertUser.run(
          uname,
          defaultHash,
          1,
          displayName,
          avatarForRole(role, idx),
          color,
          role,
          coinsPence > 0 ? coinsPence : 240,
          xp,
          level,
          streak,
          compCount,
          canLogin
        );
        tqUserIdToHqId.set(tu.id, Number(res.lastInsertRowid));
        importedUsers++;
      }
    });

    // 2. Import TidyQuest rooms
    const insertRoom = db.prepare(`INSERT INTO rooms (name, icon, color, sort_order) VALUES (?, ?, ?, ?)`);
    for (const r of tqRooms) {
      if (r.deletedAt) continue; // skip trashed rooms
      const name = String(r.name || 'Room').trim().slice(0, 40);
      const icon = iconForRoom(r);
      const color = String(r.accentColor || r.color || '#38bdf8');
      const sortOrder = Number(r.sortOrder) || 0;
      const res = insertRoom.run(name, icon, color, sortOrder);
      tqRoomIdToHqId.set(r.id, Number(res.lastInsertRowid));
      importedRooms++;
    }

    // Ensure a fallback General room if tasks reference a missing room
    let fallbackRoomId = null;
    const ensureFallbackRoom = () => {
      if (fallbackRoomId) return fallbackRoomId;
      const res = insertRoom.run('General', '🏠', '#38bdf8', 999);
      fallbackRoomId = Number(res.lastInsertRowid);
      return fallbackRoomId;
    };

    // 3. Import TidyQuest tasks -> Chores (or One-Off Todos if onDemand / Todo room)
    const insertChore = db.prepare(`
      INSERT INTO chores (room_id, title, description, reward_pence, xp_reward, interval_hours, last_completed_at, assigned_to)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?)
    `);
    const insertTodo = db.prepare(`
      INSERT INTO todos (title, notes, category, reward_pence, xp_reward, assigned_to)
      VALUES (?, ?, ?, ?, ?, ?)
    `);

    for (const t of tqTasks) {
      if (t.deletedAt || t.isArchived) continue;
      const title = String(t.name || t.title || '').trim().slice(0, 90);
      if (!title) continue;
      const notes = String(t.notes || '').trim().slice(0, 220);
      const rewardPence = taskCoinsToPence(t, rate);
      const xpReward = Math.max(15, Math.round((Number(t.effort) || 2) * 28));
      const assignedHqId = t.assignedUserId ? (tqUserIdToHqId.get(t.assignedUserId) || null) : null;

      if (t.onDemand === 1 || Number(t.frequencyDays) <= 0) {
        insertTodo.run(title, notes, 'one_off', rewardPence, xpReward, assignedHqId);
        importedTodos++;
      } else {
        const roomId = tqRoomIdToHqId.get(t.roomId) || ensureFallbackRoom();
        const intervalHours = Math.max(1, Math.round((Number(t.frequencyDays) || 7) * 24));
        const lastDone = t.lastCompletedAt || null;
        insertChore.run(roomId, title, notes, rewardPence, xpReward, intervalHours, lastDone, assignedHqId);
        importedChores++;
      }
    }

    // 4. Import TidyQuest real-life rewards -> HouseQuest Shop Rewards
    const insertReward = db.prepare(`
      INSERT INTO shop_rewards (title, description, icon, cost_pence, is_active, created_by)
      VALUES (?, ?, ?, ?, ?, ?)
    `);
    for (const rw of tqRewards) {
      if (rw.deletedAt) continue;
      const title = String(rw.title || '').trim().slice(0, 80);
      if (!title) continue;
      const desc = String(rw.description || '').trim().slice(0, 200);
      const costPence = Math.max(50, Math.round((Number(rw.costCoins) || 50) * rate));
      const active = rw.isActive === 0 ? 0 : 1;
      const lower = title.toLowerCase();
      const icon =
        /takeaway|pizza|food|dinner|meal|eat/.test(lower) ? '🍕' :
        /day off|break|rest|chore/.test(lower) ? '🛋️' :
        /movie|film|tv|screen/.test(lower) ? '🎬' :
        /sleep|lie|bed|morning/.test(lower) ? '😴' :
        /game|gaming|play/.test(lower) ? '🎮' :
        /coffee|tea|treat|ice cream|sweet/.test(lower) ? '☕' : '🎁';
      insertReward.run(title, desc, icon, costPence, active, currentAdminUser.id);
      importedRewards++;
    }

    // 5. Carry over household name if present in TidyQuest app_settings
    const houseSetting = tqSettings.find(s => ['householdName', 'familyName', 'appName'].includes(s.key));
    if (houseSetting && houseSetting.value) {
      db.prepare(`INSERT OR REPLACE INTO settings (key, value) VALUES ('household_name', ?)`)
        .run(String(houseSetting.value).slice(0, 60));
    }

    db.exec('COMMIT');
  } catch (err) {
    db.exec('ROLLBACK');
    throw err;
  }

  return {
    imported_users: importedUsers,
    matched_users: tqUserIdToHqId.size,
    imported_rooms: importedRooms,
    imported_chores: importedChores,
    imported_todos: importedTodos,
    imported_rewards: importedRewards,
    pence_per_tq_coin: rate,
  };
}

module.exports = {
  readTidyQuestSqlite,
  importTidyQuestPayload,
};
