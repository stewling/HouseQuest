'use strict';

// ============================================================================
// Webhook Notification Dispatcher (Discord, ntfy, Pushover, Home Assistant / Generic)
// Fire-and-forget async alerts so core household actions are never slowed down.
// ============================================================================

const { computeChoreHealth, getHouseholdHolidays, todayIsoDate } = require('./economy');
const { broadcastWebPush } = require('./webpush');

function getWebhookConfig(db) {
  const get = (k, def = '') => {
    const row = db.prepare('SELECT value FROM settings WHERE key = ?').get(k);
    return row ? row.value : def;
  };
  let events = {
    pact_risk: true,
    reward_redeem: true,
    big_pull: true,
    trade_offer: true,
    task_completed: true,
    task_due_soon: true,
  };
  try {
    const parsed = JSON.parse(get('webhook_events_json', '{}'));
    if (parsed && typeof parsed === 'object') {
      events = { ...events, ...parsed };
    }
  } catch {}
  const rawThreshold = Number(get('webhook_due_soon_hp_threshold', '25'));
  const dueSoonHpThreshold = Number.isFinite(rawThreshold)
    ? Math.max(5, Math.min(60, Math.round(rawThreshold)))
    : 25;
  return {
    enabled: get('webhook_enabled', '0') === '1',
    url: get('webhook_url', '').trim(),
    type: get('webhook_type', 'discord') || 'discord',
    pushover_token: get('webhook_pushover_token', '').trim(),
    pushover_user: get('webhook_pushover_user', '').trim(),
    telegram_bot_token: get('webhook_telegram_bot_token', '').trim(),
    telegram_chat_id: get('webhook_telegram_chat_id', '').trim(),
    due_soon_hp_threshold: dueSoonHpThreshold,
    events,
  };
}

async function sendWebhookMessage(cfg, { event = 'test', title = 'HouseQuest Alert', message = '', color = 0xf59e0b, meta = {} } = {}) {
  if (!cfg.url && cfg.type !== 'pushover' && cfg.type !== 'telegram') {
    throw new Error('Webhook URL is not configured');
  }

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 8000);
  try {
    if (cfg.type === 'discord') {
      const res = await fetch(cfg.url, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          username: 'HouseQuest',
          embeds: [{ title, description: message, color, timestamp: new Date().toISOString() }],
        }),
        signal: controller.signal,
      });
      if (!res.ok) throw new Error(`Discord webhook HTTP ${res.status}`);
      return { ok: true, status: res.status };
    }

    if (cfg.type === 'ntfy') {
      const ntfyTags =
        event === 'big_pull' ? 'sparkles,trophy' :
        event === 'pact_risk' ? 'warning' :
        event === 'task_completed' ? 'white_check_mark,house' :
        event === 'task_due_soon' ? 'alarm_clock,warning' :
        'house';
      const res = await fetch(cfg.url, {
        method: 'POST',
        headers: {
          Title: title.replace(/[^\x20-\x7E]/g, '').trim() || 'HouseQuest Alert',
          Tags: ntfyTags,
        },
        body: message,
        signal: controller.signal,
      });
      if (!res.ok) throw new Error(`ntfy HTTP ${res.status}`);
      return { ok: true, status: res.status };
    }

    if (cfg.type === 'telegram') {
      if (!cfg.telegram_bot_token || !cfg.telegram_chat_id) {
        throw new Error('Telegram Bot Token and Chat ID are required');
      }
      const endpoint = `https://api.telegram.org/bot${cfg.telegram_bot_token}/sendMessage`;
      const cleanText = `${title}\n${String(message || '').replace(/\*\*/g, '')}`.trim();
      const res = await fetch(endpoint, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          chat_id: cfg.telegram_chat_id,
          text: cleanText,
          disable_web_page_preview: true,
        }),
        signal: controller.signal,
      });
      if (!res.ok) throw new Error(`Telegram API HTTP ${res.status}`);
      return { ok: true, status: res.status };
    }

    if (cfg.type === 'pushover') {
      const endpoint = cfg.url || 'https://api.pushover.net/1/messages.json';
      const res = await fetch(endpoint, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          token: cfg.pushover_token,
          user: cfg.pushover_user,
          title,
          message,
        }),
        signal: controller.signal,
      });
      if (!res.ok) throw new Error(`Pushover HTTP ${res.status}`);
      return { ok: true, status: res.status };
    }

    // Generic JSON / Home Assistant Webhook
    const res = await fetch(cfg.url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        ...meta,
        source: 'housequest',
        event,
        title,
        message,
        timestamp: new Date().toISOString(),
      }),
      signal: controller.signal,
    });
    if (!res.ok) throw new Error(`Webhook HTTP ${res.status}`);
    return { ok: true, status: res.status };
  } finally {
    clearTimeout(timer);
  }
}

function dispatchWebhookEvent(db, eventKey, payload, { onlyUserId = null } = {}) {
  try {
    const cfg = getWebhookConfig(db);
    const eventAllowed = eventKey === 'test' || cfg.events[eventKey] !== false;

    // Fan out to Native PWA Web Push subscribers independently of external webhook URL
    if (eventAllowed) {
      const plainBody = String(payload?.message || '').replace(/\*\*/g, '');
      broadcastWebPush(db, {
        title: payload?.title || 'HouseQuest Alert',
        body: plainBody,
        tag: `housequest-${eventKey}`,
        url: '/',
      }, { onlyUserId, eventKey }).catch(() => {});
    }

    if (!cfg.enabled || !eventAllowed) return;
    if (!cfg.url && cfg.type !== 'pushover' && cfg.type !== 'telegram') return;
    sendWebhookMessage(cfg, { event: eventKey, ...payload }).catch(() => {
      // Never crash or block gameplay on unreachable external webhook
    });
  } catch {
    // ignore
  }
}

function formatHoursRemaining(hours) {
  if (!Number.isFinite(hours) || hours <= 0) return 'overdue';
  if (hours < 1) return `${Math.max(1, Math.round(hours * 60))}m left`;
  if (hours < 24) return `${Math.round(hours)}h left`;
  const days = Math.round(hours / 24);
  return `${days}d left`;
}

async function checkDueSoonAlerts(db, { force = false } = {}) {
  const cfg = getWebhookConfig(db);
  const pushCount = db.prepare('SELECT COUNT(*) AS cnt FROM push_subscriptions').get()?.cnt || 0;
  const webhookReady = cfg.enabled && (cfg.url || cfg.type === 'pushover' || cfg.type === 'telegram');

  if (!webhookReady && pushCount === 0) {
    return { checked: false, sent: false, reason: 'No webhooks or PWA push devices enabled', due_count: 0, alerted_count: 0, items: [] };
  }
  if (!force && !cfg.events.task_due_soon) {
    return { checked: false, sent: false, reason: 'Task Due Soon alerts are disabled', due_count: 0, alerted_count: 0, items: [] };
  }

  const nowMs = Date.now();
  const today = todayIsoDate();
  const tomorrow = new Date(nowMs + 86400000).toISOString().slice(0, 10);
  const householdHolidays = getHouseholdHolidays(db);
  const holidayActiveNow = householdHolidays.some(h => h.start_date <= today && h.end_date >= today);

  if (holidayActiveNow) {
    return { checked: true, sent: false, reason: 'Paused during Whole-Household Holiday Mode', due_count: 0, alerted_count: 0, items: [] };
  }

  const threshold = cfg.due_soon_hp_threshold;
  let sentMap = {};
  try {
    const row = db.prepare(`SELECT value FROM settings WHERE key = 'webhook_due_sent_json'`).get();
    if (row && row.value) {
      const parsed = JSON.parse(row.value);
      if (parsed && typeof parsed === 'object') sentMap = parsed;
    }
  } catch {}

  const dueChores = [];
  const chores = db.prepare(`
    SELECT c.*, r.name AS room_name, r.icon AS room_icon
    FROM chores c
    JOIN rooms r ON r.id = c.room_id
    ORDER BY c.id ASC
  `).all();

  const activeKeys = new Set();

  for (const ch of chores) {
    const health = computeChoreHealth(ch, nowMs, householdHolidays);
    if (health.paused) continue;
    const key = `chore:${ch.id}`;
    if (health.hp <= threshold) {
      activeKeys.add(key);
      const cycleMarker = ch.last_completed_at || 'never';
      const prev = sentMap[key];
      const alreadyAlertedRecently =
        prev &&
        prev.cycle === cycleMarker &&
        nowMs - Number(prev.sent_at || 0) < 23 * 3600 * 1000;

      const interval = Math.max(1, ch.interval_hours || 24);
      const hoursLeft = Math.max(0, interval - (health.hours_elapsed || 0));
      const item = {
        kind: 'chore',
        key,
        cycle: cycleMarker,
        id: ch.id,
        title: ch.title,
        room: ch.room_name,
        room_icon: ch.room_icon || '🏠',
        hp: health.hp,
        status: health.status,
        hours_left: Number(hoursLeft.toFixed(1)),
        time_label: health.hp <= 0 ? 'overdue' : formatHoursRemaining(hoursLeft),
        rescue_bonus: Boolean(health.rescue_bonus),
        should_alert: force || !alreadyAlertedRecently,
      };
      dueChores.push(item);
    }
  }

  // Also check incomplete To-Dos / Quests with due_date <= tomorrow
  const dueTodos = [];
  const todos = db.prepare(`
    SELECT * FROM todos
    WHERE completed_at IS NULL
      AND due_date IS NOT NULL
      AND due_date != ''
      AND due_date <= ?
    ORDER BY due_date ASC, id ASC
  `).all(tomorrow);

  for (const t of todos) {
    const key = `todo:${t.id}`;
    activeKeys.add(key);
    const prev = sentMap[key];
    const alreadyAlertedToday = prev && prev.due_date === t.due_date && prev.sent_day === today;
    const dueLabel =
      t.due_date < today ? `overdue (was due ${t.due_date})` :
      t.due_date === today ? 'due today' :
      'due tomorrow';
    dueTodos.push({
      kind: 'todo',
      key,
      id: t.id,
      title: t.title,
      category: t.category,
      due_date: t.due_date,
      time_label: dueLabel,
      should_alert: force || !alreadyAlertedToday,
    });
  }

  // Prune stale sentMap entries for tasks that recovered or were completed
  let mapChanged = false;
  for (const k of Object.keys(sentMap)) {
    if (!activeKeys.has(k)) {
      delete sentMap[k];
      mapChanged = true;
    }
  }

  const allDue = [...dueChores, ...dueTodos];
  const toAlert = allDue.filter(i => i.should_alert);

  if (toAlert.length === 0) {
    if (mapChanged) {
      db.prepare(`INSERT OR REPLACE INTO settings (key, value) VALUES ('webhook_due_sent_json', ?)`).run(JSON.stringify(sentMap));
    }
    return {
      checked: true,
      sent: false,
      reason: allDue.length ? `All ${allDue.length} due-soon task(s) were already alerted recently` : 'No tasks due soon right now',
      due_count: allDue.length,
      alerted_count: 0,
      items: allDue,
    };
  }

  // Sort chores by lowest HP first, then due-date quests
  toAlert.sort((a, b) => {
    if (a.kind === 'chore' && b.kind === 'chore') return a.hp - b.hp;
    if (a.kind === 'chore') return -1;
    if (b.kind === 'chore') return 1;
    return String(a.due_date).localeCompare(String(b.due_date));
  });

  let title;
  let message;
  const hasCritical = toAlert.some(i => (i.kind === 'chore' && i.hp <= 25) || (i.kind === 'todo' && i.due_date <= today));

  if (toAlert.length === 1) {
    const it = toAlert[0];
    if (it.kind === 'chore') {
      title = `⏰ Chore Due Soon: ${it.title}`;
      message = `${it.room_icon} **${it.room}** — **${it.title}** is down to **${it.hp}% HP** (${it.time_label})${it.rescue_bonus ? ' • 🛡️ +15% Rescue Bonus active!' : ''}`;
    } else {
      title = `⏰ Quest Due Soon: ${it.title}`;
      message = `📋 **${it.title}** is **${it.time_label}**!`;
    }
  } else {
    title = `⏰ ${toAlert.length} HouseQuest Tasks Due Soon`;
    const lines = toAlert.slice(0, 10).map(it => {
      if (it.kind === 'chore') {
        return `• ${it.room_icon} **${it.title}** (${it.room}) — **${it.hp}% HP** (${it.time_label})${it.rescue_bonus ? ' 🛡️' : ''}`;
      }
      return `• 📋 **${it.title}** — ${it.time_label}`;
    });
    if (toAlert.length > 10) {
      lines.push(`• …and ${toAlert.length - 10} more`);
    }
    message = lines.join('\n');
  }

  if (webhookReady) {
    await sendWebhookMessage(cfg, {
      event: 'task_due_soon',
      title,
      message,
      color: hasCritical ? 0xef4444 : 0xf59e0b,
      meta: {
        threshold_hp: threshold,
        count: toAlert.length,
        items: toAlert.map(({ key, cycle, should_alert, ...rest }) => rest),
      },
    });
  }
  if (pushCount > 0) {
    await broadcastWebPush(db, {
      title,
      body: message.replace(/\*\*/g, ''),
      tag: 'housequest-due-soon',
      url: '/',
    }, { eventKey: 'task_due_soon' });
  }

  for (const it of toAlert) {
    if (it.kind === 'chore') {
      sentMap[it.key] = { cycle: it.cycle, sent_at: nowMs };
    } else {
      sentMap[it.key] = { due_date: it.due_date, sent_day: today, sent_at: nowMs };
    }
  }
  db.prepare(`INSERT OR REPLACE INTO settings (key, value) VALUES ('webhook_due_sent_json', ?)`).run(JSON.stringify(sentMap));

  return {
    checked: true,
    sent: true,
    reason: `Sent due-soon alert for ${toAlert.length} task(s)`,
    due_count: allDue.length,
    alerted_count: toAlert.length,
    items: toAlert,
  };
}

module.exports = {
  getWebhookConfig,
  sendWebhookMessage,
  dispatchWebhookEvent,
  checkDueSoonAlerts,
};
