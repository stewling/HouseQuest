'use strict';

// ============================================================================
// Zero-Dependency RFC 8291 (aes128gcm) + RFC 8292 (VAPID ES256) Web Push
// Uses only Node.js built-in node:crypto and fetch — works with Chrome, Edge,
// Firefox, and Safari / iOS Add-to-Home-Screen PWAs.
// ============================================================================

const crypto = require('node:crypto');

function b64urlEncode(buf) {
  return Buffer.from(buf).toString('base64').replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/g, '');
}

function b64urlDecode(str) {
  const s = String(str || '').replace(/-/g, '+').replace(/_/g, '/');
  const pad = s.length % 4 === 0 ? '' : '='.repeat(4 - (s.length % 4));
  return Buffer.from(s + pad, 'base64');
}

function getOrCreateVapidKeys(db) {
  const pubRow = db.prepare(`SELECT value FROM settings WHERE key = 'vapid_public_key'`).get();
  const privRow = db.prepare(`SELECT value FROM settings WHERE key = 'vapid_private_jwk'`).get();
  if (pubRow && pubRow.value && privRow && privRow.value) {
    return {
      publicKey: pubRow.value,
      privateJwk: JSON.parse(privRow.value),
    };
  }

  const { publicKey, privateKey } = crypto.generateKeyPairSync('ec', { namedCurve: 'prime256v1' });
  const pubJwk = publicKey.export({ format: 'jwk' });
  const privJwk = privateKey.export({ format: 'jwk' });
  // Uncompressed 65-byte EC public key: 0x04 || x (32B) || y (32B)
  const rawPub = Buffer.concat([
    Buffer.from([0x04]),
    b64urlDecode(pubJwk.x),
    b64urlDecode(pubJwk.y),
  ]);
  const pubB64Url = b64urlEncode(rawPub);

  db.prepare(`INSERT OR REPLACE INTO settings (key, value) VALUES ('vapid_public_key', ?)`).run(pubB64Url);
  db.prepare(`INSERT OR REPLACE INTO settings (key, value) VALUES ('vapid_private_jwk', ?)`).run(JSON.stringify(privJwk));
  return { publicKey: pubB64Url, privateJwk: privJwk };
}

function buildVapidAuthHeader(endpoint, vapidKeys) {
  const origin = new URL(endpoint).origin;
  const header = b64urlEncode(JSON.stringify({ typ: 'JWT', alg: 'ES256' }));
  const payload = b64urlEncode(JSON.stringify({
    aud: origin,
    exp: Math.floor(Date.now() / 1000) + 12 * 3600,
    sub: 'mailto:housequest@localhost',
  }));
  const signingInput = `${header}.${payload}`;
  const keyObj = crypto.createPrivateKey({ key: vapidKeys.privateJwk, format: 'jwk' });
  const sig = crypto.sign('sha256', Buffer.from(signingInput), {
    key: keyObj,
    dsaEncoding: 'ieee-p1363',
  });
  const jwt = `${signingInput}.${b64urlEncode(sig)}`;
  return `vapid t=${jwt}, k=${vapidKeys.publicKey}`;
}

function hkdfExtract(salt, ikm) {
  return crypto.createHmac('sha256', salt).update(ikm).digest();
}

function hkdfExpand(prk, info, length) {
  const t = crypto.createHmac('sha256', prk).update(Buffer.concat([info, Buffer.from([0x01])])).digest();
  return t.subarray(0, length);
}

function encryptWebPushPayload(payloadString, p256dhB64, authB64) {
  const uaPublic = b64urlDecode(p256dhB64);
  const authSecret = b64urlDecode(authB64);
  if (uaPublic.length !== 65) throw new Error('Invalid p256dh key length');

  const ecdh = crypto.createECDH('prime256v1');
  ecdh.generateKeys();
  const asPublic = ecdh.getPublicKey(); // 65 bytes uncompressed
  const sharedSecret = ecdh.computeSecret(uaPublic);

  const prkKey = hkdfExtract(authSecret, sharedSecret);
  const keyInfo = Buffer.concat([Buffer.from('WebPush: info\0', 'utf8'), uaPublic, asPublic]);
  const ikm = hkdfExpand(prkKey, keyInfo, 32);

  const salt = crypto.randomBytes(16);
  const prk = hkdfExtract(salt, ikm);
  const cek = hkdfExpand(prk, Buffer.from('Content-Encoding: aes128gcm\0', 'utf8'), 16);
  const nonce = hkdfExpand(prk, Buffer.from('Content-Encoding: nonce\0', 'utf8'), 12);

  const plaintext = Buffer.concat([Buffer.from(payloadString, 'utf8'), Buffer.from([0x02])]);
  const cipher = crypto.createCipheriv('aes-128-gcm', cek, nonce);
  const encrypted = Buffer.concat([cipher.update(plaintext), cipher.final(), cipher.getAuthTag()]);

  const rsBuf = Buffer.alloc(4);
  rsBuf.writeUInt32BE(4096, 0);
  const header = Buffer.concat([salt, rsBuf, Buffer.from([asPublic.length]), asPublic]);
  return Buffer.concat([header, encrypted]);
}

async function sendWebPushNotification(db, subscription, payloadObj) {
  const vapid = getOrCreateVapidKeys(db);
  const bodyBuf = encryptWebPushPayload(JSON.stringify(payloadObj), subscription.p256dh, subscription.auth);
  const authHeader = buildVapidAuthHeader(subscription.endpoint, vapid);

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 8000);
  try {
    const res = await fetch(subscription.endpoint, {
      method: 'POST',
      headers: {
        Authorization: authHeader,
        'Content-Encoding': 'aes128gcm',
        'Content-Type': 'application/octet-stream',
        TTL: '86400',
        Urgency: 'normal',
      },
      body: bodyBuf,
      signal: controller.signal,
    });
    if (res.status === 404 || res.status === 410) {
      db.prepare('DELETE FROM push_subscriptions WHERE id = ?').run(subscription.id);
      return { ok: false, expired: true, status: res.status };
    }
    if (!res.ok) {
      throw new Error(`Push endpoint HTTP ${res.status}`);
    }
    return { ok: true, status: res.status };
  } finally {
    clearTimeout(timer);
  }
}

async function broadcastWebPush(db, payloadObj, { onlyUserId = null, eventKey = null } = {}) {
  const subs = onlyUserId
    ? db.prepare(`
        SELECT ps.*, u.push_prefs_json
        FROM push_subscriptions ps
        JOIN users u ON u.id = ps.user_id
        WHERE ps.user_id = ?
      `).all(onlyUserId)
    : db.prepare(`
        SELECT ps.*, u.push_prefs_json
        FROM push_subscriptions ps
        JOIN users u ON u.id = ps.user_id
      `).all();
  if (!subs.length) return { sent: 0, failed: 0 };

  let sent = 0;
  let failed = 0;
  for (const sub of subs) {
    if (eventKey && eventKey !== 'test') {
      try {
        const prefs = JSON.parse(sub.push_prefs_json || '{}');
        if (prefs && prefs[eventKey] === false) continue;
      } catch {}
    }
    try {
      const r = await sendWebPushNotification(db, sub, payloadObj);
      if (r.ok) sent += 1;
      else failed += 1;
    } catch {
      failed += 1;
    }
  }
  return { sent, failed };
}

module.exports = {
  getOrCreateVapidKeys,
  encryptWebPushPayload,
  sendWebPushNotification,
  broadcastWebPush,
};
