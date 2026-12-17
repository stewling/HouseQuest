'use strict';

// ============================================================================
// HouseQuest Virtual Casino Engine (8 Games — Strictly House-Edged!)
// Zero external dependencies. All outcomes rolled server-side with node:crypto.
// Designed so the House always wins over time (~82%–92% RTP), protecting the
// household chore economy from coin inflation.
// ============================================================================

const crypto = require('node:crypto');
const { formatGbp, todayIsoDate } = require('./economy');
const { dispatchWebhookEvent } = require('./webhooks');

const EDGE_PROFILES = {
  standard: { id: 'standard', label: 'Standard', edge: 0.08, rtpScale: 0.92, bjRake: 0.03 },
  casino:   { id: 'casino',   label: 'Balanced', edge: 0.12, rtpScale: 0.88, bjRake: 0.06 },
  brutal:   { id: 'brutal',   label: 'Tough', edge: 0.18, rtpScale: 0.82, bjRake: 0.10 },
};

const RED_NUMBERS = new Set([1, 3, 5, 7, 9, 12, 14, 16, 18, 19, 21, 23, 25, 27, 30, 32, 34, 36]);
const SUITS = ['♠', '♥', '♦', '♣'];
const RANKS = ['A', '2', '3', '4', '5', '6', '7', '8', '9', '10', 'J', 'Q', 'K'];

function getCasinoConfig(db) {
  const get = (k, def = '') => {
    const row = db.prepare('SELECT value FROM settings WHERE key = ?').get(k);
    return row ? row.value : def;
  };
  const edgeMode = EDGE_PROFILES[get('casino_edge_mode', 'casino')] ? get('casino_edge_mode', 'casino') : 'casino';
  const maxBet = Math.max(50, Math.min(10000, Math.round(Number(get('casino_max_bet_pence', '500')) || 500)));
  const dailyLimit = Math.max(0, Math.min(100000, Math.round(Number(get('casino_daily_limit_pence', '2500')) || 0)));
  return {
    enabled: get('casino_enabled', '1') !== '0',
    edge_mode: edgeMode,
    edge_profile: EDGE_PROFILES[edgeMode],
    max_bet_pence: maxBet,
    daily_limit_pence: dailyLimit,
  };
}

function getTodayWageredPence(db, userId) {
  const today = todayIsoDate();
  const row = db.prepare(`
    SELECT COALESCE(SUM(stake_pence), 0) AS total
    FROM casino_history
    WHERE user_id = ? AND substr(created_at, 1, 10) = ?
  `).get(userId, today);
  const activeRow = db.prepare(`
    SELECT COALESCE(SUM(stake_pence), 0) AS total
    FROM casino_sessions
    WHERE user_id = ? AND status = 'active' AND substr(created_at, 1, 10) = ?
  `).get(userId, today);
  return (row?.total || 0) + (activeRow?.total || 0);
}

function getUserCasinoStats(db, userId) {
  const row = db.prepare(`
    SELECT COUNT(*) AS plays,
           COALESCE(SUM(stake_pence), 0) AS wagered_pence,
           COALESCE(SUM(payout_pence), 0) AS won_pence,
           COALESCE(MAX(payout_pence), 0) AS biggest_win_pence
    FROM casino_history
    WHERE user_id = ?
  `).get(userId);
  return {
    plays: row?.plays || 0,
    wagered_pence: row?.wagered_pence || 0,
    won_pence: row?.won_pence || 0,
    net_pnl_pence: (row?.won_pence || 0) - (row?.wagered_pence || 0),
    biggest_win_pence: row?.biggest_win_pence || 0,
    today_wagered_pence: getTodayWageredPence(db, userId),
  };
}

// Bounded in-memory Play 4 Fun sessions (completely isolated from SQLite casino_sessions & balances!)
const funSessions = new Map();
const MAX_FUN_SESSIONS = 2000;

function funKey(householdSlug, userId, game) {
  return `${householdSlug || 'default'}:${userId}:${game}`;
}

function setFunSession(key, val) {
  if (funSessions.size >= MAX_FUN_SESSIONS && !funSessions.has(key)) {
    const oldest = funSessions.keys().next().value;
    if (oldest !== undefined) funSessions.delete(oldest);
  }
  funSessions.set(key, val);
}

function validateFunStake(stakePenceRaw, cfg) {
  const stake = Math.round(Number(stakePenceRaw) || 0);
  if (stake < 10) return { error: 'Minimum stake is £0.10 (10p)' };
  if (stake > cfg.max_bet_pence) {
    return { error: `Max stake is capped at ${formatGbp(cfg.max_bet_pence)}` };
  }
  return { ok: true, stake };
}

function buildFunOutcome(stake, payout) {
  const safePayout = Math.max(0, Math.round(Number(payout) || 0));
  const mult = stake > 0 ? Number((safePayout / stake).toFixed(2)) : 0;
  return {
    fun_mode: true,
    stake_pence: stake,
    payout_pence: safePayout,
    net_pence: safePayout - stake,
    multiplier: mult,
  };
}

function validateAndDebitStake(db, user, stakePenceRaw, cfg) {
  const stake = Math.round(Number(stakePenceRaw) || 0);
  if (stake < 10) return { error: 'Minimum bet is £0.10 (10p)' };
  if (stake > cfg.max_bet_pence) {
    return { error: `Max bet is capped at ${formatGbp(cfg.max_bet_pence)} (configurable in Admin Studio)` };
  }
  const freshUser = db.prepare('SELECT * FROM users WHERE id = ?').get(user.id);
  if (!freshUser || freshUser.coins_pence < stake) {
    return { error: `Not enough coins! Need ${formatGbp(stake)}, you have ${formatGbp(freshUser?.coins_pence || 0)}.` };
  }
  if (cfg.daily_limit_pence > 0) {
    const todayWagered = getTodayWageredPence(db, user.id);
    if (todayWagered + stake > cfg.daily_limit_pence) {
      const rem = Math.max(0, cfg.daily_limit_pence - todayWagered);
      return { error: `Daily casino wager limit reached (${formatGbp(cfg.daily_limit_pence)}/day • ${formatGbp(rem)} remaining today).` };
    }
  }
  db.prepare('UPDATE users SET coins_pence = coins_pence - ? WHERE id = ?').run(stake, user.id);
  return { ok: true, stake };
}

function settleCasinoOutcome(db, user, { game, stake, payout, summary, logActivity }) {
  const safePayout = Math.max(0, Math.round(Number(payout) || 0));
  if (safePayout > 0) {
    db.prepare('UPDATE users SET coins_pence = coins_pence + ? WHERE id = ?').run(safePayout, user.id);
  }
  const mult = stake > 0 ? Number((safePayout / stake).toFixed(2)) : 0;
  db.prepare(`
    INSERT INTO casino_history (user_id, game, stake_pence, payout_pence, multiplier, summary)
    VALUES (?, ?, ?, ?, ?, ?)
  `).run(user.id, game, stake, safePayout, mult, summary);

  // Log notable wins (or big plays >= £2) to the Household Activity Log without spamming 10p losses
  const net = safePayout - stake;
  if (safePayout >= 200 || mult >= 3.0 || stake >= 200) {
    logActivity(user.id, 'casino', summary, net, { game, stake_pence: stake, payout_pence: safePayout, multiplier: mult });
  }
  if (safePayout >= 1000) {
    dispatchWebhookEvent(db, 'big_pull', {
      title: `🎰 Big Casino Win by ${user.name}!`,
      message: `${user.avatar || '⚡'} ${summary}`,
      color: 0xf59e0b,
    });
  }
  const updatedUser = db.prepare('SELECT * FROM users WHERE id = ?').get(user.id);
  return {
    stake_pence: stake,
    payout_pence: safePayout,
    net_pence: net,
    multiplier: mult,
    coins_pence: updatedUser.coins_pence,
    stats: getUserCasinoStats(db, user.id),
  };
}

// ============================================================================
// GAME 1: 3-REEL SLOT MACHINE (~82%–92% RTP)
// ============================================================================
const SLOT_SYMBOLS = [
  { id: 'lemon',  icon: '🍋', weight: 28, tripleMult: 1.7 },
  { id: 'cherry', icon: '🍒', weight: 26, tripleMult: 1.9 },
  { id: 'broom',  icon: '🧹', weight: 19, tripleMult: 2.8 },
  { id: 'bell',   icon: '🔔', weight: 13, tripleMult: 4.0 },
  { id: 'gem',    icon: '💎', weight: 8,  tripleMult: 7.0 },
  { id: 'crown',  icon: '👑', weight: 4,  tripleMult: 14.0 },
  { id: 'seven',  icon: '7️⃣', weight: 2,  tripleMult: 30.0 },
];
const SLOT_TOTAL_W = SLOT_SYMBOLS.reduce((s, x) => s + x.weight, 0);

function pickSlotSymbol() {
  let r = crypto.randomInt(0, SLOT_TOTAL_W);
  for (const sym of SLOT_SYMBOLS) {
    r -= sym.weight;
    if (r < 0) return sym;
  }
  return SLOT_SYMBOLS[0];
}

function playSlots(stake, cfg) {
  // Roll outcome from strictly calibrated house-edged distribution so exact RTP matches cfg.edge_profile.rtpScale
  const p = cfg.edge_profile.rtpScale; // 0.92 | 0.88 | 0.82
  const r = crypto.randomInt(0, 10000) / 100; // 0.00..99.99

  let reels;
  let mult = 0;
  let label = 'No Match';

  // Exact EV check for p=0.88:
  // 0.35% * 25 = 0.0875 | 0.9% * 10 = 0.09 | 2.0% * 5 = 0.10 | 4.5% * 3 = 0.135
  // 8.5% * 2 = 0.17 | 13% * 1.4 = 0.182 | 19% * 0.6 = 0.114 => Total EV ≈ 0.8785 (87.9% RTP!)
  const scale = p / 0.88;
  const tSeven = 0.35 * scale;
  const tCrown = tSeven + 0.90 * scale;
  const tGem   = tCrown + 2.00 * scale;
  const tBell  = tGem   + 4.50 * scale;
  const tBroom = tBell  + 8.50 * scale;
  const tFruit = tBroom + 13.0 * scale;
  const tPair  = tFruit + 19.0 * scale;

  if (r < tSeven) {
    reels = ['7️⃣', '7️⃣', '7️⃣']; mult = 25; label = 'JACKPOT 777!';
  } else if (r < tCrown) {
    reels = ['👑', '👑', '👑']; mult = 10; label = 'Triple Crowns!';
  } else if (r < tGem) {
    reels = ['💎', '💎', '💎']; mult = 5; label = 'Triple Diamonds!';
  } else if (r < tBell) {
    reels = ['🔔', '🔔', '🔔']; mult = 3; label = 'Triple Bells!';
  } else if (r < tBroom) {
    reels = ['🧹', '🧹', '🧹']; mult = 2; label = 'Clean Sweep!';
  } else if (r < tFruit) {
    const f = crypto.randomInt(0, 2) === 0 ? '🍒' : '🍋';
    reels = [f, f, f]; mult = 1.4; label = 'Triple Fruit!';
  } else if (r < tPair) {
    const hi = ['💎', '👑', '🔔'][crypto.randomInt(0, 3)];
    const other = ['🍋', '🍒', '🧹'][crypto.randomInt(0, 3)];
    reels = [hi, hi, other];
    if (crypto.randomInt(0, 2) === 0) reels = [other, hi, hi];
    mult = 0.6; label = 'Pair Consolation (0.6×)';
  } else {
    // Guaranteed non-winning 3 reels
    const pool = ['🍋', '🍒', '🧹', '🔔', '💎', '👑', '7️⃣'];
    let a, b, c;
    do {
      a = pool[crypto.randomInt(0, 5)];
      b = pool[crypto.randomInt(0, 6)];
      c = pool[crypto.randomInt(0, 7)];
    } while ((a === b && b === c) || (a === b && ['💎', '👑', '🔔'].includes(a)) || (b === c && ['💎', '👑', '🔔'].includes(b)));
    reels = [a, b, c];
    mult = 0;
    label = 'No Match';
  }

  const payout = Math.round(stake * mult);
  return { reels, mult, label, payout };
}

// ============================================================================
// GAME 2: ROULETTE (Double-Zero 38 pockets / Triple-Zero 39 in Brutal mode)
// ============================================================================
function playRoulette(stake, betType, betNumber, cfg) {
  const pocketCount = cfg.edge_mode === 'brutal' ? 39 : 38; // 0..36, 37='00', 38='000'
  const rawPocket = crypto.randomInt(0, pocketCount);
  const pocketLabel = rawPocket === 37 ? '00' : rawPocket === 38 ? '000' : String(rawPocket);
  const isZero = rawPocket === 0 || rawPocket >= 37;
  const color = isZero ? 'green' : RED_NUMBERS.has(rawPocket) ? 'red' : 'black';

  let won = false;
  let mult = 0;
  let betDesc = betType;

  if (betType === 'red') { won = color === 'red'; mult = 2; betDesc = 'Red'; }
  else if (betType === 'black') { won = color === 'black'; mult = 2; betDesc = 'Black'; }
  else if (betType === 'even') { won = !isZero && rawPocket % 2 === 0; mult = 2; betDesc = 'Even'; }
  else if (betType === 'odd') { won = !isZero && rawPocket % 2 === 1; mult = 2; betDesc = 'Odd'; }
  else if (betType === 'low') { won = !isZero && rawPocket >= 1 && rawPocket <= 18; mult = 2; betDesc = '1–18'; }
  else if (betType === 'high') { won = !isZero && rawPocket >= 19 && rawPocket <= 36; mult = 2; betDesc = '19–36'; }
  else if (betType === 'dozen1') { won = !isZero && rawPocket >= 1 && rawPocket <= 12; mult = 3; betDesc = '1st 12'; }
  else if (betType === 'dozen2') { won = !isZero && rawPocket >= 13 && rawPocket <= 24; mult = 3; betDesc = '2nd 12'; }
  else if (betType === 'dozen3') { won = !isZero && rawPocket >= 25 && rawPocket <= 36; mult = 3; betDesc = '3rd 12'; }
  else if (betType === 'straight') {
    const n = Math.max(0, Math.min(36, Math.round(Number(betNumber) || 0)));
    won = !isZero && rawPocket === n || (n === 0 && rawPocket === 0);
    mult = 35; // 35× total return (vs 38 pockets = 92.1% RTP!)
    betDesc = `#${n}`;
  }

  // Apply subtle table rake on brutal/casino modes if needed (double-zero already has 5.26% edge; add 3% rake on casino -> ~91.8% RTP)
  const rake = cfg.edge_mode === 'casino' ? 0.96 : cfg.edge_mode === 'brutal' ? 0.94 : 1.0;
  const payout = won ? Math.max(stake, Math.round(stake * mult * rake)) : 0;

  return { pocket: pocketLabel, color, won, mult: won ? Number((payout / stake).toFixed(2)) : 0, payout, bet_desc: betDesc };
}

// ============================================================================
// GAME 3: PLINKO (8 / 12 Rows, Low / Medium / High Risk — ~88%–91% RTP)
// ============================================================================
const PLINKO_TABLES = {
  8: {
    low:    [4.5, 2.0, 1.1, 0.8, 0.45, 0.8, 1.1, 2.0, 4.5],
    medium: [10.0, 2.8, 1.2, 0.6, 0.30, 0.6, 1.2, 2.8, 10.0],
    high:   [22.0, 3.6, 1.3, 0.3, 0.15, 0.3, 1.3, 3.6, 22.0],
  },
  12: {
    low:    [8.0, 3.0, 1.5, 1.1, 0.9, 0.7, 0.40, 0.7, 0.9, 1.1, 1.5, 3.0, 8.0],
    medium: [20.0, 5.5, 2.2, 1.2, 0.7, 0.45, 0.25, 0.45, 0.7, 1.2, 2.2, 5.5, 20.0],
    high:   [45.0, 10.0, 3.2, 1.3, 0.5, 0.25, 0.10, 0.25, 0.5, 1.3, 3.2, 10.0, 45.0],
  },
};

function playPlinko(stake, rowsRaw, riskRaw, cfg) {
  const rows = Number(rowsRaw) === 12 ? 12 : 8;
  const risk = ['low', 'medium', 'high'].includes(riskRaw) ? riskRaw : 'medium';
  const baseTable = PLINKO_TABLES[rows][risk];
  // Scale multipliers by edge profile (~88% RTP on casino, ~92% on standard, ~82% on brutal)
  const scale = cfg.edge_profile.rtpScale / 0.90;
  const table = baseTable.map(m => Number(Math.max(0.1, m * scale).toFixed(2)));

  const path = [];
  let rights = 0;
  for (let i = 0; i < rows; i++) {
    const step = crypto.randomInt(0, 2); // 0 = left, 1 = right
    path.push(step);
    rights += step;
  }
  const mult = table[rights];
  const payout = Math.round(stake * mult);
  return { rows, risk, path, slot_index: rights, mult, payout, table };
}

// ============================================================================
// GAME 4: INSTANT SCRATCH CARDS (£0.50 / £1.00 / £2.00 — ~87% RTP)
// ============================================================================
const SCRATCH_TIERS = {
  bronze: { id: 'bronze', name: 'Bronze Ticket', price_pence: 50, icon: '🥉' },
  silver: { id: 'silver', name: 'Silver Ticket', price_pence: 100, icon: '🥈' },
  gold:   { id: 'gold',   name: 'Gold Ticket',   price_pence: 200, icon: '🥇' },
};

function playScratchCard(tierId, cfg) {
  const tier = SCRATCH_TIERS[tierId] || SCRATCH_TIERS.bronze;
  const scale = cfg.edge_profile.rtpScale / 0.88;
  const r = crypto.randomInt(0, 10000) / 100;

  let winSym = null;
  let mult = 0;
  // EV at scale=1: 0.4%*18 + 1.5%*7 + 4%*3.5 + 11%*2 + 24%*1.25 = 0.072+0.105+0.14+0.22+0.30 = 0.837 (~84–88% RTP!)
  if (r < 0.4 * scale) { winSym = '👑'; mult = 18; }
  else if (r < 1.9 * scale) { winSym = '💎'; mult = 7; }
  else if (r < 5.9 * scale) { winSym = '💰'; mult = 3.5; }
  else if (r < 16.9 * scale) { winSym = '🍀'; mult = 2.0; }
  else if (r < 40.9 * scale) { winSym = '⭐'; mult = 1.25; }

  const pool = ['⭐', '🍀', '💰', '💎', '👑', '🍒', '🔔'];
  let panels = [];
  if (winSym) {
    panels = [winSym, winSym, winSym];
    const others = pool.filter(s => s !== winSym);
    const counts = {};
    while (panels.length < 6) {
      const pick = others[crypto.randomInt(0, others.length)];
      if ((counts[pick] || 0) < 2) {
        panels.push(pick);
        counts[pick] = (counts[pick] || 0) + 1;
      }
    }
  } else {
    const counts = {};
    while (panels.length < 6) {
      const pick = pool[crypto.randomInt(0, pool.length)];
      if ((counts[pick] || 0) < 2) {
        panels.push(pick);
        counts[pick] = (counts[pick] || 0) + 1;
      }
    }
  }
  // Fisher-Yates shuffle
  for (let i = panels.length - 1; i > 0; i--) {
    const j = crypto.randomInt(0, i + 1);
    [panels[i], panels[j]] = [panels[j], panels[i]];
  }

  const payout = Math.round(tier.price_pence * mult);
  return { tier, panels, win_symbol: winSym, mult, payout };
}

// ============================================================================
// GAME 5: BLACKJACK (21) — Dealer hits soft 17, 6:5 BJ + house rake
// ============================================================================
function drawCard() {
  const rank = RANKS[crypto.randomInt(0, RANKS.length)];
  const suit = SUITS[crypto.randomInt(0, SUITS.length)];
  return { rank, suit };
}

function handTotal(cards) {
  let total = 0;
  let aces = 0;
  for (const c of cards) {
    if (c.rank === 'A') { aces += 1; total += 11; }
    else if (['K', 'Q', 'J'].includes(c.rank)) total += 10;
    else total += Number(c.rank);
  }
  while (total > 21 && aces > 0) {
    total -= 10;
    aces -= 1;
  }
  const soft = aces > 0 && total <= 21;
  return { total, soft };
}

function resolveBlackjackHand(state, cfg) {
  const player = handTotal(state.player);
  const dealer = handTotal(state.dealer);
  const stake = state.stake;
  const rake = 1 - (cfg.edge_profile.bjRake || 0.06);

  if (player.total > 21) {
    return { result: 'bust', label: 'Busted!', payout: 0 };
  }
  const playerBj = state.player.length === 2 && player.total === 21;
  const dealerBj = state.dealer.length === 2 && dealer.total === 21;
  if (playerBj && !dealerBj) {
    return { result: 'blackjack', label: '🃏 BLACKJACK! (6:5)', payout: Math.round(stake * 2.2 * rake) };
  }
  if (dealerBj && !playerBj) {
    return { result: 'dealer_bj', label: 'Dealer Blackjack!', payout: 0 };
  }
  if (dealer.total > 21) {
    return { result: 'win', label: 'Dealer busted! You win!', payout: Math.round(stake * 2 * rake) };
  }
  if (player.total > dealer.total) {
    return { result: 'win', label: `You win (${player.total} vs ${dealer.total})!`, payout: Math.round(stake * 2 * rake) };
  }
  if (player.total === dealer.total) {
    return { result: 'push', label: `Push (${player.total}) — Stake returned`, payout: stake };
  }
  return { result: 'lose', label: `Dealer wins (${dealer.total} vs ${player.total})`, payout: 0 };
}

// ============================================================================
// GAME 6: MINES (5x5 Grid — Combinatorial Fair Mult × House Edge)
// ============================================================================
function calcMinesMultiplier(mineCount, safeRevealed, cfg) {
  if (safeRevealed <= 0) return 1.0;
  let fairMult = 1.0;
  for (let i = 0; i < safeRevealed; i++) {
    fairMult *= (25 - i) / (25 - mineCount - i);
  }
  const edged = fairMult * cfg.edge_profile.rtpScale;
  return Number(Math.max(1.01, edged).toFixed(2));
}

// ============================================================================
// GAME 7: HI-LO STREAK
// ============================================================================
function cardRankVal(rank) {
  return RANKS.indexOf(rank) + 1; // A=1 .. K=13
}

function calcHiLoStepMult(curVal, direction, cfg) {
  // Ties lose in casino mode -> crisp house edge
  const winningRanks = direction === 'high' ? (13 - curVal) : (curVal - 1);
  if (winningRanks <= 0) return null;
  const fair = 13 / winningRanks;
  return Number(Math.max(1.05, fair * cfg.edge_profile.rtpScale).toFixed(2));
}

// ============================================================================
// ROUTE HANDLER
// ============================================================================
async function handleCasinoApi(req, res, urlObj, ctx) {
  const { db, authUser, isAdmin, isShared, householdSlug, json, readJsonBody, logActivity } = ctx;
  const { pathname } = urlObj;
  const method = req.method;
  const hhSlug = householdSlug || 'default';

  if (!pathname.startsWith('/api/casino') && pathname !== '/api/admin/casino-settings') {
    return false;
  }

  // Admin Casino Settings
  if (method === 'PATCH' && pathname === '/api/admin/casino-settings') {
    if (!isAdmin) return json(res, 403, { error: 'Admin only' });
    const body = await readJsonBody(req);
    const set = (k, v) => db.prepare('INSERT OR REPLACE INTO settings (key, value) VALUES (?, ?)').run(k, String(v));
    if (typeof body.casino_enabled === 'boolean') set('casino_enabled', body.casino_enabled ? '1' : '0');
    if (body.casino_edge_mode && EDGE_PROFILES[body.casino_edge_mode]) set('casino_edge_mode', body.casino_edge_mode);
    if (body.casino_max_bet_pence !== undefined) {
      const mb = Math.max(50, Math.min(10000, Math.round(Number(body.casino_max_bet_pence) || 500)));
      set('casino_max_bet_pence', mb);
    }
    if (body.casino_daily_limit_pence !== undefined) {
      const dl = Math.max(0, Math.min(100000, Math.round(Number(body.casino_daily_limit_pence) || 0)));
      set('casino_daily_limit_pence', dl);
    }
    return json(res, 200, { ok: true, config: getCasinoConfig(db) });
  }

  const cfg = getCasinoConfig(db);
  if (!cfg.enabled) {
    return json(res, 403, { error: 'Casino is disabled for this household' });
  }
  if (isShared) {
    return json(res, 403, { error: 'Sign into your personal account to play Casino games!' });
  }

  // GET /api/casino/state
  if (method === 'GET' && pathname === '/api/casino/state') {
    const activeRows = db.prepare(`SELECT * FROM casino_sessions WHERE user_id = ? AND status = 'active'`).all(authUser.id);
    const activeSessions = {};
    for (const r of activeRows) {
      try {
        const st = JSON.parse(r.state_json || '{}');
        // Never leak hidden mines or hidden dealer hole card or un-crashed crash_point!
        if (r.game === 'blackjack') {
          activeSessions.blackjack = {
            id: r.id,
            stake_pence: r.stake_pence,
            player: st.player,
            dealer_visible: [st.dealer[0], { rank: '?', suit: '?' }],
            player_total: handTotal(st.player).total,
            can_double: st.player.length === 2,
          };
        } else if (r.game === 'mines') {
          activeSessions.mines = {
            id: r.id,
            stake_pence: r.stake_pence,
            mine_count: st.mine_count,
            revealed: st.revealed,
            current_mult: calcMinesMultiplier(st.mine_count, st.revealed.length, cfg),
            next_mult: calcMinesMultiplier(st.mine_count, st.revealed.length + 1, cfg),
            cashout_pence: st.revealed.length ? Math.round(r.stake_pence * calcMinesMultiplier(st.mine_count, st.revealed.length, cfg)) : 0,
          };
        } else if (r.game === 'hilo') {
          const curVal = cardRankVal(st.current_card.rank);
          activeSessions.hilo = {
            id: r.id,
            stake_pence: r.stake_pence,
            current_card: st.current_card,
            history: st.history,
            streak: st.streak,
            current_mult: st.current_mult,
            cashout_pence: st.streak > 0 ? Math.round(r.stake_pence * st.current_mult) : 0,
            high_mult: calcHiLoStepMult(curVal, 'high', cfg),
            low_mult: calcHiLoStepMult(curVal, 'low', cfg),
          };
        }
      } catch {}
    }

    const recent = db.prepare(`
      SELECT id, game, stake_pence, payout_pence, multiplier, summary, created_at
      FROM casino_history
      WHERE user_id = ?
      ORDER BY id DESC
      LIMIT 15
    `).all(authUser.id);

    const freshUser = db.prepare('SELECT coins_pence FROM users WHERE id = ?').get(authUser.id);

    // Also include active in-memory Play 4 Fun sessions (never leaks hidden mines or dealer hole card)
    const funSessionsOut = {};
    const bjFun = funSessions.get(funKey(hhSlug, authUser.id, 'blackjack'));
    if (bjFun) {
      funSessionsOut.blackjack = {
        fun_mode: true,
        stake_pence: bjFun.stake,
        player: bjFun.player,
        dealer_visible: [bjFun.dealer[0], { rank: '?', suit: '?' }],
        player_total: handTotal(bjFun.player).total,
        can_double: bjFun.player.length === 2,
      };
    }
    const minesFun = funSessions.get(funKey(hhSlug, authUser.id, 'mines'));
    if (minesFun) {
      funSessionsOut.mines = {
        fun_mode: true,
        stake_pence: minesFun.stake,
        mine_count: minesFun.mine_count,
        revealed: minesFun.revealed,
        current_mult: calcMinesMultiplier(minesFun.mine_count, minesFun.revealed.length, cfg),
        next_mult: calcMinesMultiplier(minesFun.mine_count, minesFun.revealed.length + 1, cfg),
        cashout_pence: minesFun.revealed.length ? Math.round(minesFun.stake * calcMinesMultiplier(minesFun.mine_count, minesFun.revealed.length, cfg)) : 0,
      };
    }
    const hiloFun = funSessions.get(funKey(hhSlug, authUser.id, 'hilo'));
    if (hiloFun) {
      const curVal = cardRankVal(hiloFun.current_card.rank);
      funSessionsOut.hilo = {
        fun_mode: true,
        stake_pence: hiloFun.stake,
        current_card: hiloFun.current_card,
        history: hiloFun.history,
        streak: hiloFun.streak,
        current_mult: hiloFun.current_mult,
        cashout_pence: hiloFun.streak > 0 ? Math.round(hiloFun.stake * hiloFun.current_mult) : 0,
        high_mult: calcHiLoStepMult(curVal, 'high', cfg),
        low_mult: calcHiLoStepMult(curVal, 'low', cfg),
      };
    }

    return json(res, 200, {
      config: cfg,
      coins_pence: freshUser?.coins_pence || 0,
      stats: getUserCasinoStats(db, authUser.id),
      active_sessions: activeSessions,
      fun_sessions: funSessionsOut,
      recent,
      scratch_tiers: Object.values(SCRATCH_TIERS),
    });
  }

  // 1. SLOTS
  if (method === 'POST' && pathname === '/api/casino/slots/spin') {
    const body = await readJsonBody(req);
    const isFun = Boolean(body.fun_mode);
    const debit = isFun ? validateFunStake(body.stake_pence, cfg) : validateAndDebitStake(db, authUser, body.stake_pence, cfg);
    if (debit.error) return json(res, 400, { error: debit.error });

    const out = playSlots(debit.stake, cfg);
    if (isFun) return json(res, 200, { ok: true, ...out, ...buildFunOutcome(debit.stake, out.payout) });
    const summary = out.payout > 0
      ? `🎰 ${authUser.name} spun ${out.reels.join(' ')} (${out.label}) — won ${formatGbp(out.payout)} on ${formatGbp(debit.stake)} bet!`
      : `🎰 ${authUser.name} spun ${out.reels.join(' ')} (${formatGbp(debit.stake)})`;
    const settled = settleCasinoOutcome(db, authUser, { game: 'slots', stake: debit.stake, payout: out.payout, summary, logActivity });
    return json(res, 200, { ok: true, ...out, ...settled });
  }

  // 2. ROULETTE
  if (method === 'POST' && pathname === '/api/casino/roulette/spin') {
    const body = await readJsonBody(req);
    const isFun = Boolean(body.fun_mode);
    const betType = String(body.bet_type || 'red');
    const validTypes = ['red', 'black', 'even', 'odd', 'low', 'high', 'dozen1', 'dozen2', 'dozen3', 'straight'];
    if (!validTypes.includes(betType)) return json(res, 400, { error: 'Invalid roulette bet type' });

    const debit = isFun ? validateFunStake(body.stake_pence, cfg) : validateAndDebitStake(db, authUser, body.stake_pence, cfg);
    if (debit.error) return json(res, 400, { error: debit.error });

    const out = playRoulette(debit.stake, betType, body.bet_number, cfg);
    if (isFun) return json(res, 200, { ok: true, ...out, ...buildFunOutcome(debit.stake, out.payout) });
    const summary = out.won
      ? `🎡 ${authUser.name} hit Roulette ${out.pocket} (${out.color}) on ${out.bet_desc} — won ${formatGbp(out.payout)}!`
      : `🎡 ${authUser.name} bet ${out.bet_desc} (${formatGbp(debit.stake)}) — landed ${out.pocket} (${out.color})`;
    const settled = settleCasinoOutcome(db, authUser, { game: 'roulette', stake: debit.stake, payout: out.payout, summary, logActivity });
    return json(res, 200, { ok: true, ...out, ...settled });
  }

  // 3. PLINKO
  if (method === 'POST' && pathname === '/api/casino/plinko/drop') {
    const body = await readJsonBody(req);
    const isFun = Boolean(body.fun_mode);
    const debit = isFun ? validateFunStake(body.stake_pence, cfg) : validateAndDebitStake(db, authUser, body.stake_pence, cfg);
    if (debit.error) return json(res, 400, { error: debit.error });

    const out = playPlinko(debit.stake, body.rows, body.risk, cfg);
    if (isFun) return json(res, 200, { ok: true, ...out, ...buildFunOutcome(debit.stake, out.payout) });
    const summary = `📍 ${authUser.name} dropped Plinko (${out.rows} rows, ${out.risk}) → ${out.mult}× (${formatGbp(out.payout)} on ${formatGbp(debit.stake)})`;
    const settled = settleCasinoOutcome(db, authUser, { game: 'plinko', stake: debit.stake, payout: out.payout, summary, logActivity });
    return json(res, 200, { ok: true, ...out, ...settled });
  }

  // 4. SCRATCH CARDS
  if (method === 'POST' && pathname === '/api/casino/scratch/buy') {
    const body = await readJsonBody(req);
    const isFun = Boolean(body.fun_mode);
    const tier = SCRATCH_TIERS[body.tier_id] || SCRATCH_TIERS.bronze;
    const debit = isFun ? { ok: true, stake: tier.price_pence } : validateAndDebitStake(db, authUser, tier.price_pence, cfg);
    if (debit.error) return json(res, 400, { error: debit.error });

    const out = playScratchCard(tier.id, cfg);
    if (isFun) return json(res, 200, { ok: true, ...out, ...buildFunOutcome(debit.stake, out.payout) });
    const summary = out.payout > 0
      ? `🎫 ${authUser.name} scratched 3× ${out.win_symbol} on ${tier.name} — won ${formatGbp(out.payout)}!`
      : `🎫 ${authUser.name} scratched a ${tier.name} — no 3-of-a-kind`;
    const settled = settleCasinoOutcome(db, authUser, { game: 'scratch', stake: debit.stake, payout: out.payout, summary, logActivity });
    return json(res, 200, { ok: true, ...out, ...settled });
  }

  // 5. BLACKJACK
  if (method === 'POST' && pathname === '/api/casino/blackjack/start') {
    const body = await readJsonBody(req);
    const isFun = Boolean(body.fun_mode);
    if (isFun) {
      const k = funKey(hhSlug, authUser.id, 'blackjack');
      if (funSessions.has(k)) return json(res, 400, { error: 'Finish your active Play 4 Fun Blackjack hand first!' });
      const debit = validateFunStake(body.stake_pence, cfg);
      if (debit.error) return json(res, 400, { error: debit.error });
      const st = { stake: debit.stake, player: [drawCard(), drawCard()], dealer: [drawCard(), drawCard()] };
      const pTot = handTotal(st.player).total;
      const dTot = handTotal(st.dealer).total;
      if (pTot === 21 || dTot === 21) {
        const outcome = resolveBlackjackHand(st, cfg);
        return json(res, 200, {
          ok: true, finished: true, player: st.player, dealer: st.dealer,
          player_total: pTot, dealer_total: dTot, ...outcome, ...buildFunOutcome(debit.stake, outcome.payout),
        });
      }
      setFunSession(k, st);
      return json(res, 200, {
        ok: true, fun_mode: true, finished: false,
        stake_pence: debit.stake, player: st.player, dealer_visible: [st.dealer[0], { rank: '?', suit: '?' }],
        player_total: pTot, can_double: true,
      });
    }

    const existing = db.prepare(`SELECT id FROM casino_sessions WHERE user_id = ? AND game = 'blackjack' AND status = 'active'`).get(authUser.id);
    if (existing) return json(res, 400, { error: 'Finish your active Blackjack hand first!' });

    const debit = validateAndDebitStake(db, authUser, body.stake_pence, cfg);
    if (debit.error) return json(res, 400, { error: debit.error });

    const st = { stake: debit.stake, player: [drawCard(), drawCard()], dealer: [drawCard(), drawCard()] };
    const pTot = handTotal(st.player).total;
    const dTot = handTotal(st.dealer).total;

    // Immediate natural 21 resolution
    if (pTot === 21 || dTot === 21) {
      const outcome = resolveBlackjackHand(st, cfg);
      const summary = `🃏 ${authUser.name} Blackjack (${pTot} vs ${dTot}): ${outcome.label} (${formatGbp(outcome.payout)})`;
      const settled = settleCasinoOutcome(db, authUser, { game: 'blackjack', stake: debit.stake, payout: outcome.payout, summary, logActivity });
      return json(res, 200, {
        ok: true, finished: true, player: st.player, dealer: st.dealer,
        player_total: pTot, dealer_total: dTot, ...outcome, ...settled,
      });
    }

    const ins = db.prepare(`INSERT INTO casino_sessions (user_id, game, stake_pence, state_json, status) VALUES (?, 'blackjack', ?, ?, 'active')`)
      .run(authUser.id, debit.stake, JSON.stringify(st));
    const uCoins = db.prepare('SELECT coins_pence FROM users WHERE id = ?').get(authUser.id).coins_pence;
    return json(res, 200, {
      ok: true, finished: false, session_id: Number(ins.lastInsertRowid),
      stake_pence: debit.stake, player: st.player, dealer_visible: [st.dealer[0], { rank: '?', suit: '?' }],
      player_total: pTot, can_double: true, coins_pence: uCoins,
    });
  }

  if (method === 'POST' && pathname === '/api/casino/blackjack/action') {
    const body = await readJsonBody(req);
    const isFun = Boolean(body.fun_mode);
    const action = String(body.action || '');
    if (!['hit', 'stand', 'double'].includes(action)) return json(res, 400, { error: 'Action must be hit, stand, or double' });

    if (isFun) {
      const k = funKey(hhSlug, authUser.id, 'blackjack');
      const st = funSessions.get(k);
      if (!st) return json(res, 400, { error: 'No active Play 4 Fun Blackjack hand found' });
      if (action === 'double') {
        if (st.player.length !== 2) return json(res, 400, { error: 'Can only Double Down on your opening 2 cards' });
        st.stake *= 2;
        st.player.push(drawCard());
      } else if (action === 'hit') {
        st.player.push(drawCard());
      }
      const pInfo = handTotal(st.player);
      const mustStand = action === 'stand' || action === 'double' || pInfo.total >= 21;
      if (!mustStand) {
        return json(res, 200, {
          ok: true, fun_mode: true, finished: false, stake_pence: st.stake,
          player: st.player, dealer_visible: [st.dealer[0], { rank: '?', suit: '?' }],
          player_total: pInfo.total, can_double: false,
        });
      }
      if (pInfo.total <= 21) {
        while (true) {
          const dInfo = handTotal(st.dealer);
          if (dInfo.total < 17 || (dInfo.total === 17 && dInfo.soft)) {
            st.dealer.push(drawCard());
          } else {
            break;
          }
        }
      }
      funSessions.delete(k);
      const outcome = resolveBlackjackHand(st, cfg);
      const dTot = handTotal(st.dealer).total;
      return json(res, 200, {
        ok: true, finished: true, player: st.player, dealer: st.dealer,
        player_total: pInfo.total, dealer_total: dTot, ...outcome, ...buildFunOutcome(st.stake, outcome.payout),
      });
    }

    const sess = db.prepare(`SELECT * FROM casino_sessions WHERE user_id = ? AND game = 'blackjack' AND status = 'active' ORDER BY id DESC LIMIT 1`).get(authUser.id);
    if (!sess) return json(res, 400, { error: 'No active Blackjack hand found' });

    const st = JSON.parse(sess.state_json);
    if (action === 'double') {
      if (st.player.length !== 2) return json(res, 400, { error: 'Can only Double Down on your opening 2 cards' });
      const freshU = db.prepare('SELECT coins_pence FROM users WHERE id = ?').get(authUser.id);
      if (freshU.coins_pence < st.stake) return json(res, 400, { error: 'Not enough coins to Double Down' });
      db.prepare('UPDATE users SET coins_pence = coins_pence - ? WHERE id = ?').run(st.stake, authUser.id);
      st.stake *= 2;
      db.prepare('UPDATE casino_sessions SET stake_pence = ? WHERE id = ?').run(st.stake, sess.id);
      st.player.push(drawCard());
    } else if (action === 'hit') {
      st.player.push(drawCard());
    }

    const pInfo = handTotal(st.player);
    const mustStand = action === 'stand' || action === 'double' || pInfo.total >= 21;

    if (!mustStand) {
      db.prepare(`UPDATE casino_sessions SET state_json = ?, updated_at = datetime('now') WHERE id = ?`).run(JSON.stringify(st), sess.id);
      const uCoins = db.prepare('SELECT coins_pence FROM users WHERE id = ?').get(authUser.id).coins_pence;
      return json(res, 200, {
        ok: true, finished: false, session_id: sess.id, stake_pence: st.stake,
        player: st.player, dealer_visible: [st.dealer[0], { rank: '?', suit: '?' }],
        player_total: pInfo.total, can_double: false, coins_pence: uCoins,
      });
    }

    // Dealer plays (hits on < 17 AND hits soft 17 — classic Vegas house advantage!)
    if (pInfo.total <= 21) {
      while (true) {
        const dInfo = handTotal(st.dealer);
        if (dInfo.total < 17 || (dInfo.total === 17 && dInfo.soft)) {
          st.dealer.push(drawCard());
        } else {
          break;
        }
      }
    }

    const outcome = resolveBlackjackHand(st, cfg);
    db.prepare(`UPDATE casino_sessions SET status = 'finished', payout_pence = ?, state_json = ?, updated_at = datetime('now') WHERE id = ?`)
      .run(outcome.payout, JSON.stringify(st), sess.id);
    const dTot = handTotal(st.dealer).total;
    const summary = `🃏 ${authUser.name} Blackjack (${pInfo.total} vs ${dTot}): ${outcome.label} (${formatGbp(outcome.payout)} on ${formatGbp(st.stake)})`;
    const settled = settleCasinoOutcome(db, authUser, { game: 'blackjack', stake: st.stake, payout: outcome.payout, summary, logActivity });

    return json(res, 200, {
      ok: true, finished: true, player: st.player, dealer: st.dealer,
      player_total: pInfo.total, dealer_total: dTot, ...outcome, ...settled,
    });
  }

  // 6. MINES (5x5 Grid)
  if (method === 'POST' && pathname === '/api/casino/mines/start') {
    const body = await readJsonBody(req);
    const isFun = Boolean(body.fun_mode);
    const mineCount = [3, 5, 10, 15].includes(Number(body.mine_count)) ? Number(body.mine_count) : 5;

    if (isFun) {
      const k = funKey(hhSlug, authUser.id, 'mines');
      if (funSessions.has(k)) return json(res, 400, { error: 'Finish your active Play 4 Fun Mines board first!' });
      const debit = validateFunStake(body.stake_pence, cfg);
      if (debit.error) return json(res, 400, { error: debit.error });
      const mines = new Set();
      while (mines.size < mineCount) mines.add(crypto.randomInt(0, 25));
      const st = { stake: debit.stake, mine_count: mineCount, mines: [...mines], revealed: [] };
      setFunSession(k, st);
      return json(res, 200, {
        ok: true, fun_mode: true, stake_pence: debit.stake,
        mine_count: mineCount, revealed: [], current_mult: 1.0,
        next_mult: calcMinesMultiplier(mineCount, 1, cfg), cashout_pence: 0,
      });
    }

    const existing = db.prepare(`SELECT id FROM casino_sessions WHERE user_id = ? AND game = 'mines' AND status = 'active'`).get(authUser.id);
    if (existing) return json(res, 400, { error: 'Finish or cash out your active Mines board first!' });

    const debit = validateAndDebitStake(db, authUser, body.stake_pence, cfg);
    if (debit.error) return json(res, 400, { error: debit.error });

    const mines = new Set();
    while (mines.size < mineCount) {
      mines.add(crypto.randomInt(0, 25));
    }
    const st = { mine_count: mineCount, mines: [...mines], revealed: [] };
    const ins = db.prepare(`INSERT INTO casino_sessions (user_id, game, stake_pence, state_json, status) VALUES (?, 'mines', ?, ?, 'active')`)
      .run(authUser.id, debit.stake, JSON.stringify(st));
    const uCoins = db.prepare('SELECT coins_pence FROM users WHERE id = ?').get(authUser.id).coins_pence;
    return json(res, 200, {
      ok: true, session_id: Number(ins.lastInsertRowid), stake_pence: debit.stake,
      mine_count: mineCount, revealed: [], current_mult: 1.0,
      next_mult: calcMinesMultiplier(mineCount, 1, cfg), cashout_pence: 0, coins_pence: uCoins,
    });
  }

  if (method === 'POST' && pathname === '/api/casino/mines/reveal') {
    const body = await readJsonBody(req);
    const isFun = Boolean(body.fun_mode);
    const tile = Number(body.tile);
    if (!Number.isInteger(tile) || tile < 0 || tile > 24) return json(res, 400, { error: 'Invalid tile index (0–24)' });

    if (isFun) {
      const k = funKey(hhSlug, authUser.id, 'mines');
      const st = funSessions.get(k);
      if (!st) return json(res, 400, { error: 'No active Play 4 Fun Mines game' });
      if (st.revealed.includes(tile)) return json(res, 400, { error: 'Tile already revealed' });
      if (st.mines.includes(tile)) {
        funSessions.delete(k);
        return json(res, 200, { ok: true, hit_mine: true, tile, mines: st.mines, revealed: st.revealed, ...buildFunOutcome(st.stake, 0) });
      }
      st.revealed.push(tile);
      const curMult = calcMinesMultiplier(st.mine_count, st.revealed.length, cfg);
      const safeLeft = 25 - st.mine_count - st.revealed.length;
      if (safeLeft <= 0) {
        const payout = Math.round(st.stake * curMult);
        funSessions.delete(k);
        return json(res, 200, { ok: true, hit_mine: false, cleared_all: true, tile, mines: st.mines, revealed: st.revealed, current_mult: curMult, ...buildFunOutcome(st.stake, payout) });
      }
      return json(res, 200, {
        ok: true, fun_mode: true, hit_mine: false, cleared_all: false, tile, revealed: st.revealed,
        current_mult: curMult, next_mult: calcMinesMultiplier(st.mine_count, st.revealed.length + 1, cfg),
        cashout_pence: Math.round(st.stake * curMult),
      });
    }

    const sess = db.prepare(`SELECT * FROM casino_sessions WHERE user_id = ? AND game = 'mines' AND status = 'active' ORDER BY id DESC LIMIT 1`).get(authUser.id);
    if (!sess) return json(res, 400, { error: 'No active Mines game' });

    const st = JSON.parse(sess.state_json);
    if (st.revealed.includes(tile)) return json(res, 400, { error: 'Tile already revealed' });

    if (st.mines.includes(tile)) {
      db.prepare(`UPDATE casino_sessions SET status = 'finished', payout_pence = 0, updated_at = datetime('now') WHERE id = ?`).run(sess.id);
      const summary = `💣 ${authUser.name} hit a Mine after ${st.revealed.length} gem(s) (-${formatGbp(sess.stake_pence)})`;
      const settled = settleCasinoOutcome(db, authUser, { game: 'mines', stake: sess.stake_pence, payout: 0, summary, logActivity });
      return json(res, 200, { ok: true, hit_mine: true, tile, mines: st.mines, revealed: st.revealed, ...settled });
    }

    st.revealed.push(tile);
    const curMult = calcMinesMultiplier(st.mine_count, st.revealed.length, cfg);
    const safeLeft = 25 - st.mine_count - st.revealed.length;

    if (safeLeft <= 0) {
      const payout = Math.round(sess.stake_pence * curMult);
      db.prepare(`UPDATE casino_sessions SET status = 'finished', payout_pence = ?, state_json = ?, updated_at = datetime('now') WHERE id = ?`)
        .run(payout, JSON.stringify(st), sess.id);
      const summary = `💎 ${authUser.name} cleared ALL ${st.revealed.length} Mines gems (${curMult}×) — won ${formatGbp(payout)}!`;
      const settled = settleCasinoOutcome(db, authUser, { game: 'mines', stake: sess.stake_pence, payout, summary, logActivity });
      return json(res, 200, { ok: true, hit_mine: false, cleared_all: true, tile, mines: st.mines, revealed: st.revealed, current_mult: curMult, ...settled });
    }

    db.prepare(`UPDATE casino_sessions SET state_json = ?, updated_at = datetime('now') WHERE id = ?`).run(JSON.stringify(st), sess.id);
    return json(res, 200, {
      ok: true, hit_mine: false, cleared_all: false, tile, revealed: st.revealed,
      current_mult: curMult, next_mult: calcMinesMultiplier(st.mine_count, st.revealed.length + 1, cfg),
      cashout_pence: Math.round(sess.stake_pence * curMult),
    });
  }

  if (method === 'POST' && pathname === '/api/casino/mines/cashout') {
    const body = await readJsonBody(req);
    const isFun = Boolean(body.fun_mode);
    if (isFun) {
      const k = funKey(hhSlug, authUser.id, 'mines');
      const st = funSessions.get(k);
      if (!st) return json(res, 400, { error: 'No active Play 4 Fun Mines game' });
      if (!st.revealed.length) return json(res, 400, { error: 'Reveal at least 1 tile before finishing!' });
      const mult = calcMinesMultiplier(st.mine_count, st.revealed.length, cfg);
      const payout = Math.round(st.stake * mult);
      funSessions.delete(k);
      return json(res, 200, { ok: true, cashed_out: true, mines: st.mines, revealed: st.revealed, current_mult: mult, ...buildFunOutcome(st.stake, payout) });
    }

    const sess = db.prepare(`SELECT * FROM casino_sessions WHERE user_id = ? AND game = 'mines' AND status = 'active' ORDER BY id DESC LIMIT 1`).get(authUser.id);
    if (!sess) return json(res, 400, { error: 'No active Mines game' });
    const st = JSON.parse(sess.state_json);
    if (!st.revealed.length) return json(res, 400, { error: 'Reveal at least 1 tile before cashing out!' });

    const mult = calcMinesMultiplier(st.mine_count, st.revealed.length, cfg);
    const payout = Math.round(sess.stake_pence * mult);
    db.prepare(`UPDATE casino_sessions SET status = 'finished', payout_pence = ?, updated_at = datetime('now') WHERE id = ?`).run(payout, sess.id);
    const summary = `💎 ${authUser.name} cashed out Mines (${st.revealed.length} gems, ${st.mine_count} mines) at ${mult}× for ${formatGbp(payout)}!`;
    const settled = settleCasinoOutcome(db, authUser, { game: 'mines', stake: sess.stake_pence, payout, summary, logActivity });
    return json(res, 200, { ok: true, cashed_out: true, mines: st.mines, revealed: st.revealed, current_mult: mult, ...settled });
  }

  // 7. HI-LO STREAK
  if (method === 'POST' && pathname === '/api/casino/hilo/start') {
    const body = await readJsonBody(req);
    const isFun = Boolean(body.fun_mode);
    if (isFun) {
      const k = funKey(hhSlug, authUser.id, 'hilo');
      if (funSessions.has(k)) return json(res, 400, { error: 'Finish your active Play 4 Fun Hi-Lo streak first!' });
      const debit = validateFunStake(body.stake_pence, cfg);
      if (debit.error) return json(res, 400, { error: debit.error });
      const first = drawCard();
      const st = { stake: debit.stake, current_card: first, history: [first], streak: 0, current_mult: 1.0 };
      setFunSession(k, st);
      const curVal = cardRankVal(first.rank);
      return json(res, 200, {
        ok: true, fun_mode: true, stake_pence: debit.stake,
        current_card: first, history: st.history, streak: 0, current_mult: 1.0,
        cashout_pence: 0, high_mult: calcHiLoStepMult(curVal, 'high', cfg),
        low_mult: calcHiLoStepMult(curVal, 'low', cfg),
      });
    }

    const existing = db.prepare(`SELECT id FROM casino_sessions WHERE user_id = ? AND game = 'hilo' AND status = 'active'`).get(authUser.id);
    if (existing) return json(res, 400, { error: 'Finish or cash out your active Hi-Lo streak first!' });

    const debit = validateAndDebitStake(db, authUser, body.stake_pence, cfg);
    if (debit.error) return json(res, 400, { error: debit.error });

    const first = drawCard();
    const st = { current_card: first, history: [first], streak: 0, current_mult: 1.0 };
    const ins = db.prepare(`INSERT INTO casino_sessions (user_id, game, stake_pence, state_json, status) VALUES (?, 'hilo', ?, ?, 'active')`)
      .run(authUser.id, debit.stake, JSON.stringify(st));
    const curVal = cardRankVal(first.rank);
    const uCoins = db.prepare('SELECT coins_pence FROM users WHERE id = ?').get(authUser.id).coins_pence;
    return json(res, 200, {
      ok: true, session_id: Number(ins.lastInsertRowid), stake_pence: debit.stake,
      current_card: first, history: st.history, streak: 0, current_mult: 1.0,
      cashout_pence: 0, high_mult: calcHiLoStepMult(curVal, 'high', cfg),
      low_mult: calcHiLoStepMult(curVal, 'low', cfg), coins_pence: uCoins,
    });
  }

  if (method === 'POST' && pathname === '/api/casino/hilo/guess') {
    const body = await readJsonBody(req);
    const isFun = Boolean(body.fun_mode);
    const dir = body.direction === 'high' ? 'high' : body.direction === 'low' ? 'low' : null;
    if (!dir) return json(res, 400, { error: 'direction must be "high" or "low"' });

    if (isFun) {
      const k = funKey(hhSlug, authUser.id, 'hilo');
      const st = funSessions.get(k);
      if (!st) return json(res, 400, { error: 'No active Play 4 Fun Hi-Lo game' });
      const curVal = cardRankVal(st.current_card.rank);
      const stepMult = calcHiLoStepMult(curVal, dir, cfg);
      if (!stepMult) return json(res, 400, { error: dir === 'high' ? 'Already at King (highest) — pick Lower!' : 'Already at Ace (lowest) — pick Higher!' });
      const nextCard = drawCard();
      const nextVal = cardRankVal(nextCard.rank);
      const won = dir === 'high' ? nextVal > curVal : nextVal < curVal;
      st.history.push(nextCard);
      st.current_card = nextCard;
      if (!won) {
        funSessions.delete(k);
        return json(res, 200, { ok: true, won: false, next_card: nextCard, history: st.history, streak: st.streak, ...buildFunOutcome(st.stake, 0) });
      }
      st.streak += 1;
      st.current_mult = Number(Math.min(50, st.current_mult * stepMult).toFixed(2));
      const nv = cardRankVal(nextCard.rank);
      return json(res, 200, {
        ok: true, fun_mode: true, won: true, next_card: nextCard, current_card: nextCard, history: st.history,
        streak: st.streak, current_mult: st.current_mult,
        cashout_pence: Math.round(st.stake * st.current_mult),
        high_mult: calcHiLoStepMult(nv, 'high', cfg),
        low_mult: calcHiLoStepMult(nv, 'low', cfg),
      });
    }

    const sess = db.prepare(`SELECT * FROM casino_sessions WHERE user_id = ? AND game = 'hilo' AND status = 'active' ORDER BY id DESC LIMIT 1`).get(authUser.id);
    if (!sess) return json(res, 400, { error: 'No active Hi-Lo game' });

    const st = JSON.parse(sess.state_json);
    const curVal = cardRankVal(st.current_card.rank);
    const stepMult = calcHiLoStepMult(curVal, dir, cfg);
    if (!stepMult) return json(res, 400, { error: dir === 'high' ? 'Already at King (highest) — pick Lower!' : 'Already at Ace (lowest) — pick Higher!' });

    const nextCard = drawCard();
    const nextVal = cardRankVal(nextCard.rank);
    const won = dir === 'high' ? nextVal > curVal : nextVal < curVal; // Ties lose -> crisp house edge!

    st.history.push(nextCard);
    st.current_card = nextCard;

    if (!won) {
      db.prepare(`UPDATE casino_sessions SET status = 'finished', payout_pence = 0, state_json = ?, updated_at = datetime('now') WHERE id = ?`)
        .run(JSON.stringify(st), sess.id);
      const summary = `🃏 ${authUser.name} missed Hi-Lo (${nextCard.rank}${nextCard.suit}) after ${st.streak} streak (-${formatGbp(sess.stake_pence)})`;
      const settled = settleCasinoOutcome(db, authUser, { game: 'hilo', stake: sess.stake_pence, payout: 0, summary, logActivity });
      return json(res, 200, { ok: true, won: false, next_card: nextCard, history: st.history, streak: st.streak, ...settled });
    }

    st.streak += 1;
    st.current_mult = Number(Math.min(50, st.current_mult * stepMult).toFixed(2));
    db.prepare(`UPDATE casino_sessions SET state_json = ?, updated_at = datetime('now') WHERE id = ?`).run(JSON.stringify(st), sess.id);

    const nv = cardRankVal(nextCard.rank);
    return json(res, 200, {
      ok: true, won: true, next_card: nextCard, current_card: nextCard, history: st.history,
      streak: st.streak, current_mult: st.current_mult,
      cashout_pence: Math.round(sess.stake_pence * st.current_mult),
      high_mult: calcHiLoStepMult(nv, 'high', cfg),
      low_mult: calcHiLoStepMult(nv, 'low', cfg),
    });
  }

  if (method === 'POST' && pathname === '/api/casino/hilo/cashout') {
    const body = await readJsonBody(req);
    const isFun = Boolean(body.fun_mode);
    if (isFun) {
      const k = funKey(hhSlug, authUser.id, 'hilo');
      const st = funSessions.get(k);
      if (!st) return json(res, 400, { error: 'No active Play 4 Fun Hi-Lo game' });
      if (st.streak <= 0) return json(res, 400, { error: 'Win at least 1 card guess before finishing!' });
      const payout = Math.round(st.stake * st.current_mult);
      funSessions.delete(k);
      return json(res, 200, { ok: true, cashed_out: true, streak: st.streak, current_mult: st.current_mult, ...buildFunOutcome(st.stake, payout) });
    }

    const sess = db.prepare(`SELECT * FROM casino_sessions WHERE user_id = ? AND game = 'hilo' AND status = 'active' ORDER BY id DESC LIMIT 1`).get(authUser.id);
    if (!sess) return json(res, 400, { error: 'No active Hi-Lo game' });
    const st = JSON.parse(sess.state_json);
    if (st.streak <= 0) return json(res, 400, { error: 'Win at least 1 card guess before cashing out!' });

    const payout = Math.round(sess.stake_pence * st.current_mult);
    db.prepare(`UPDATE casino_sessions SET status = 'finished', payout_pence = ?, updated_at = datetime('now') WHERE id = ?`).run(payout, sess.id);
    const summary = `🃏 ${authUser.name} cashed out Hi-Lo (${st.streak} streak, ${st.current_mult}×) for ${formatGbp(payout)}!`;
    const settled = settleCasinoOutcome(db, authUser, { game: 'hilo', stake: sess.stake_pence, payout, summary, logActivity });
    return json(res, 200, { ok: true, cashed_out: true, streak: st.streak, current_mult: st.current_mult, ...settled });
  }

  return false;
}

module.exports = {
  EDGE_PROFILES,
  getCasinoConfig,
  handleCasinoApi,
};
