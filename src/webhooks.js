'use strict';

// ============================================================================
// Webhook Notification Dispatcher (Discord, ntfy, Pushover, Home Assistant / Generic)
// Fire-and-forget async alerts so core household actions are never slowed down.
// ============================================================================

function getWebhookConfig(db) {
  const get = (k, def = '') => {
    const row = db.prepare('SELECT value FROM settings WHERE key = ?').get(k);
    return row ? row.value : def;
  };
  let events = { pact_risk: true, reward_redeem: true, big_pull: true, trade_offer: true };
  try {
    const parsed = JSON.parse(get('webhook_events_json', '{}'));
    if (parsed && typeof parsed === 'object') {
      events = { ...events, ...parsed };
    }
  } catch {}
  return {
    enabled: get('webhook_enabled', '0') === '1',
    url: get('webhook_url', '').trim(),
    type: get('webhook_type', 'discord') || 'discord',
    pushover_token: get('webhook_pushover_token', '').trim(),
    pushover_user: get('webhook_pushover_user', '').trim(),
    events,
  };
}

async function sendWebhookMessage(cfg, { event = 'test', title = 'HouseQuest Alert', message = '', color = 0xf59e0b, meta = {} } = {}) {
  if (!cfg.url && cfg.type !== 'pushover') {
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
      const res = await fetch(cfg.url, {
        method: 'POST',
        headers: {
          Title: title.replace(/[^\x20-\x7E]/g, '').trim() || 'HouseQuest Alert',
          Tags: event === 'big_pull' ? 'sparkles,trophy' : event === 'pact_risk' ? 'warning' : 'house',
        },
        body: message,
        signal: controller.signal,
      });
      if (!res.ok) throw new Error(`ntfy HTTP ${res.status}`);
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
        source: 'housequest',
        event,
        title,
        message,
        timestamp: new Date().toISOString(),
        ...meta,
      }),
      signal: controller.signal,
    });
    if (!res.ok) throw new Error(`Webhook HTTP ${res.status}`);
    return { ok: true, status: res.status };
  } finally {
    clearTimeout(timer);
  }
}

function dispatchWebhookEvent(db, eventKey, payload) {
  try {
    const cfg = getWebhookConfig(db);
    if (!cfg.enabled) return;
    if (eventKey !== 'test' && !cfg.events[eventKey]) return;
    if (!cfg.url && cfg.type !== 'pushover') return;
    sendWebhookMessage(cfg, { event: eventKey, ...payload }).catch(() => {
      // Never crash or block gameplay on unreachable external webhook
    });
  } catch {
    // ignore
  }
}

module.exports = {
  getWebhookConfig,
  sendWebhookMessage,
  dispatchWebhookEvent,
};
