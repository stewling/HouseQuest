'use strict';

// ============================================================================
// HouseQuest Casino Frontend Module (7 Games)
// Blackjack, Roulette (Animated Wheel + Ball), 3-Reel Slots, Mines,
// Plinko (Animated Bouncing Ball), Hi-Lo, and Touch/Mouse Scratch Cards
// ============================================================================

const ROULETTE_ORDER = [
  '0', '28', '9', '26', '30', '11', '7', '20', '32', '17', '5', '22', '34',
  '15', '3', '24', '36', '13', '1', '00', '27', '10', '25', '29', '12', '8',
  '19', '31', '18', '6', '21', '33', '16', '4', '23', '35', '14', '2',
];
const ROULETTE_REDS = new Set([
  '1', '3', '5', '7', '9', '12', '14', '16', '18',
  '19', '21', '23', '25', '27', '30', '32', '34', '36',
]);

const SLOT_SYMBOLS = ['7️⃣', '👑', '💎', '🔔', '🧹', '🍒', '🍋'];

const casinoState = {
  game: 'blackjack', // blackjack | roulette | slots | mines | plinko | hilo | scratch
  funMode: false, // Play 4 Fun: free play, zero coins spent or won!
  stakePence: 50,
  data: null,
  busy: false,
  slots: {
    reels: ['7️⃣', '💎', '👑'],
    lastMsg: '',
    lastWin: false,
    spinning: false,
    armPulled: false,
    rafId: null,
    winFlash: false,
  },
  roulette: {
    betType: 'red',
    betNumber: 7,
    wheelDeg: 0,
    ballDeg: 0,
    ballRadius: 94,
    showBall: false,
    spinning: false,
    rafId: null,
    lastResult: null,
    history: [],
  },
  blackjack: { lastFinished: null },
  mines: { mineCount: 5, lastFinished: null },
  plinko: { rows: 8, risk: 'medium', lastDrop: null, animating: false, rafId: null },
  hilo: { lastFinished: null },
  scratch: {
    tierId: 'bronze',
    cardSeq: 0,
    activeCard: null,
    revealedMask: [false, false, false, false, false, false],
    pendingSyncRes: null,
    canvasBoundSeq: 0,
  },
};

function isCasinoEnabled() {
  return state.data?.casino_enabled !== false;
}

function stopCasinoAnimations() {
  if (casinoState.roulette.rafId) {
    cancelAnimationFrame(casinoState.roulette.rafId);
    casinoState.roulette.rafId = null;
    casinoState.roulette.spinning = false;
  }
  if (casinoState.plinko.rafId) {
    cancelAnimationFrame(casinoState.plinko.rafId);
    casinoState.plinko.rafId = null;
    casinoState.plinko.animating = false;
  }
  if (casinoState.slots.rafId) {
    cancelAnimationFrame(casinoState.slots.rafId);
    casinoState.slots.rafId = null;
    casinoState.slots.spinning = false;
  }
}

function playCasinoBeep(kind = 'click', pitchStep = 0) {
  try {
    const AudioCtx = window.AudioContext || window.webkitAudioContext;
    if (!AudioCtx) return;
    if (!window._hqCasinoAudio) window._hqCasinoAudio = new AudioCtx();
    const ctx = window._hqCasinoAudio;
    if (ctx.state === 'suspended') ctx.resume();
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.connect(gain);
    gain.connect(ctx.destination);
    const now = ctx.currentTime;
    if (kind === 'win') {
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(523, now);
      osc.frequency.setValueAtTime(659, now + 0.08);
      osc.frequency.setValueAtTime(784, now + 0.16);
      gain.gain.setValueAtTime(0.11, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.34);
      osc.start(now);
      osc.stop(now + 0.35);
    } else if (kind === 'lose') {
      osc.type = 'sawtooth';
      osc.frequency.setValueAtTime(220, now);
      osc.frequency.exponentialRampToValueAtTime(110, now + 0.22);
      gain.gain.setValueAtTime(0.07, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.24);
      osc.start(now);
      osc.stop(now + 0.25);
    } else if (kind === 'plink') {
      osc.type = 'sine';
      osc.frequency.setValueAtTime(480 + pitchStep * 42, now);
      gain.gain.setValueAtTime(0.055, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.055);
      osc.start(now);
      osc.stop(now + 0.06);
    } else if (kind === 'tick') {
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(760 + (pitchStep % 4) * 55, now);
      gain.gain.setValueAtTime(0.04, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.03);
      osc.start(now);
      osc.stop(now + 0.035);
    } else if (kind === 'clunk') {
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(175 + pitchStep * 32, now);
      osc.frequency.exponentialRampToValueAtTime(88, now + 0.08);
      gain.gain.setValueAtTime(0.12, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.09);
      osc.start(now);
      osc.stop(now + 0.095);
    } else if (kind === 'lever') {
      osc.type = 'sawtooth';
      osc.frequency.setValueAtTime(290, now);
      osc.frequency.exponentialRampToValueAtTime(140, now + 0.14);
      gain.gain.setValueAtTime(0.06, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.15);
      osc.start(now);
      osc.stop(now + 0.16);
    } else if (kind === 'scratch') {
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(660, now);
      osc.frequency.exponentialRampToValueAtTime(980, now + 0.08);
      gain.gain.setValueAtTime(0.06, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.09);
      osc.start(now);
      osc.stop(now + 0.095);
    } else {
      osc.type = 'sine';
      osc.frequency.setValueAtTime(440, now);
      gain.gain.setValueAtTime(0.05, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.06);
      osc.start(now);
      osc.stop(now + 0.07);
    }
  } catch {}
}

async function fetchCasinoState() {
  if (!isCasinoEnabled() || isHouseholdAccount()) return;
  try {
    casinoState.data = await api('/api/casino/state');
    const maxBet = casinoState.data?.config?.max_bet_pence || 500;
    if (casinoState.stakePence > maxBet) casinoState.stakePence = Math.min(50, maxBet);
  } catch (err) {
    toast(err.message, 'error');
  }
}

function syncCoinsFromCasino(res) {
  if (!res || res.fun_mode) return;
  if (typeof res.coins_pence === 'number' && state.data?.active_user) {
    state.data.active_user.coins_pence = res.coins_pence;
    const el = document.getElementById('hud-coins-val');
    if (el) el.textContent = gbp(res.coins_pence);
  }
  if (res.stats && casinoState.data) {
    casinoState.data.stats = res.stats;
  }
}

function getActiveCasinoSession(game) {
  const bag = casinoState.funMode ? casinoState.data?.fun_sessions : casinoState.data?.active_sessions;
  return bag ? bag[game] : null;
}

function setCasinoFunMode(enabled) {
  const next = Boolean(enabled);
  if (casinoState.funMode === next) return;
  stopCasinoAnimations();
  if (casinoState.scratch.pendingSyncRes) {
    syncCoinsFromCasino(casinoState.scratch.pendingSyncRes);
    casinoState.scratch.pendingSyncRes = null;
  }
  casinoState.funMode = next;
  // Clear transient result displays so real & fun results never mix visually
  casinoState.blackjack.lastFinished = null;
  casinoState.roulette.lastResult = null;
  casinoState.slots.lastMsg = '';
  casinoState.slots.winFlash = false;
  casinoState.mines.lastFinished = null;
  casinoState.plinko.lastDrop = null;
  casinoState.hilo.lastFinished = null;
  casinoState.scratch.activeCard = null;
  casinoState.scratch.revealedMask = [false, false, false, false, false, false];
  renderCurrentTab();
}

function setCasinoGame(gameId) {
  stopCasinoAnimations();
  // If leaving Scratch mid-card, sync any pending balance update cleanly
  if (casinoState.scratch.pendingSyncRes) {
    syncCoinsFromCasino(casinoState.scratch.pendingSyncRes);
    casinoState.scratch.pendingSyncRes = null;
  }
  casinoState.game = gameId;
  renderCurrentTab();
}

function setCasinoStake(pence) {
  const maxBet = casinoState.data?.config?.max_bet_pence || 500;
  casinoState.stakePence = Math.max(10, Math.min(maxBet, Number(pence) || 50));
  renderCurrentTab();
}

function renderPlayingCardHtml(card) {
  if (!card || card.rank === '?') {
    return `<div class="playing-card is-back"><span>⚡</span></div>`;
  }
  const isRed = card.suit === '♥' || card.suit === '♦';
  return `
    <div class="playing-card ${isRed ? 'is-red' : 'is-dark'}">
      <div class="pc-corner">${esc(card.rank)}<span>${esc(card.suit)}</span></div>
      <div class="pc-center">${esc(card.suit)}</div>
    </div>
  `;
}

function renderStakeBarHtml(disabled = false) {
  const maxBet = casinoState.data?.config?.max_bet_pence || 500;
  const presets = [10, 20, 50, 100, 200, 500, 1000].filter(v => v <= maxBet);
  const fun = casinoState.funMode;
  return `
    <div class="casino-stake-bar">
      <span class="muted-xs" style="font-weight:700;">${fun ? 'Demo Stake:' : 'Stake:'}</span>
      <div style="display:flex;gap:5px;flex-wrap:wrap;">
        ${presets.map(p => `
          <button type="button" class="btn btn-xs ${casinoState.stakePence === p ? (fun ? 'btn-fun' : 'btn-gold') : ''}"
                  onclick="setCasinoStake(${p})" ${disabled ? 'disabled' : ''}>
            ${gbp(p)}
          </button>
        `).join('')}
      </div>
      <span class="muted-xs" style="margin-left:auto;">${fun ? '🎮 Free Play (No Coins Spent)' : `Max bet: <strong class="mono">${gbp(maxBet)}</strong>`}</span>
    </div>
  `;
}

function renderCasinoView() {
  if (!isCasinoEnabled()) {
    return `<div class="card" style="padding:36px;text-align:center;">Casino is disabled for this household.</div>`;
  }
  if (isHouseholdAccount()) {
    return `
      <div class="card" style="padding:36px;text-align:center;">
        <div style="font-size:2.2rem;margin-bottom:8px;">🎰</div>
        <h2>Sign In to Play Casino</h2>
        <p class="muted-xs" style="margin:6px auto 14px;max-width:380px;">Casino uses your personal chore coins — switch from the Shared Household login to your own account to play!</p>
        <button class="btn btn-primary" onclick="logout()">Switch to Personal Account</button>
      </div>`;
  }
  if (!casinoState.data) {
    fetchCasinoState().then(() => renderCurrentTab());
    return `<div class="card" style="padding:36px;text-align:center;">Loading Casino…</div>`;
  }

  const cd = casinoState.data;
  const cfg = cd.config;
  const st = cd.stats || {};
  const net = st.net_pnl_pence || 0;
  const g = casinoState.game;

  const gameTabs = [
    { id: 'blackjack', icon: '🃏', label: 'Blackjack' },
    { id: 'roulette',  icon: '🎡', label: 'Roulette' },
    { id: 'slots',     icon: '🎰', label: 'Slots' },
    { id: 'mines',     icon: '💣', label: 'Mines' },
    { id: 'plinko',    icon: '📍', label: 'Plinko' },
    { id: 'hilo',      icon: '🃏', label: 'Hi-Lo' },
    { id: 'scratch',   icon: '🎫', label: 'Scratch Cards' },
  ];

  let activeGameHtml = '';
  if (g === 'blackjack') activeGameHtml = renderCasinoBlackjack();
  else if (g === 'roulette') activeGameHtml = renderCasinoRoulette();
  else if (g === 'slots') activeGameHtml = renderCasinoSlots();
  else if (g === 'mines') activeGameHtml = renderCasinoMines();
  else if (g === 'plinko') activeGameHtml = renderCasinoPlinko();
  else if (g === 'hilo') activeGameHtml = renderCasinoHiLo();
  else activeGameHtml = renderCasinoScratch();

  if (g === 'scratch' && casinoState.scratch.activeCard && !casinoState.scratch.revealedMask.every(Boolean)) {
    requestAnimationFrame(() => initScratchCanvas());
  }
  if (g === 'slots') {
    requestAnimationFrame(() => bindSlotLeverDrag());
  }

  const fun = casinoState.funMode;

  return `
    <div class="section-head">
      <div>
        <h1 class="section-title">🎰 Casino</h1>
        <p class="section-sub">${fun ? 'Play 4 Fun mode — try all 7 games completely free with zero coins spent or won!' : 'Try your luck across 7 classic casino games using your chore coins!'}</p>
      </div>
      <div class="casino-mode-switch" role="group" aria-label="Casino play mode">
        <button type="button" class="casino-mode-btn ${!fun ? 'active-real' : ''}" onclick="setCasinoFunMode(false)">
          🪙 Real Coins
        </button>
        <button type="button" class="casino-mode-btn ${fun ? 'active-fun' : ''}" onclick="setCasinoFunMode(true)">
          🎮 Play 4 Fun
        </button>
      </div>
    </div>

    ${fun ? `
      <div class="fun-mode-banner">
        <span>🎮 <strong>Play 4 Fun Active</strong> — Free practice mode! No coins are spent, no winnings are credited, and nothing is saved to your stats.</span>
        <button type="button" class="btn btn-xs btn-gold" onclick="setCasinoFunMode(false)">Switch to Real Coins</button>
      </div>
    ` : `
      <div class="q-status-strip" style="margin-bottom:14px;">
        <div class="q-status-top">
          <div class="q-status-metrics">
            <span class="q-stat-pill">🪙 Balance: <strong class="mono text-gold">${gbp(state.data?.active_user?.coins_pence || 0)}</strong></span>
            <span class="q-stat-pill">📅 Wagered Today: <strong class="mono">${gbp(st.today_wagered_pence || 0)}</strong>${cfg.daily_limit_pence ? ` <span class="muted-xs">/ ${gbp(cfg.daily_limit_pence)}</span>` : ''}</span>
            <span class="q-stat-pill">📊 Net P&amp;L: <strong class="mono" style="color:${net >= 0 ? 'var(--text-green)' : 'var(--text-red)'};">${net >= 0 ? '+' : ''}${gbp(net)}</strong></span>
            ${st.biggest_win_pence ? `<span class="q-stat-pill">🏆 Best Win: <strong class="mono text-gold">${gbp(st.biggest_win_pence)}</strong></span>` : ''}
          </div>
        </div>
      </div>
    `}

    <div class="casino-game-grid" style="margin-bottom:14px;">
      ${gameTabs.map(t => `
        <button type="button" class="casino-game-tab ${g === t.id ? 'active' : ''}" onclick="setCasinoGame('${t.id}')">
          <span>${t.icon}</span><span>${t.label}</span>
        </button>
      `).join('')}
    </div>

    ${activeGameHtml}

    <div class="card" style="margin-top:16px;">
      <h3 style="font-size:0.98rem;font-weight:800;margin-bottom:8px;">📜 Your Recent Casino Plays</h3>
      ${!(cd.recent || []).length ? `<div class="muted-xs">No casino plays yet — pick a game above and place a small bet!</div>` : `
        <div style="display:flex;flex-direction:column;gap:6px;">
          ${cd.recent.slice(0, 8).map(r => {
            const p = r.payout_pence - r.stake_pence;
            return `
              <div style="display:flex;justify-content:space-between;align-items:center;gap:8px;padding:7px 10px;border-radius:9px;background:var(--surface-inset);font-size:0.82rem;flex-wrap:wrap;">
                <span>${esc(r.summary)}</span>
                <span class="mono" style="font-weight:800;color:${p > 0 ? 'var(--text-green)' : p < 0 ? 'var(--text-red)' : 'var(--text-muted)'};">
                  ${p > 0 ? '+' : ''}${gbp(p)} (${r.multiplier}×)
                </span>
              </div>
            `;
          }).join('')}
        </div>
      `}
    </div>
  `;
}

// ============================================================================
// 1. BLACKJACK (21)
// ============================================================================
function renderCasinoBlackjack() {
  const active = getActiveCasinoSession('blackjack');
  const fin = casinoState.blackjack.lastFinished;
  const shown = active || fin;
  const fun = casinoState.funMode;

  return `
    <div class="card casino-table-card">
      <div style="display:flex;justify-content:space-between;align-items:center;gap:8px;flex-wrap:wrap;margin-bottom:10px;">
        <div>
          <h2 style="font-size:1.15rem;font-weight:800;margin:0;">🃏 Blackjack (21)</h2>
          <div class="muted-xs">Dealer hits soft 17 • Blackjack pays 6:5</div>
        </div>
      </div>

      ${renderStakeBarHtml(Boolean(active))}

      <div class="casino-felt">
        ${shown ? `
          <div style="margin-bottom:16px;">
            <div class="muted-xs" style="margin-bottom:6px;font-weight:700;">
              DEALER ${fin && !active ? `(${fin.dealer_total})` : ''}
            </div>
            <div class="card-hand-row">
              ${(active ? active.dealer_visible : fin.dealer).map(renderPlayingCardHtml).join('')}
            </div>
          </div>

          <div style="margin-bottom:12px;">
            <div class="muted-xs" style="margin-bottom:6px;font-weight:700;">
              YOU (${shown.player_total}) • Bet: ${gbp(shown.stake_pence)}
            </div>
            <div class="card-hand-row">
              ${shown.player.map(renderPlayingCardHtml).join('')}
            </div>
          </div>

          ${!active && fin ? `
            <div class="casino-result-banner ${fin.payout_pence > fin.stake_pence ? 'is-win' : fin.payout_pence === fin.stake_pence ? 'is-push' : 'is-lose'}">
              ${fin.fun_mode ? '<span class="fun-inline-tag">🎮 4 FUN</span> ' : ''}<strong>${esc(fin.label)}</strong>
              ${fin.payout_pence > 0
                ? (fin.fun_mode
                    ? ` — Would have won: <strong class="mono">${gbp(fin.payout_pence)}</strong> (not credited)`
                    : ` — Payout: <strong class="mono">${gbp(fin.payout_pence)}</strong>`)
                : (fin.fun_mode ? ' — No coins lost!' : '')}
            </div>
          ` : ''}
        ` : `
          <div style="text-align:center;padding:26px 12px;">
            <div style="font-size:2.4rem;margin-bottom:6px;">🃏</div>
            <div style="font-weight:800;">Place your stake and deal a fresh hand!</div>
          </div>
        `}
      </div>

      <div style="display:flex;gap:8px;justify-content:center;flex-wrap:wrap;margin-top:14px;">
        ${active ? `
          <button class="btn btn-primary" onclick="blackjackAction('hit')" ${casinoState.busy ? 'disabled' : ''}>👊 Hit</button>
          <button class="btn btn-gold" onclick="blackjackAction('stand')" ${casinoState.busy ? 'disabled' : ''}>✋ Stand</button>
          ${active.can_double ? `<button class="btn btn-green" onclick="blackjackAction('double')" ${casinoState.busy ? 'disabled' : ''}>2× Double Down</button>` : ''}
        ` : `
          <button class="btn ${fun ? 'btn-fun' : 'btn-gold'}" onclick="startBlackjack()" ${casinoState.busy ? 'disabled' : ''}>
            ${fun ? `🎮 Deal 4 Fun (Free)` : `🃏 Deal Hand (${gbp(casinoState.stakePence)})`}
          </button>
        `}
      </div>
    </div>
  `;
}

async function startBlackjack() {
  if (casinoState.busy) return;
  casinoState.busy = true;
  casinoState.blackjack.lastFinished = null;
  playCasinoBeep('click');
  try {
    const res = await api('/api/casino/blackjack/start', {
      method: 'POST',
      body: JSON.stringify({ stake_pence: casinoState.stakePence, fun_mode: casinoState.funMode }),
    });
    syncCoinsFromCasino(res);
    if (res.finished) {
      casinoState.blackjack.lastFinished = res;
      const bag = casinoState.funMode ? casinoState.data?.fun_sessions : casinoState.data?.active_sessions;
      if (bag) delete bag.blackjack;
      playCasinoBeep(res.payout_pence > res.stake_pence ? 'win' : 'lose');
      await fetchCasinoState();
    } else {
      await fetchCasinoState();
    }
  } catch (err) {
    toast(err.message, 'error');
  } finally {
    casinoState.busy = false;
    renderCurrentTab();
  }
}

async function blackjackAction(action) {
  if (casinoState.busy) return;
  casinoState.busy = true;
  playCasinoBeep('click');
  try {
    const res = await api('/api/casino/blackjack/action', {
      method: 'POST',
      body: JSON.stringify({ action, fun_mode: casinoState.funMode }),
    });
    syncCoinsFromCasino(res);
    if (res.finished) {
      casinoState.blackjack.lastFinished = res;
      playCasinoBeep(res.payout_pence > res.stake_pence ? 'win' : 'lose');
    }
    await fetchCasinoState();
  } catch (err) {
    toast(err.message, 'error');
  } finally {
    casinoState.busy = false;
    renderCurrentTab();
  }
}

// ============================================================================
// 2. ROULETTE (LARGE ANIMATED 38-POCKET WHEEL + ORBITING IVORY BALL)
// ============================================================================
function buildRouletteWheelSvg(wheelDeg, ballDeg, ballRadius, showBall, lastResult, spinning) {
  const cx = 160;
  const cy = 160;
  const n = ROULETTE_ORDER.length;
  const sliceDeg = 360 / n;
  const outerR = 122;
  const innerR = 76;
  const textR = 109;

  let slicesSvg = '';
  for (let i = 0; i < n; i++) {
    const label = ROULETTE_ORDER[i];
    const fill = (label === '0' || label === '00') ? '#15803d' : ROULETTE_REDS.has(label) ? '#dc2626' : '#0f172a';
    const midDeg = i * sliceDeg;
    const a0 = ((midDeg - sliceDeg / 2) - 90) * (Math.PI / 180);
    const a1 = ((midDeg + sliceDeg / 2) - 90) * (Math.PI / 180);
    const x1 = cx + outerR * Math.cos(a0);
    const y1 = cy + outerR * Math.sin(a0);
    const x2 = cx + outerR * Math.cos(a1);
    const y2 = cy + outerR * Math.sin(a1);
    const x3 = cx + innerR * Math.cos(a1);
    const y3 = cy + innerR * Math.sin(a1);
    const x4 = cx + innerR * Math.cos(a0);
    const y4 = cy + innerR * Math.sin(a0);

    const d = `M ${x1.toFixed(2)} ${y1.toFixed(2)} A ${outerR} ${outerR} 0 0 1 ${x2.toFixed(2)} ${y2.toFixed(2)} L ${x3.toFixed(2)} ${y3.toFixed(2)} A ${innerR} ${innerR} 0 0 0 ${x4.toFixed(2)} ${y4.toFixed(2)} Z`;
    const isHit = !spinning && lastResult && (
      lastResult.pocket === label || (lastResult.pocket === '000' && label === '00')
    );

    slicesSvg += `<path d="${d}" fill="${fill}" stroke="${isHit ? '#fde047' : '#d4af37'}" stroke-width="${isHit ? '2.2' : '0.8'}" />`;
    slicesSvg += `<text x="${cx}" y="${cy - textR}" fill="#ffffff" font-size="8.2" font-weight="800" font-family="Space Grotesk, sans-serif" text-anchor="middle" dominant-baseline="central" transform="rotate(${midDeg.toFixed(2)} ${cx} ${cy})">${label}</text>`;
  }

  // 8 brass diamond ball deflectors along the outer mahogany bowl
  let deflectorsSvg = '';
  for (let i = 0; i < 8; i++) {
    const deg = i * 45 + 22.5;
    deflectorsSvg += `<polygon points="${cx},${cy - 135} ${cx + 4},${cy - 130} ${cx},${cy - 125} ${cx - 4},${cy - 130}" fill="#f59e0b" stroke="#78350f" stroke-width="0.7" transform="rotate(${deg} ${cx} ${cy})" />`;
  }

  const hubColor = !spinning && lastResult
    ? (lastResult.color === 'red' ? '#dc2626' : lastResult.color === 'green' ? '#15803d' : '#111827')
    : '#1e293b';

  return `
    <svg id="roul-svg" class="roulette-svg" viewBox="0 0 320 320" aria-label="Roulette Wheel">
      <defs>
        <radialGradient id="roulWood" cx="50%" cy="50%" r="50%">
          <stop offset="76%" stop-color="#451a03"/>
          <stop offset="88%" stop-color="#78350f"/>
          <stop offset="96%" stop-color="#92400e"/>
          <stop offset="100%" stop-color="#290f02"/>
        </radialGradient>
        <radialGradient id="roulGold" cx="38%" cy="35%" r="65%">
          <stop offset="0%" stop-color="#fef08a"/>
          <stop offset="45%" stop-color="#d97706"/>
          <stop offset="100%" stop-color="#78350f"/>
        </radialGradient>
        <radialGradient id="roulBallGrad" cx="35%" cy="30%" r="70%">
          <stop offset="0%" stop-color="#ffffff"/>
          <stop offset="65%" stop-color="#e2e8f0"/>
          <stop offset="100%" stop-color="#94a3b8"/>
        </radialGradient>
      </defs>

      <!-- Outer mahogany wooden rim & ball track -->
      <circle cx="${cx}" cy="${cy}" r="156" fill="url(#roulWood)" stroke="#d97706" stroke-width="3.5" />
      <circle cx="${cx}" cy="${cy}" r="141" fill="none" stroke="#b45309" stroke-width="1.5" opacity="0.75" />
      <circle cx="${cx}" cy="${cy}" r="126" fill="#0b1320" stroke="#f59e0b" stroke-width="1.8" />
      ${deflectorsSvg}

      <!-- Spinning pocket ring & golden turret -->
      <g id="roul-wheel-group" transform="rotate(${wheelDeg.toFixed(2)} ${cx} ${cy})">
        ${slicesSvg}
        <circle cx="${cx}" cy="${cy}" r="76" fill="#064e3b" stroke="#f59e0b" stroke-width="2.5" />
        <circle cx="${cx}" cy="${cy}" r="56" fill="#052e16" stroke="#b45309" stroke-width="1.5" />
        <!-- 4-spoke brass turret arms -->
        <line x1="${cx - 48}" y1="${cy}" x2="${cx + 48}" y2="${cy}" stroke="url(#roulGold)" stroke-width="5" stroke-linecap="round" />
        <line x1="${cx}" y1="${cy - 48}" x2="${cx}" y2="${cy + 48}" stroke="url(#roulGold)" stroke-width="5" stroke-linecap="round" />
        <circle cx="${cx - 48}" cy="${cy}" r="4.5" fill="#fde047" />
        <circle cx="${cx + 48}" cy="${cy}" r="4.5" fill="#fde047" />
        <circle cx="${cx}" cy="${cy - 48}" r="4.5" fill="#fde047" />
        <circle cx="${cx}" cy="${cy + 48}" r="4.5" fill="#fde047" />
      </g>

      <!-- Orbiting & dropping ivory roulette ball -->
      <g id="roul-ball-group" transform="rotate(${ballDeg.toFixed(2)} ${cx} ${cy})" style="display:${showBall ? 'inline' : 'none'};">
        <circle id="roul-ball-shadow" cx="${cx + 1.5}" cy="${(cy - ballRadius + 2).toFixed(1)}" r="6.5" fill="rgba(0,0,0,0.45)" />
        <circle id="roul-ball-dot" cx="${cx}" cy="${(cy - ballRadius).toFixed(1)}" r="6.2" fill="url(#roulBallGrad)" stroke="#ffffff" stroke-width="0.8" />
      </g>

      <!-- Fixed center result hub -->
      <circle cx="${cx}" cy="${cy}" r="31" fill="${hubColor}" stroke="#f59e0b" stroke-width="3.5" />
      <text id="roul-hub-text" x="${cx}" y="${cy}" fill="#ffffff" font-size="${!spinning && lastResult ? '20' : '22'}" font-weight="900" font-family="Space Grotesk, sans-serif" text-anchor="middle" dominant-baseline="central">
        ${spinning ? '•••' : lastResult ? esc(lastResult.pocket) : '🎡'}
      </text>
    </svg>
  `;
}

function renderCasinoRoulette() {
  const r = casinoState.roulette;
  const bets = [
    { id: 'red',    label: '🔴 Red (2×)' },
    { id: 'black',  label: '⚫ Black (2×)' },
    { id: 'even',   label: 'Even (2×)' },
    { id: 'odd',    label: 'Odd (2×)' },
    { id: 'low',    label: '1–18 (2×)' },
    { id: 'high',   label: '19–36 (2×)' },
    { id: 'dozen1', label: '1st 12 (3×)' },
    { id: 'dozen2', label: '2nd 12 (3×)' },
    { id: 'dozen3', label: '3rd 12 (3×)' },
    { id: 'straight', label: '🎯 Straight # (35×)' },
  ];

  return `
    <div class="card casino-table-card">
      <div style="display:flex;justify-content:space-between;align-items:center;gap:8px;flex-wrap:wrap;margin-bottom:10px;">
        <div>
          <h2 style="font-size:1.15rem;font-weight:800;margin:0;">🎡 Roulette</h2>
          <div class="muted-xs">Double-Zero wheel (0 &amp; 00) • Pick a bet and spin the wheel!</div>
        </div>
        ${r.history.length ? `
          <div style="display:flex;gap:4px;align-items:center;flex-wrap:wrap;">
            ${r.history.slice(0, 8).map(h => `<span class="roul-chip is-${h.color}">${esc(h.pocket)}</span>`).join('')}
          </div>
        ` : ''}
      </div>

      ${renderStakeBarHtml(r.spinning)}

      <div class="casino-felt" style="text-align:center;">
        <div class="roulette-wheel-wrap">
          ${buildRouletteWheelSvg(r.wheelDeg, r.ballDeg, r.ballRadius, r.showBall, r.lastResult, r.spinning)}
        </div>

        ${r.lastResult && !r.spinning ? `
          <div class="casino-result-banner ${r.lastResult.won ? 'is-win' : 'is-lose'}" style="margin-top:10px;">
            ${r.lastResult.fun_mode ? '<span class="fun-inline-tag">🎮 4 FUN</span> ' : ''}Landed <strong>${esc(r.lastResult.pocket)} (${esc(r.lastResult.color.toUpperCase())})</strong> —
            ${r.lastResult.won
              ? (r.lastResult.fun_mode
                  ? `Would have won <strong class="mono">${gbp(r.lastResult.payout_pence)}</strong> (not credited)!`
                  : `🎉 Won <strong class="mono">${gbp(r.lastResult.payout_pence)}</strong>!`)
              : (r.lastResult.fun_mode ? 'No win this spin (no coins lost).' : 'No win this spin.')}
          </div>
        ` : ''}

        <div class="roulette-bet-grid" style="margin-top:14px;">
          ${bets.map(b => `
            <button type="button" class="btn btn-sm ${r.betType === b.id ? 'btn-primary' : ''}"
                    onclick="casinoState.roulette.betType='${b.id}';renderCurrentTab();" ${r.spinning ? 'disabled' : ''}>
              ${b.label}
            </button>
          `).join('')}
        </div>

        ${r.betType === 'straight' ? `
          <div style="margin-top:10px;display:flex;justify-content:center;align-items:center;gap:8px;">
            <label class="muted-xs" style="font-weight:700;">Pick Number (0–36):</label>
            <input type="number" min="0" max="36" value="${r.betNumber}" style="width:90px;text-align:center;"
                   onchange="casinoState.roulette.betNumber=Math.max(0,Math.min(36,Number(this.value)||0));" />
          </div>
        ` : ''}
      </div>

      <div style="text-align:center;margin-top:14px;">
        <button class="btn ${casinoState.funMode ? 'btn-fun' : 'btn-gold'}" style="min-width:210px;" onclick="spinRoulette()" ${r.spinning ? 'disabled' : ''}>
          ${r.spinning ? '🎡 Ball Spinning…' : (casinoState.funMode ? '🎮 Spin 4 Fun (Free)' : `🎡 Spin Wheel (${gbp(casinoState.stakePence)})`)}
        </button>
      </div>
    </div>
  `;
}

async function spinRoulette() {
  const r = casinoState.roulette;
  if (r.spinning) return;
  r.spinning = true;
  r.showBall = true;
  playCasinoBeep('click');
  renderCurrentTab();

  let res;
  try {
    res = await api('/api/casino/roulette/spin', {
      method: 'POST',
      body: JSON.stringify({
        stake_pence: casinoState.stakePence,
        bet_type: r.betType,
        bet_number: r.betNumber,
        fun_mode: casinoState.funMode,
      }),
    });
  } catch (err) {
    r.spinning = false;
    toast(err.message, 'error');
    renderCurrentTab();
    return;
  }

  // Exact target pocket index on the 38-pocket American wheel
  const lookupPocket = res.pocket === '000' ? '00' : String(res.pocket);
  const pocketIdx = Math.max(0, ROULETTE_ORDER.indexOf(lookupPocket));
  const sliceDeg = 360 / ROULETTE_ORDER.length;
  const pocketLocalDeg = pocketIdx * sliceDeg;

  const startWheel = r.wheelDeg % 360;
  const endWheel = startWheel + 3 * 360 + Math.random() * 360;

  // Ball orbits counter-clockwise and drops directly into the winning pocket!
  const finalPocketWorld = endWheel + pocketLocalDeg;
  const startBall = (r.ballDeg % 360) + 180;
  const kTurns = Math.ceil((startBall - finalPocketWorld) / 360) + 5;
  const endBall = finalPocketWorld + (startBall - finalPocketWorld > 0 ? 0 : 0) - kTurns * 360;
  // Normalize so ball moves strictly counter-clockwise ~5-6 turns to land EXACTLY at finalPocketWorld (mod 360)
  const modDiff = (((startBall - finalPocketWorld) % 360) + 360) % 360;
  const exactEndBall = startBall - (5 * 360 + modDiff);

  const duration = 3100;
  const t0 = performance.now();
  let lastTickStep = -1;

  const easeOutCubic = t => 1 - Math.pow(1 - t, 3);
  const easeOutQuart = t => 1 - Math.pow(1 - t, 4);

  const animate = (now) => {
    const t = Math.max(0, Math.min(1, (now - t0) / duration));
    const wEase = easeOutCubic(t);
    const curWheel = startWheel + (endWheel - startWheel) * wEase;

    let curBall;
    let curRadius;
    if (t < 0.62) {
      // Fast counter-clockwise orbit along the outer mahogany track
      const u = t / 0.86;
      curBall = startBall + (exactEndBall - startBall) * easeOutQuart(u);
      curRadius = 134;
      const tickStep = Math.floor(t * 22);
      if (tickStep !== lastTickStep && tickStep % 2 === 0) {
        lastTickStep = tickStep;
        playCasinoBeep('tick', tickStep);
      }
    } else if (t < 0.86) {
      // Ball drops inward past the brass deflectors with a realistic bounce
      const dropU = (t - 0.62) / 0.24;
      const u = t / 0.86;
      const freeBall = startBall + (exactEndBall - startBall) * easeOutQuart(u);
      const lockedPocketAngle = curWheel + pocketLocalDeg;
      // Smoothly blend angle onto the exact pocket during drop
      const normDiff = ((((lockedPocketAngle - freeBall) % 360) + 540) % 360) - 180;
      curBall = freeBall + normDiff * Math.pow(dropU, 2.2);
      const bounce = Math.abs(Math.sin(dropU * Math.PI * 2.5)) * (1 - dropU) * 11;
      curRadius = 134 - (134 - 92) * dropU + bounce;
      const tickStep = Math.floor(dropU * 6) + 100;
      if (tickStep !== lastTickStep) {
        lastTickStep = tickStep;
        playCasinoBeep('tick', tickStep);
      }
    } else {
      // Settled inside the winning pocket, riding smoothly with the wheel to a stop
      curBall = curWheel + pocketLocalDeg;
      curRadius = 92;
    }

    r.wheelDeg = curWheel;
    r.ballDeg = curBall;
    r.ballRadius = curRadius;

    const wEl = document.getElementById('roul-wheel-group');
    const bGrp = document.getElementById('roul-ball-group');
    const bDot = document.getElementById('roul-ball-dot');
    const bShd = document.getElementById('roul-ball-shadow');
    if (wEl) wEl.setAttribute('transform', `rotate(${curWheel.toFixed(2)} 160 160)`);
    if (bGrp) {
      bGrp.style.display = 'inline';
      bGrp.setAttribute('transform', `rotate(${curBall.toFixed(2)} 160 160)`);
    }
    if (bDot) bDot.setAttribute('cy', (160 - curRadius).toFixed(1));
    if (bShd) bShd.setAttribute('cy', (160 - curRadius + 2).toFixed(1));

    if (t < 1) {
      r.rafId = requestAnimationFrame(animate);
    } else {
      r.rafId = null;
      r.spinning = false;
      r.lastResult = res;
      r.history.unshift({ pocket: res.pocket, color: res.color });
      syncCoinsFromCasino(res);
      playCasinoBeep(res.won ? 'win' : 'lose');
      fetchCasinoState().then(() => renderCurrentTab());
    }
  };

  r.rafId = requestAnimationFrame(animate);
}

// ============================================================================
// 3. CLASSIC 3-REEL SLOT MACHINE (PULLING LEVER ARM + ROLLING DRUM REELS)
// ============================================================================
function getSlotNeighborSymbol(sym, offset) {
  const idx = SLOT_SYMBOLS.indexOf(sym);
  const base = idx >= 0 ? idx : 0;
  return SLOT_SYMBOLS[(base + offset + SLOT_SYMBOLS.length) % SLOT_SYMBOLS.length];
}

function renderCasinoSlots() {
  const s = casinoState.slots;
  const bulbsTop = Array.from({ length: 11 }, (_, i) => `<span class="slot-bulb" style="--bi:${i};"></span>`).join('');
  return `
    <div class="card casino-table-card">
      <div style="margin-bottom:10px;">
        <h2 style="font-size:1.15rem;font-weight:800;margin:0;">🎰 HouseQuest 777 Slots</h2>
        <div class="muted-xs">Pull the lever arm (click or drag down) or press SPIN!</div>
      </div>

      ${renderStakeBarHtml(s.spinning)}

      <div class="casino-felt" style="text-align:center;">
        <div class="slot-machine-stage ${s.spinning ? 'is-spinning' : ''} ${s.winFlash && !s.spinning ? 'is-winning' : ''}">
          <!-- Classic Arcade Cabinet -->
          <div class="slot-cabinet">
            <!-- Marquee Crown with Chase Bulbs -->
            <div class="slot-marquee">
              <div class="slot-bulb-row">${bulbsTop}</div>
              <div class="slot-marquee-title">★ 777 JACKPOT ★</div>
            </div>

            <!-- Recessed Chrome Glass Drum Window -->
            <div class="slot-window-bezel">
              <div class="slot-payline-arrow left">▶</div>
              <div class="slot-payline-arrow right">◀</div>
              <div class="slot-payline-bar"></div>
              <div class="slot-window-grid">
                ${[0, 1, 2].map(col => {
                  const cur = s.reels[col] || '7️⃣';
                  const prev = getSlotNeighborSymbol(cur, -1);
                  const next = getSlotNeighborSymbol(cur, 1);
                  return `
                    <div class="slot-reel-col" id="slot-col-${col}">
                      <div class="slot-reel-strip" id="slot-strip-${col}" style="transform:translateY(-42px);">
                        <div class="slot-sym">${prev}</div>
                        <div class="slot-sym">${cur}</div>
                        <div class="slot-sym">${next}</div>
                      </div>
                      <div class="slot-drum-shade"></div>
                    </div>
                  `;
                }).join('')}
              </div>
            </div>

            <!-- Mini Built-In Paytable Strip -->
            <div class="slot-paytable-strip">
              <span>7️⃣×3 <b>25×</b></span>
              <span>👑×3 <b>10×</b></span>
              <span>💎×3 <b>5×</b></span>
              <span>🔔×3 <b>3×</b></span>
              <span>🧹×3 <b>2×</b></span>
              <span>🍒/🍋 <b>1.4×</b></span>
              <span>Hi-Pair <b>0.6×</b></span>
            </div>

            <!-- Chrome Coin Tray -->
            <div class="slot-coin-tray">
              <div class="slot-coin-slot"></div>
            </div>
          </div>

          <!-- Mechanical Pulling Arm (Click OR Drag Down!) -->
          <div id="slot-arm-assembly" class="slot-arm-assembly ${s.armPulled ? 'is-pulled' : ''}" title="Click or pull down to spin!">
            <div class="slot-arm-mount"></div>
            <div class="slot-arm-pivot" id="slot-arm-pivot">
              <div class="slot-arm-shaft"></div>
              <button type="button" id="slot-arm-knob" class="slot-arm-knob" aria-label="Pull slot machine arm" ${s.spinning ? 'disabled' : ''}>
                <span class="slot-arm-shine"></span>
              </button>
            </div>
            <div class="slot-arm-hint">${s.spinning ? 'ROLLING' : 'PULL'}</div>
          </div>
        </div>

        ${s.lastMsg && !s.spinning ? `<div class="casino-result-banner ${s.lastWin ? 'is-win' : 'is-lose'}" style="margin-top:14px;">${esc(s.lastMsg)}</div>` : ''}
      </div>

      <div style="text-align:center;margin-top:14px;">
        <button class="btn ${casinoState.funMode ? 'btn-fun' : 'btn-gold'}" style="min-width:210px;font-size:1rem;" onclick="pullSlotArmAndSpin()" ${s.spinning ? 'disabled' : ''}>
          ${s.spinning ? '🎰 Reels Rolling…' : (casinoState.funMode ? '🎮 PULL 4 FUN (Free)' : `🎰 PULL LEVER (${gbp(casinoState.stakePence)})`)}
        </button>
      </div>
    </div>
  `;
}

function bindSlotLeverDrag() {
  const knob = document.getElementById('slot-arm-knob');
  const pivot = document.getElementById('slot-arm-pivot');
  const asm = document.getElementById('slot-arm-assembly');
  if (!knob || !pivot || !asm || knob.dataset.dragBound === '1') return;
  knob.dataset.dragBound = '1';

  let dragging = false;
  let startY = 0;
  let maxPull = 0;

  knob.addEventListener('pointerdown', (ev) => {
    if (casinoState.slots.spinning) return;
    ev.preventDefault();
    dragging = true;
    startY = ev.clientY;
    maxPull = 0;
    try { knob.setPointerCapture(ev.pointerId); } catch {}
    pivot.style.transition = 'none';
  });

  knob.addEventListener('pointermove', (ev) => {
    if (!dragging) return;
    const dy = Math.max(0, Math.min(82, ev.clientY - startY));
    maxPull = Math.max(maxPull, dy);
    const pct = dy / 82;
    pivot.style.setProperty('--pull-deg', `${(pct * 112).toFixed(1)}deg`);
    pivot.style.setProperty('--knob-scale', `${(1 + Math.sin(pct * Math.PI) * 0.16).toFixed(3)}`);
  });

  const release = () => {
    if (!dragging) return;
    dragging = false;
    pivot.style.transition = '';
    pivot.style.removeProperty('--pull-deg');
    pivot.style.removeProperty('--knob-scale');
    // Trigger spin on either a downward drag OR a quick tap/click on the red ball!
    if (maxPull >= 16 || maxPull < 6) {
      pullSlotArmAndSpin(maxPull >= 16);
    }
  };

  knob.addEventListener('pointerup', release);
  knob.addEventListener('pointercancel', release);
}

function pullSlotArmAndSpin(alreadyDragged = false) {
  if (casinoState.slots.spinning) return;
  const asm = document.getElementById('slot-arm-assembly');
  playCasinoBeep('lever');
  if (!alreadyDragged && asm) {
    asm.classList.add('is-pulled');
    setTimeout(() => asm.classList.remove('is-pulled'), 360);
  }
  spinSlots();
}

async function spinSlots() {
  const s = casinoState.slots;
  if (s.spinning) return;
  s.spinning = true;
  s.winFlash = false;
  s.lastMsg = '';

  const prevReels = [...s.reels];
  // Disable buttons cleanly without re-creating DOM mid-pull
  const stage = document.querySelector('.slot-machine-stage');
  if (stage) {
    stage.classList.add('is-spinning');
    stage.classList.remove('is-winning');
  }
  const spinBtns = document.querySelectorAll('.casino-table-card button');
  spinBtns.forEach(b => { b.disabled = true; });

  let res;
  try {
    res = await api('/api/casino/slots/spin', {
      method: 'POST',
      body: JSON.stringify({ stake_pence: casinoState.stakePence, fun_mode: casinoState.funMode }),
    });
  } catch (err) {
    s.spinning = false;
    toast(err.message, 'error');
    renderCurrentTab();
    return;
  }

  // Build tall vertical drum strips for each of the 3 reels ending on [prev, target, next]
  const CELL_H = 68;
  const VIEW_CENTER = 60;
  const suspense = res.reels[0] === res.reels[1];
  const durations = [1050, 1600, suspense ? 2450 : 2100];
  const counts = [16, 24, suspense ? 36 : 30];

  const reelConfigs = [0, 1, 2].map(col => {
    const stripEl = document.getElementById(`slot-strip-${col}`);
    const colEl = document.getElementById(`slot-col-${col}`);
    const oldSym = prevReels[col] || '7️⃣';
    const targetSym = res.reels[col];
    const items = [getSlotNeighborSymbol(oldSym, -1), oldSym];
    for (let i = 0; i < counts[col]; i++) {
      items.push(SLOT_SYMBOLS[(col * 3 + i + Math.floor(Math.random() * SLOT_SYMBOLS.length)) % SLOT_SYMBOLS.length]);
    }
    items.push(getSlotNeighborSymbol(targetSym, -1));
    items.push(targetSym);
    items.push(getSlotNeighborSymbol(targetSym, 1));

    if (stripEl) {
      stripEl.innerHTML = items.map(sym => `<div class="slot-sym">${sym}</div>`).join('');
      stripEl.style.transform = `translateY(${VIEW_CENTER - (1 * CELL_H + CELL_H / 2)}px)`;
    }
    const startY = VIEW_CENTER - (1 * CELL_H + CELL_H / 2); // -42px
    const targetIdx = items.length - 2;
    const endY = VIEW_CENTER - (targetIdx * CELL_H + CELL_H / 2);
    return { col, stripEl, colEl, startY, endY, duration: durations[col], locked: false };
  });

  const t0 = performance.now();
  let lastTickAt = 0;

  // Smooth quintic deceleration with tiny mechanical overshoot settle at the end
  const easeReel = (u) => {
    if (u >= 1) return 1;
    const c1 = 0.85;
    const c3 = c1 + 1;
    return 1 + c3 * Math.pow(u - 1, 3) + c1 * Math.pow(u - 1, 2);
  };

  const animate = (now) => {
    const elapsed = Math.max(0, now - t0);
    let allDone = true;

    if (now - lastTickAt > 78 && elapsed < durations[2] - 120) {
      lastTickAt = now;
      playCasinoBeep('tick', Math.floor(elapsed / 80));
    }

    for (const rc of reelConfigs) {
      const u = Math.max(0, Math.min(1, elapsed / rc.duration));
      const eased = easeReel(u);
      const y = rc.startY + (rc.endY - rc.startY) * eased;
      if (rc.stripEl) {
        rc.stripEl.style.transform = `translateY(${y.toFixed(1)}px)`;
      }
      if (u < 1) {
        allDone = false;
      } else if (!rc.locked) {
        rc.locked = true;
        playCasinoBeep('clunk', rc.col);
        if (rc.colEl) {
          rc.colEl.classList.add('is-locked');
          setTimeout(() => rc.colEl && rc.colEl.classList.remove('is-locked'), 280);
        }
      }
    }

    if (!allDone) {
      s.rafId = requestAnimationFrame(animate);
    } else {
      s.rafId = null;
      s.spinning = false;
      s.reels = res.reels;
      s.lastWin = res.payout_pence >= res.stake_pence;
      s.winFlash = res.payout_pence > 0;
      s.lastMsg = res.fun_mode
        ? (res.payout_pence > 0
            ? `🎮 4 Fun: ${res.label} — Would have won ${gbp(res.payout_pence)} (${res.mult}×, not credited)!`
            : `🎮 4 Fun: No match (no coins lost)`)
        : (res.payout_pence > 0
            ? `${res.label} — Won ${gbp(res.payout_pence)} (${res.mult}×)!`
            : `No match (-${gbp(res.stake_pence)})`);
      syncCoinsFromCasino(res);
      playCasinoBeep(res.payout_pence >= res.stake_pence ? 'win' : 'lose');
      fetchCasinoState().then(() => renderCurrentTab());
    }
  };

  s.rafId = requestAnimationFrame(animate);
}

// ============================================================================
// 4. MINES (5x5 GRID)
// ============================================================================
function renderCasinoMines() {
  const active = getActiveCasinoSession('mines');
  const fin = casinoState.mines.lastFinished;
  const fun = casinoState.funMode;
  const revealedSet = new Set(active ? active.revealed : (fin?.revealed || []));
  const minesSet = new Set(active ? [] : (fin?.mines || []));

  return `
    <div class="card casino-table-card">
      <div style="display:flex;justify-content:space-between;align-items:center;gap:8px;flex-wrap:wrap;margin-bottom:10px;">
        <div>
          <h2 style="font-size:1.15rem;font-weight:800;margin:0;">💣 Mines (5×5 Grid)</h2>
          <div class="muted-xs">Uncover safe gems for rising multipliers — cash out anytime before hitting a bomb!</div>
        </div>
        <div style="display:flex;gap:5px;align-items:center;">
          <span class="muted-xs" style="font-weight:700;">Bombs:</span>
          ${[3, 5, 10, 15].map(n => `
            <button type="button" class="btn btn-xs ${(active ? active.mine_count : casinoState.mines.mineCount) === n ? 'btn-primary' : ''}"
                    onclick="casinoState.mines.mineCount=${n};renderCurrentTab();" ${active ? 'disabled' : ''}>${n}💣</button>
          `).join('')}
        </div>
      </div>

      ${renderStakeBarHtml(Boolean(active))}

      <div class="casino-felt" style="text-align:center;">
        ${active ? `
          <div style="display:flex;justify-content:center;gap:12px;flex-wrap:wrap;margin-bottom:10px;font-size:0.86rem;">
            <span>Current: <strong class="mono text-gold">${active.current_mult}×</strong></span>
            <span>Next Gem: <strong class="mono" style="color:var(--text-green);">${active.next_mult}×</strong></span>
            <span>Cashout: <strong class="mono text-gold">${gbp(active.cashout_pence)}</strong></span>
          </div>
        ` : ''}

        <div class="mines-grid">
          ${Array.from({ length: 25 }, (_, idx) => {
            const isGem = revealedSet.has(idx);
            const isBomb = minesSet.has(idx);
            const isHitBomb = fin && fin.hit_mine && fin.tile === idx;
            return `
              <button type="button"
                      class="mine-tile ${isGem ? 'is-gem' : ''} ${isBomb ? 'is-bomb' : ''} ${isHitBomb ? 'is-exploded' : ''}"
                      onclick="revealMineTile(${idx})"
                      ${!active || isGem || casinoState.busy ? 'disabled' : ''}>
                ${isGem ? '💎' : isBomb ? '💣' : ''}
              </button>
            `;
          }).join('')}
        </div>

        ${!active && fin ? `
          <div class="casino-result-banner ${fin.hit_mine ? 'is-lose' : 'is-win'}" style="margin-top:12px;">
            ${fin.fun_mode ? '<span class="fun-inline-tag">🎮 4 FUN</span> ' : ''}${fin.hit_mine
              ? (fin.fun_mode ? '💥 BOOM! Hit a mine (no coins lost).' : `💥 BOOM! Hit a mine (-${gbp(fin.stake_pence)}).`)
              : (fin.fun_mode
                  ? `💎 Finished at ${fin.current_mult}× — Would have won <strong class="mono">${gbp(fin.payout_pence)}</strong> (not credited)!`
                  : `💎 Cashed out at ${fin.current_mult}× for <strong class="mono">${gbp(fin.payout_pence)}</strong>!`)}
          </div>
        ` : ''}
      </div>

      <div style="display:flex;justify-content:center;gap:10px;flex-wrap:wrap;margin-top:14px;">
        ${active ? `
          <button class="btn ${fun ? 'btn-fun' : 'btn-green'}" onclick="cashoutMines()" ${!active.revealed.length || casinoState.busy ? 'disabled' : ''}>
            ${fun ? `🎮 Finish 4 Fun (Would Win ${gbp(active.cashout_pence)})` : `💰 Cash Out ${gbp(active.cashout_pence)}`}
          </button>
        ` : `
          <button class="btn ${fun ? 'btn-fun' : 'btn-gold'}" onclick="startMines()" ${casinoState.busy ? 'disabled' : ''}>
            ${fun ? `🎮 Start Mines 4 Fun (Free • ${casinoState.mines.mineCount} Bombs)` : `💣 Start Mines (${gbp(casinoState.stakePence)} • ${casinoState.mines.mineCount} Bombs)`}
          </button>
        `}
      </div>
    </div>
  `;
}

async function startMines() {
  if (casinoState.busy) return;
  casinoState.busy = true;
  casinoState.mines.lastFinished = null;
  playCasinoBeep('click');
  try {
    const res = await api('/api/casino/mines/start', {
      method: 'POST',
      body: JSON.stringify({ stake_pence: casinoState.stakePence, mine_count: casinoState.mines.mineCount, fun_mode: casinoState.funMode }),
    });
    syncCoinsFromCasino(res);
    await fetchCasinoState();
  } catch (err) {
    toast(err.message, 'error');
  } finally {
    casinoState.busy = false;
    renderCurrentTab();
  }
}

async function revealMineTile(tile) {
  if (casinoState.busy) return;
  casinoState.busy = true;
  try {
    const res = await api('/api/casino/mines/reveal', {
      method: 'POST',
      body: JSON.stringify({ tile, fun_mode: casinoState.funMode }),
    });
    if (res.hit_mine || res.cleared_all) {
      casinoState.mines.lastFinished = res;
      syncCoinsFromCasino(res);
      playCasinoBeep(res.hit_mine ? 'lose' : 'win');
    } else {
      playCasinoBeep('click');
    }
    await fetchCasinoState();
  } catch (err) {
    toast(err.message, 'error');
  } finally {
    casinoState.busy = false;
    renderCurrentTab();
  }
}

async function cashoutMines() {
  if (casinoState.busy) return;
  casinoState.busy = true;
  try {
    const res = await api('/api/casino/mines/cashout', { method: 'POST', body: JSON.stringify({ fun_mode: casinoState.funMode }) });
    casinoState.mines.lastFinished = res;
    syncCoinsFromCasino(res);
    playCasinoBeep('win');
    await fetchCasinoState();
  } catch (err) {
    toast(err.message, 'error');
  } finally {
    casinoState.busy = false;
    renderCurrentTab();
  }
}

// ============================================================================
// 5. PLINKO (ANIMATED BALL DROP WITH PARABOLIC PEG BOUNCES & PEG FLASHES)
// ============================================================================
function getPlinkoGeometry(rows) {
  const w = 380;
  const h = rows === 12 ? 290 : 225;
  const topY = 26;
  const bottomY = h - 18;
  const rowGap = (bottomY - topY) / rows;
  const colGap = (w - 44) / (rows + 2);
  return { w, h, topY, bottomY, rowGap, colGap };
}

function getPlinkoPegPos(rows, r, c) {
  const { w, topY, rowGap, colGap } = getPlinkoGeometry(rows);
  const count = r + 3;
  const rowWidth = (count - 1) * colGap;
  const startX = (w - rowWidth) / 2;
  return {
    x: startX + c * colGap,
    y: topY + r * rowGap,
  };
}

function renderCasinoPlinko() {
  const p = casinoState.plinko;
  const rows = p.rows;
  const last = p.lastDrop;
  const { w, h, topY, bottomY, colGap } = getPlinkoGeometry(rows);

  let pegsSvg = '';
  for (let r = 0; r < rows; r++) {
    const count = r + 3;
    for (let c = 0; c < count; c++) {
      const pos = getPlinkoPegPos(rows, r, c);
      pegsSvg += `<circle id="plinko-peg-${r}-${c}" class="plinko-peg" cx="${pos.x.toFixed(1)}" cy="${pos.y.toFixed(1)}" r="3.6" fill="#cbd5e1" />`;
    }
  }

  let staticTrail = '';
  let staticBall = '';
  if (!p.animating && last && last.rows === rows && Array.isArray(last.path)) {
    let rights = 0;
    const pts = [`${(w / 2).toFixed(1)},${(topY - 14).toFixed(1)}`];
    for (let r = 0; r < rows; r++) {
      const peg = getPlinkoPegPos(rows, r, rights + 1);
      pts.push(`${peg.x.toFixed(1)},${(peg.y - 6).toFixed(1)}`);
      rights += last.path[r];
    }
    const endX = w / 2 + (rights - rows / 2) * colGap;
    pts.push(`${endX.toFixed(1)},${bottomY.toFixed(1)}`);
    staticTrail = pts.join(' ');
    staticBall = `<circle id="plinko-live-ball" cx="${endX.toFixed(1)}" cy="${bottomY.toFixed(1)}" r="7" fill="#facc15" stroke="#ffffff" stroke-width="2" />`;
  } else {
    staticBall = `<circle id="plinko-live-ball" cx="${(w / 2).toFixed(1)}" cy="${(topY - 14).toFixed(1)}" r="7" fill="#facc15" stroke="#ffffff" stroke-width="2" style="display:${p.animating ? 'inline' : 'none'};" />`;
  }

  const buckets = last && last.rows === rows && last.risk === p.risk
    ? last.table
    : (rows === 12
        ? (p.risk === 'high' ? [44, 9.8, 3.1, 1.3, 0.5, 0.2, 0.1, 0.2, 0.5, 1.3, 3.1, 9.8, 44]
          : p.risk === 'low' ? [7.8, 2.9, 1.5, 1.1, 0.9, 0.7, 0.4, 0.7, 0.9, 1.1, 1.5, 2.9, 7.8]
          : [19.5, 5.4, 2.1, 1.2, 0.7, 0.4, 0.2, 0.4, 0.7, 1.2, 2.1, 5.4, 19.5])
        : (p.risk === 'high' ? [21.5, 3.5, 1.3, 0.3, 0.15, 0.3, 1.3, 3.5, 21.5]
          : p.risk === 'low' ? [4.4, 2.0, 1.1, 0.8, 0.45, 0.8, 1.1, 2.0, 4.4]
          : [9.8, 2.7, 1.2, 0.6, 0.3, 0.6, 1.2, 2.7, 9.8]));

  return `
    <div class="card casino-table-card">
      <div style="display:flex;justify-content:space-between;align-items:center;gap:8px;flex-wrap:wrap;margin-bottom:10px;">
        <div>
          <h2 style="font-size:1.15rem;font-weight:800;margin:0;">📍 Plinko Pyramid</h2>
          <div class="muted-xs">Drop chips down the peg board — watch them bounce into the outer multipliers!</div>
        </div>
        <div style="display:flex;gap:5px;flex-wrap:wrap;">
          ${[8, 12].map(r => `<button class="btn btn-xs ${p.rows === r ? 'btn-primary' : ''}" onclick="if(!casinoState.plinko.animating){casinoState.plinko.rows=${r};casinoState.plinko.lastDrop=null;renderCurrentTab();}" ${p.animating ? 'disabled' : ''}>${r} Rows</button>`).join('')}
          ${['low', 'medium', 'high'].map(rk => `<button class="btn btn-xs ${p.risk === rk ? 'btn-gold' : ''}" onclick="if(!casinoState.plinko.animating){casinoState.plinko.risk='${rk}';casinoState.plinko.lastDrop=null;renderCurrentTab();}" ${p.animating ? 'disabled' : ''}>${rk.toUpperCase()}</button>`).join('')}
        </div>
      </div>

      ${renderStakeBarHtml(p.animating)}

      <div class="casino-felt" style="text-align:center;">
        <svg viewBox="0 0 ${w} ${h}" style="width:100%;max-width:440px;display:block;margin:0 auto;">
          <polyline id="plinko-live-trail" points="${staticTrail}" fill="none" stroke="#f59e0b" stroke-width="2.5" stroke-dasharray="4 3" opacity="0.8" />
          ${pegsSvg}
          ${staticBall}
        </svg>
        <div class="plinko-buckets" style="grid-template-columns:repeat(${buckets.length}, minmax(0, 1fr));">
          ${buckets.map((m, idx) => {
            const isHit = !p.animating && last && last.rows === rows && last.slot_index === idx;
            const cls = m >= 5 ? 'b-jackpot' : m >= 1.1 ? 'b-win' : 'b-low';
            return `<div id="plinko-bucket-${idx}" class="plinko-bucket ${cls} ${isHit ? 'is-hit' : ''}">${m}×</div>`;
          }).join('')}
        </div>
        ${!p.animating && last ? `
          <div class="casino-result-banner ${last.payout_pence >= last.stake_pence ? 'is-win' : 'is-lose'}" style="margin-top:10px;">
            ${last.fun_mode ? '<span class="fun-inline-tag">🎮 4 FUN</span> ' : ''}Landed <strong>${last.mult}×</strong> —
            ${last.fun_mode
              ? `Would have won: <strong class="mono">${gbp(last.payout_pence)}</strong> (not credited)`
              : `Payout: <strong class="mono">${gbp(last.payout_pence)}</strong>`}
          </div>
        ` : ''}
      </div>

      <div style="text-align:center;margin-top:14px;">
        <button class="btn ${casinoState.funMode ? 'btn-fun' : 'btn-gold'}" style="min-width:200px;" onclick="dropPlinkoChip()" ${p.animating ? 'disabled' : ''}>
          ${p.animating ? '📍 Dropping…' : (casinoState.funMode ? '🎮 Drop 4 Fun (Free)' : `📍 Drop Chip (${gbp(casinoState.stakePence)})`)}
        </button>
      </div>
    </div>
  `;
}

async function dropPlinkoChip() {
  const p = casinoState.plinko;
  if (p.animating) return;
  p.animating = true;
  p.lastDrop = null;
  playCasinoBeep('click');
  renderCurrentTab();

  let res;
  try {
    res = await api('/api/casino/plinko/drop', {
      method: 'POST',
      body: JSON.stringify({ stake_pence: casinoState.stakePence, rows: p.rows, risk: p.risk, fun_mode: casinoState.funMode }),
    });
  } catch (err) {
    p.animating = false;
    toast(err.message, 'error');
    renderCurrentTab();
    return;
  }

  const rows = res.rows;
  const { w, topY, bottomY, colGap } = getPlinkoGeometry(rows);

  // Build exact peg-to-peg bounce waypoints
  const waypoints = [{ x: w / 2, y: topY - 16, peg: null }];
  let rights = 0;
  for (let r = 0; r < rows; r++) {
    const c = rights + 1;
    const pegPos = getPlinkoPegPos(rows, r, c);
    waypoints.push({ x: pegPos.x, y: pegPos.y - 6.5, peg: { r, c } });
    rights += res.path[r];
  }
  const endX = w / 2 + (rights - rows / 2) * colGap;
  waypoints.push({ x: endX, y: bottomY, peg: null });

  const segDuration = rows === 12 ? 135 : 155; // ms per bounce
  const totalSegments = waypoints.length - 1;
  const totalDuration = totalSegments * segDuration;
  const t0 = performance.now();
  let lastFlashedSeg = -1;
  const trailPts = [`${waypoints[0].x.toFixed(1)},${waypoints[0].y.toFixed(1)}`];

  const animate = (now) => {
    const elapsed = Math.max(0, now - t0);
    const segIdx = Math.max(0, Math.min(totalSegments - 1, Math.floor(elapsed / segDuration)));
    const u = Math.max(0, Math.min(1, (elapsed - segIdx * segDuration) / segDuration));

    const a = waypoints[segIdx];
    const b = waypoints[segIdx + 1];

    // Flash the peg when we bounce off it
    if (segIdx !== lastFlashedSeg) {
      lastFlashedSeg = segIdx;
      if (a.peg) {
        playCasinoBeep('plink', a.peg.r);
        trailPts.push(`${a.x.toFixed(1)},${a.y.toFixed(1)}`);
        const pegEl = document.getElementById(`plinko-peg-${a.peg.r}-${a.peg.c}`);
        if (pegEl) {
          pegEl.setAttribute('fill', '#facc15');
          pegEl.setAttribute('r', '5.8');
          setTimeout(() => {
            if (pegEl) {
              pegEl.setAttribute('fill', '#cbd5e1');
              pegEl.setAttribute('r', '3.6');
            }
          }, 220);
        }
      }
    }

    // Parabolic bounce arc: small upward pop off each peg, then smooth gravity fall
    const arcHeight = segIdx === 0 ? 0 : 12;
    const bx = a.x + (b.x - a.x) * u;
    const by = a.y + (b.y - a.y) * (u * u) - Math.sin(u * Math.PI) * arcHeight;

    const ballEl = document.getElementById('plinko-live-ball');
    const trailEl = document.getElementById('plinko-live-trail');
    if (ballEl) {
      ballEl.style.display = 'inline';
      ballEl.setAttribute('cx', bx.toFixed(1));
      ballEl.setAttribute('cy', by.toFixed(1));
    }
    if (trailEl) {
      trailEl.setAttribute('points', [...trailPts, `${bx.toFixed(1)},${by.toFixed(1)}`].join(' '));
    }

    if (elapsed < totalDuration) {
      p.rafId = requestAnimationFrame(animate);
    } else {
      p.rafId = null;
      p.animating = false;
      p.lastDrop = res;
      syncCoinsFromCasino(res);
      playCasinoBeep(res.payout_pence >= res.stake_pence ? 'win' : 'lose');
      fetchCasinoState().then(() => renderCurrentTab());
    }
  };

  p.rafId = requestAnimationFrame(animate);
}

// ============================================================================
// 6. HI-LO STREAK
// ============================================================================
function renderCasinoHiLo() {
  const active = getActiveCasinoSession('hilo');
  const fin = casinoState.hilo.lastFinished;
  const fun = casinoState.funMode;

  return `
    <div class="card casino-table-card">
      <div style="margin-bottom:10px;">
        <h2 style="font-size:1.15rem;font-weight:800;margin:0;">🃏 Hi-Lo Card Streak</h2>
        <div class="muted-xs">Guess Higher or Lower (Ace = low, King = high; ties end the streak) — chain streaks and cash out!</div>
      </div>

      ${renderStakeBarHtml(Boolean(active))}

      <div class="casino-felt" style="text-align:center;">
        ${active ? `
          <div style="margin-bottom:10px;font-size:0.86rem;">
            Streak: <strong>${active.streak}</strong> • Multiplier: <strong class="mono text-gold">${active.current_mult}×</strong>
            ${active.cashout_pence ? ` • Cashout: <strong class="mono" style="color:var(--text-green);">${gbp(active.cashout_pence)}</strong>` : ''}
          </div>
          <div class="card-hand-row" style="justify-content:center;margin-bottom:12px;">
            ${renderPlayingCardHtml(active.current_card)}
          </div>
          <div style="display:flex;justify-content:center;gap:10px;flex-wrap:wrap;">
            <button class="btn btn-primary" onclick="guessHiLo('high')" ${!active.high_mult || casinoState.busy ? 'disabled' : ''}>
              ⬆️ Higher ${active.high_mult ? `(${active.high_mult}×)` : '—'}
            </button>
            <button class="btn btn-primary" onclick="guessHiLo('low')" ${!active.low_mult || casinoState.busy ? 'disabled' : ''}>
              ⬇️ Lower ${active.low_mult ? `(${active.low_mult}×)` : '—'}
            </button>
            ${active.streak > 0 ? `
              <button class="btn ${fun ? 'btn-fun' : 'btn-green'}" onclick="cashoutHiLo()" ${casinoState.busy ? 'disabled' : ''}>
                ${fun ? `🎮 Finish 4 Fun (Would Win ${gbp(active.cashout_pence)})` : `💰 Cash Out ${gbp(active.cashout_pence)}`}
              </button>
            ` : ''}
          </div>
        ` : `
          ${fin ? `
            <div class="card-hand-row" style="justify-content:center;margin-bottom:10px;">
              ${(fin.history || []).slice(-5).map(renderPlayingCardHtml).join('')}
            </div>
            <div class="casino-result-banner ${fin.cashed_out ? 'is-win' : 'is-lose'}" style="margin-bottom:12px;">
              ${fin.fun_mode ? '<span class="fun-inline-tag">🎮 4 FUN</span> ' : ''}${fin.cashed_out
                ? (fin.fun_mode
                    ? `🎉 Finished Hi-Lo (${fin.streak} streak) — Would have won <strong class="mono">${gbp(fin.payout_pence)}</strong> (not credited)!`
                    : `🎉 Cashed out Hi-Lo (${fin.streak} streak) for <strong class="mono">${gbp(fin.payout_pence)}</strong>!`)
                : (fin.fun_mode
                    ? `💥 Missed on ${esc(fin.next_card?.rank || '')}${esc(fin.next_card?.suit || '')} (no coins lost).`
                    : `💥 Missed on ${esc(fin.next_card?.rank || '')}${esc(fin.next_card?.suit || '')}! (-${gbp(fin.stake_pence)}).`)}
            </div>
          ` : `
            <div style="padding:20px 10px;">
              <div style="font-size:2.4rem;margin-bottom:6px;">🃏</div>
              <div style="font-weight:800;">Deal a starting card and guess Higher or Lower!</div>
            </div>
          `}
        `}
      </div>

      ${!active ? `
        <div style="text-align:center;margin-top:14px;">
          <button class="btn ${fun ? 'btn-fun' : 'btn-gold'}" onclick="startHiLo()" ${casinoState.busy ? 'disabled' : ''}>
            ${fun ? '🎮 Deal Hi-Lo 4 Fun (Free)' : `🃏 Deal Hi-Lo (${gbp(casinoState.stakePence)})`}
          </button>
        </div>
      ` : ''}
    </div>
  `;
}

async function startHiLo() {
  if (casinoState.busy) return;
  casinoState.busy = true;
  casinoState.hilo.lastFinished = null;
  playCasinoBeep('click');
  try {
    const res = await api('/api/casino/hilo/start', {
      method: 'POST',
      body: JSON.stringify({ stake_pence: casinoState.stakePence, fun_mode: casinoState.funMode }),
    });
    syncCoinsFromCasino(res);
    await fetchCasinoState();
  } catch (err) {
    toast(err.message, 'error');
  } finally {
    casinoState.busy = false;
    renderCurrentTab();
  }
}

async function guessHiLo(direction) {
  if (casinoState.busy) return;
  casinoState.busy = true;
  try {
    const res = await api('/api/casino/hilo/guess', {
      method: 'POST',
      body: JSON.stringify({ direction, fun_mode: casinoState.funMode }),
    });
    if (!res.won) {
      casinoState.hilo.lastFinished = res;
      syncCoinsFromCasino(res);
      playCasinoBeep('lose');
    } else {
      playCasinoBeep('win');
    }
    await fetchCasinoState();
  } catch (err) {
    toast(err.message, 'error');
  } finally {
    casinoState.busy = false;
    renderCurrentTab();
  }
}

async function cashoutHiLo() {
  if (casinoState.busy) return;
  casinoState.busy = true;
  try {
    const res = await api('/api/casino/hilo/cashout', { method: 'POST', body: JSON.stringify({ fun_mode: casinoState.funMode }) });
    casinoState.hilo.lastFinished = res;
    syncCoinsFromCasino(res);
    playCasinoBeep('win');
    await fetchCasinoState();
  } catch (err) {
    toast(err.message, 'error');
  } finally {
    casinoState.busy = false;
    renderCurrentTab();
  }
}

// ============================================================================
// 7. INSTANT SCRATCH CARDS (REAL TOUCH & MOUSE RUB-TO-SCRATCH FOIL CANVAS)
// ============================================================================
function renderCasinoScratch() {
  const sc = casinoState.scratch;
  const tiers = casinoState.data?.scratch_tiers || [
    { id: 'bronze', name: 'Bronze Ticket', price_pence: 50, icon: '🥉' },
    { id: 'silver', name: 'Silver Ticket', price_pence: 100, icon: '🥈' },
    { id: 'gold',   name: 'Gold Ticket',   price_pence: 200, icon: '🥇' },
  ];
  const card = sc.activeCard;
  const revealedCount = sc.revealedMask.filter(Boolean).length;
  const allRevealed = Boolean(card) && revealedCount === 6;

  return `
    <div class="card casino-table-card">
      <div style="margin-bottom:10px;">
        <h2 style="font-size:1.15rem;font-weight:800;margin:0;">🎫 Instant Scratch Cards</h2>
        <div class="muted-xs">Match 3 symbols anywhere on the 6-panel card to win! (👑 = 18× • 💎 = 7× • 💰 = 3.5× • 🍀 = 2× • ⭐ = 1.25×)</div>
      </div>

      <div style="display:flex;gap:8px;flex-wrap:wrap;margin-bottom:12px;">
        ${tiers.map(t => `
          <button type="button" class="btn btn-sm ${sc.tierId === t.id ? 'btn-gold' : ''}"
                  onclick="casinoState.scratch.tierId='${t.id}';renderCurrentTab();">
            ${t.icon} ${esc(t.name)} (${gbp(t.price_pence)})
          </button>
        `).join('')}
      </div>

      <div class="casino-felt" style="text-align:center;">
        ${card ? `
          <div style="font-weight:800;margin-bottom:8px;">
            ${card.tier.icon} ${esc(card.tier.name)}
            <span id="scratch-progress-label" class="muted-xs" style="font-weight:600;margin-left:6px;">
              ${allRevealed ? 'All panels scratched!' : `Hold &amp; rub to scratch (${revealedCount}/6)`}
            </span>
          </div>

          <div class="scratch-ticket-shell tier-${esc(card.tier.id)}" data-card-seq="${sc.cardSeq}">
            <div class="scratch-grid">
              ${card.panels.map((sym, idx) => {
                const isWinSym = allRevealed && card.win_symbol === sym;
                return `
                  <div class="scratch-cell ${isWinSym ? 'is-match' : ''}">
                    <span>${sym}</span>
                  </div>
                `;
              }).join('')}
            </div>
            ${!allRevealed ? `<canvas id="hq-scratch-canvas" class="scratch-foil-canvas" width="340" height="230"></canvas>` : ''}
          </div>

          ${allRevealed ? `
            <div class="casino-result-banner ${card.payout_pence > 0 ? 'is-win' : 'is-lose'}" style="margin-top:12px;">
              ${card.fun_mode ? '<span class="fun-inline-tag">🎮 4 FUN</span> ' : ''}${card.payout_pence > 0
                ? (card.fun_mode
                    ? `🎉 Matched 3× ${card.win_symbol} (${card.mult}×) — Would have won <strong class="mono">${gbp(card.payout_pence)}</strong> (not credited)!`
                    : `🎉 Matched 3× ${card.win_symbol} (${card.mult}×) — Won <strong class="mono">${gbp(card.payout_pence)}</strong>!`)
                : (card.fun_mode ? 'No 3-of-a-kind this time (no coins lost)!' : 'No 3-of-a-kind this time — try again!')}
            </div>
          ` : `
            <div style="margin-top:10px;">
              <button type="button" class="btn btn-xs" onclick="revealAllScratchPanels()">✨ Reveal All Panels</button>
            </div>
          `}
        ` : `
          <div style="padding:24px 10px;">
            <div style="font-size:2.4rem;margin-bottom:6px;">🎫</div>
            <div style="font-weight:800;">Pick a Bronze, Silver, or Gold Ticket and scratch off the metallic foil!</div>
          </div>
        `}
      </div>

      <div style="text-align:center;margin-top:14px;">
        <button class="btn ${casinoState.funMode ? 'btn-fun' : 'btn-gold'}" onclick="buyScratchCard()" ${casinoState.busy ? 'disabled' : ''}>
          ${casinoState.funMode
            ? `🎮 Scratch ${esc((tiers.find(t => t.id === sc.tierId) || tiers[0]).name)} 4 Fun (Free)`
            : `🎫 Buy New ${esc((tiers.find(t => t.id === sc.tierId) || tiers[0]).name)} (${gbp((tiers.find(t => t.id === sc.tierId) || tiers[0]).price_pence)})`}
        </button>
      </div>
    </div>
  `;
}

function paintScratchFoil(canvas, tierId, revealedMask) {
  const ctx = canvas.getContext('2d', { willReadFrequently: true });
  const w = canvas.width;
  const h = canvas.height;
  ctx.globalCompositeOperation = 'source-over';
  ctx.clearRect(0, 0, w, h);

  // Rich brushed metallic foil gradient matched to Bronze / Silver / Gold
  const grad = ctx.createLinearGradient(0, 0, w, h);
  if (tierId === 'gold') {
    grad.addColorStop(0, '#f59e0b');
    grad.addColorStop(0.32, '#fef08a');
    grad.addColorStop(0.55, '#d97706');
    grad.addColorStop(0.8, '#fde047');
    grad.addColorStop(1, '#b45309');
  } else if (tierId === 'bronze') {
    grad.addColorStop(0, '#b45309');
    grad.addColorStop(0.35, '#fdba74');
    grad.addColorStop(0.6, '#9a3412');
    grad.addColorStop(0.85, '#fb923c');
    grad.addColorStop(1, '#7c2d12');
  } else {
    grad.addColorStop(0, '#94a3b8');
    grad.addColorStop(0.32, '#f1f5f9');
    grad.addColorStop(0.55, '#64748b');
    grad.addColorStop(0.8, '#e2e8f0');
    grad.addColorStop(1, '#475569');
  }
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, w, h);

  // Diagonal metallic sheen bands
  ctx.strokeStyle = 'rgba(255,255,255,0.22)';
  ctx.lineWidth = 6;
  for (let x = -h; x < w + h; x += 26) {
    ctx.beginPath();
    ctx.moveTo(x, 0);
    ctx.lineTo(x + h, h);
    ctx.stroke();
  }

  // Subtle 3x2 panel borders & stamped prompt text
  const cellW = w / 3;
  const cellH = h / 2;
  ctx.strokeStyle = 'rgba(15,23,42,0.22)';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(cellW, 0); ctx.lineTo(cellW, h);
  ctx.moveTo(cellW * 2, 0); ctx.lineTo(cellW * 2, h);
  ctx.moveTo(0, cellH); ctx.lineTo(w, cellH);
  ctx.stroke();

  ctx.fillStyle = 'rgba(15,23,42,0.58)';
  ctx.font = '800 11px "Space Grotesk", sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  for (let r = 0; r < 2; r++) {
    for (let c = 0; c < 3; c++) {
      const idx = r * 3 + c;
      if (revealedMask[idx]) {
        ctx.clearRect(c * cellW, r * cellH, cellW, cellH);
      } else {
        ctx.fillText('✨ SCRATCH', c * cellW + cellW / 2, r * cellH + cellH / 2);
      }
    }
  }
}

function initScratchCanvas() {
  const sc = casinoState.scratch;
  const canvas = document.getElementById('hq-scratch-canvas');
  if (!canvas || !sc.activeCard) return;
  if (canvas.dataset.boundSeq === String(sc.cardSeq)) return;
  canvas.dataset.boundSeq = String(sc.cardSeq);

  paintScratchFoil(canvas, sc.activeCard.tier.id, sc.revealedMask);
  const ctx = canvas.getContext('2d', { willReadFrequently: true });

  let scratching = false;
  let lastPt = null;
  let lastCheckAt = 0;

  const toLocal = (ev) => {
    const rect = canvas.getBoundingClientRect();
    return {
      x: ((ev.clientX - rect.left) / Math.max(1, rect.width)) * canvas.width,
      y: ((ev.clientY - rect.top) / Math.max(1, rect.height)) * canvas.height,
    };
  };

  const eraseStroke = (from, to) => {
    ctx.save();
    ctx.globalCompositeOperation = 'destination-out';
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.lineWidth = 42;
    ctx.beginPath();
    ctx.moveTo(from.x, from.y);
    ctx.lineTo(to.x, to.y);
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(to.x, to.y, 21, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  };

  const evaluateCells = (force = false) => {
    const now = performance.now();
    if (!force && now - lastCheckAt < 90) return;
    lastCheckAt = now;

    const w = canvas.width;
    const h = canvas.height;
    const cellW = Math.floor(w / 3);
    const cellH = Math.floor(h / 2);
    const imgData = ctx.getImageData(0, 0, w, h).data;

    let newlyRevealed = false;
    for (let r = 0; r < 2; r++) {
      for (let c = 0; c < 3; c++) {
        const idx = r * 3 + c;
        if (sc.revealedMask[idx]) continue;
        let cleared = 0;
        let total = 0;
        const x0 = c * cellW + 4;
        const x1 = (c + 1) * cellW - 4;
        const y0 = r * cellH + 4;
        const y1 = (r + 1) * cellH - 4;
        for (let y = y0; y < y1; y += 4) {
          for (let x = x0; x < x1; x += 4) {
            total++;
            if (imgData[(y * w + x) * 4 + 3] < 80) cleared++;
          }
        }
        if (total > 0 && cleared / total >= 0.48) {
          sc.revealedMask[idx] = true;
          newlyRevealed = true;
          ctx.clearRect(c * cellW, r * cellH, cellW + 2, cellH + 2);
        }
      }
    }

    if (newlyRevealed) {
      const cnt = sc.revealedMask.filter(Boolean).length;
      const lbl = document.getElementById('scratch-progress-label');
      if (lbl) lbl.textContent = cnt === 6 ? 'All panels scratched!' : `Hold & rub to scratch (${cnt}/6)`;
      if (cnt === 6) {
        finishScratchReveal();
      } else {
        playCasinoBeep('scratch');
      }
    }
  };

  canvas.addEventListener('pointerdown', (ev) => {
    ev.preventDefault();
    scratching = true;
    try { canvas.setPointerCapture(ev.pointerId); } catch {}
    const pt = toLocal(ev);
    lastPt = pt;
    eraseStroke(pt, pt);
    evaluateCells(false);
  });

  canvas.addEventListener('pointermove', (ev) => {
    if (!scratching) return;
    ev.preventDefault();
    const pt = toLocal(ev);
    eraseStroke(lastPt || pt, pt);
    lastPt = pt;
    evaluateCells(false);
  });

  const endScratch = () => {
    if (!scratching) return;
    scratching = false;
    lastPt = null;
    evaluateCells(true);
  };

  canvas.addEventListener('pointerup', endScratch);
  canvas.addEventListener('pointercancel', endScratch);
}

function finishScratchReveal() {
  const sc = casinoState.scratch;
  sc.revealedMask = [true, true, true, true, true, true];
  if (sc.pendingSyncRes) {
    syncCoinsFromCasino(sc.pendingSyncRes);
    sc.pendingSyncRes = null;
  }
  if (sc.activeCard) {
    playCasinoBeep(sc.activeCard.payout_pence > 0 ? 'win' : 'lose');
  }
  fetchCasinoState().then(() => renderCurrentTab());
}

async function buyScratchCard() {
  if (casinoState.busy) return;
  casinoState.busy = true;
  if (casinoState.scratch.pendingSyncRes) {
    syncCoinsFromCasino(casinoState.scratch.pendingSyncRes);
    casinoState.scratch.pendingSyncRes = null;
  }
  playCasinoBeep('click');
  try {
    const res = await api('/api/casino/scratch/buy', {
      method: 'POST',
      body: JSON.stringify({ tier_id: casinoState.scratch.tierId, fun_mode: casinoState.funMode }),
    });
    // Deduct ticket price immediately in HUD (real mode only), hold payout reveal until scratched!
    if (!res.fun_mode && state.data?.active_user && res.tier?.price_pence) {
      const prePayoutCoins = Math.max(0, Number(res.coins_pence || 0) - Number(res.payout_pence || 0));
      state.data.active_user.coins_pence = prePayoutCoins;
      const el = document.getElementById('hud-coins-val');
      if (el) el.textContent = gbp(prePayoutCoins);
    }
    casinoState.scratch.cardSeq += 1;
    casinoState.scratch.activeCard = res;
    casinoState.scratch.revealedMask = [false, false, false, false, false, false];
    casinoState.scratch.pendingSyncRes = res.fun_mode ? null : res;
  } catch (err) {
    toast(err.message, 'error');
  } finally {
    casinoState.busy = false;
    renderCurrentTab();
  }
}

function revealAllScratchPanels() {
  if (!casinoState.scratch.activeCard) return;
  finishScratchReveal();
}

// ============================================================================
// ADMIN CASINO TOGGLE & SETTINGS HELPERS
// ============================================================================
async function toggleVirtualCasino(enabled) {
  try {
    await api('/api/settings', {
      method: 'PATCH',
      body: JSON.stringify({ casino_enabled: Boolean(enabled) }),
    });
    if (!enabled && state.tab === 'casino') {
      state.tab = 'quests';
    }
    toast(
      enabled
        ? '🎰 Casino enabled for this household!'
        : 'Casino disabled for this household.',
      'gold'
    );
    await refreshAll();
  } catch (err) {
    toast(err.message, 'error');
  }
}

async function saveAdminCasinoSettings(e) {
  e.preventDefault();
  const fd = new FormData(e.target);
  try {
    await api('/api/admin/casino-settings', {
      method: 'PATCH',
      body: JSON.stringify({
        casino_edge_mode: fd.get('casino_edge_mode'),
        casino_max_bet_pence: Math.round(Number(fd.get('casino_max_bet_gbp') || 5) * 100),
        casino_daily_limit_pence: Math.round(Number(fd.get('casino_daily_limit_gbp') || 0) * 100),
      }),
    });
    toast('🎰 Casino settings saved!', 'gold');
    await refreshAll();
  } catch (err) {
    toast(err.message, 'error');
  }
}
