'use strict';

// ============================================================================
// HouseQuest Virtual Casino Frontend Module (All 8 House-Edged Games!)
// Blackjack, Roulette, 3-Reel Slots, Mines, Crash, Plinko, Hi-Lo, Scratch Cards
// ============================================================================

const casinoState = {
  game: 'blackjack', // blackjack | roulette | slots | mines | crash | plinko | hilo | scratch
  stakePence: 50,
  data: null,
  busy: false,
  // Per-game transient UI state
  slots: { reels: ['7️⃣', '💎', '👑'], lastMsg: '', spinning: false },
  roulette: { betType: 'red', betNumber: 7, wheelDeg: 0, spinning: false, lastResult: null, history: [] },
  blackjack: { lastFinished: null },
  mines: { mineCount: 5, lastFinished: null },
  crash: { running: false, sessionId: null, startedAt: 0, liveMult: 1.0, autoCashout: '', rafId: null, lastResult: null },
  plinko: { rows: 8, risk: 'medium', lastDrop: null, animating: false, ballPos: null },
  hilo: { lastFinished: null },
  scratch: { tierId: 'bronze', activeCard: null, revealedMask: [false, false, false, false, false, false] },
};

function isCasinoEnabled() {
  return state.data?.casino_enabled !== false;
}

function playCasinoBeep(kind = 'click') {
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
  if (res && typeof res.coins_pence === 'number' && state.data?.active_user) {
    state.data.active_user.coins_pence = res.coins_pence;
    const el = document.getElementById('hud-coins-val');
    if (el) el.textContent = gbp(res.coins_pence);
  }
  if (res && res.stats && casinoState.data) {
    casinoState.data.stats = res.stats;
  }
}

function setCasinoGame(gameId) {
  if (casinoState.crash.rafId) {
    cancelAnimationFrame(casinoState.crash.rafId);
    casinoState.crash.rafId = null;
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
  return `
    <div class="casino-stake-bar">
      <span class="muted-xs" style="font-weight:700;">Stake:</span>
      <div style="display:flex;gap:5px;flex-wrap:wrap;">
        ${presets.map(p => `
          <button type="button" class="btn btn-xs ${casinoState.stakePence === p ? 'btn-gold' : ''}"
                  onclick="setCasinoStake(${p})" ${disabled ? 'disabled' : ''}>
            ${gbp(p)}
          </button>
        `).join('')}
      </div>
      <span class="muted-xs" style="margin-left:auto;">Max bet: <strong class="mono">${gbp(maxBet)}</strong></span>
    </div>
  `;
}

function renderCasinoView() {
  if (!isCasinoEnabled()) {
    return `<div class="card" style="padding:36px;text-align:center;">Virtual Casino is disabled for this household.</div>`;
  }
  if (isHouseholdAccount()) {
    return `
      <div class="card" style="padding:36px;text-align:center;">
        <div style="font-size:2.2rem;margin-bottom:8px;">🎰</div>
        <h2>Sign In to Play Virtual Casino</h2>
        <p class="muted-xs" style="margin:6px auto 14px;max-width:380px;">Virtual Casino uses your personal chore coins — switch from the Shared Household login to your own account to play!</p>
        <button class="btn btn-primary" onclick="logout()">Switch to Personal Account</button>
      </div>`;
  }
  if (!casinoState.data) {
    fetchCasinoState().then(() => renderCurrentTab());
    return `<div class="card" style="padding:36px;text-align:center;">Loading Virtual Casino…</div>`;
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
    { id: 'crash',     icon: '🚀', label: 'Crash' },
    { id: 'plinko',    icon: '📍', label: 'Plinko' },
    { id: 'hilo',      icon: '🃏', label: 'Hi-Lo' },
    { id: 'scratch',   icon: '🎫', label: 'Scratch Cards' },
  ];

  let activeGameHtml = '';
  if (g === 'blackjack') activeGameHtml = renderCasinoBlackjack();
  else if (g === 'roulette') activeGameHtml = renderCasinoRoulette();
  else if (g === 'slots') activeGameHtml = renderCasinoSlots();
  else if (g === 'mines') activeGameHtml = renderCasinoMines();
  else if (g === 'crash') activeGameHtml = renderCasinoCrash();
  else if (g === 'plinko') activeGameHtml = renderCasinoPlinko();
  else if (g === 'hilo') activeGameHtml = renderCasinoHiLo();
  else activeGameHtml = renderCasinoScratch();

  return `
    <div class="section-head">
      <div>
        <h1 class="section-title">🎰 Virtual Casino</h1>
        <p class="section-sub">Gamble chore coins across 8 classic casino games — strictly house-edged (${esc(cfg.edge_profile.label)}) so chores always rule!</p>
      </div>
    </div>

    <div class="q-status-strip" style="margin-bottom:14px;">
      <div class="q-status-top">
        <div class="q-status-metrics">
          <span class="q-stat-pill">🪙 Balance: <strong class="mono text-gold">${gbp(state.data?.active_user?.coins_pence || 0)}</strong></span>
          <span class="q-stat-pill">📅 Wagered Today: <strong class="mono">${gbp(st.today_wagered_pence || 0)}</strong>${cfg.daily_limit_pence ? ` <span class="muted-xs">/ ${gbp(cfg.daily_limit_pence)}</span>` : ''}</span>
          <span class="q-stat-pill">📊 Net P&amp;L: <strong class="mono" style="color:${net >= 0 ? 'var(--text-green)' : 'var(--text-red)'};">${net >= 0 ? '+' : ''}${gbp(net)}</strong></span>
          ${st.biggest_win_pence ? `<span class="q-stat-pill">🏆 Best Win: <strong class="mono text-gold">${gbp(st.biggest_win_pence)}</strong></span>` : ''}
        </div>
        <span class="zone-tag">🏛️ ${esc(cfg.edge_profile.label)}</span>
      </div>
    </div>

    <div class="q-focus-pills" style="margin-bottom:14px;">
      ${gameTabs.map(t => `
        <button type="button" class="q-pill ${g === t.id ? 'active' : ''}" onclick="setCasinoGame('${t.id}')">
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
  const active = casinoState.data?.active_sessions?.blackjack;
  const fin = casinoState.blackjack.lastFinished;
  const shown = active || fin;

  return `
    <div class="card casino-table-card">
      <div style="display:flex;justify-content:space-between;align-items:center;gap:8px;flex-wrap:wrap;margin-bottom:10px;">
        <div>
          <h2 style="font-size:1.15rem;font-weight:800;margin:0;">🃏 Blackjack (21)</h2>
          <div class="muted-xs">Dealer hits soft 17 • Blackjack pays 6:5 • House table rake active</div>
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
              <strong>${esc(fin.label)}</strong>
              ${fin.payout_pence > 0 ? ` — Payout: <strong class="mono">${gbp(fin.payout_pence)}</strong>` : ''}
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
          <button class="btn btn-gold" onclick="startBlackjack()" ${casinoState.busy ? 'disabled' : ''}>🃏 Deal Hand (${gbp(casinoState.stakePence)})</button>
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
      body: JSON.stringify({ stake_pence: casinoState.stakePence }),
    });
    syncCoinsFromCasino(res);
    if (res.finished) {
      casinoState.blackjack.lastFinished = res;
      if (casinoState.data?.active_sessions) delete casinoState.data.active_sessions.blackjack;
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
      body: JSON.stringify({ action }),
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
// 2. ROULETTE
// ============================================================================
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
          <h2 style="font-size:1.15rem;font-weight:800;margin:0;">🎡 House Roulette</h2>
          <div class="muted-xs">Double-Zero wheel (0 &amp; 00) • Pick a bet and spin!</div>
        </div>
        ${r.history.length ? `
          <div style="display:flex;gap:4px;align-items:center;">
            ${r.history.slice(0, 8).map(h => `<span class="roul-chip is-${h.color}">${esc(h.pocket)}</span>`).join('')}
          </div>
        ` : ''}
      </div>

      ${renderStakeBarHtml(r.spinning)}

      <div class="casino-felt" style="text-align:center;">
        <div class="roulette-wheel-wrap">
          <div class="roulette-wheel ${r.spinning ? 'is-spinning' : ''}" style="transform:rotate(${r.wheelDeg}deg);">
            <div class="roulette-hub">
              ${r.lastResult
                ? `<span class="roul-big-pocket is-${r.lastResult.color}">${esc(r.lastResult.pocket)}</span>`
                : `<span style="font-size:1.6rem;">🎡</span>`}
            </div>
          </div>
        </div>

        ${r.lastResult && !r.spinning ? `
          <div class="casino-result-banner ${r.lastResult.won ? 'is-win' : 'is-lose'}" style="margin-top:10px;">
            Landed <strong>${esc(r.lastResult.pocket)} (${esc(r.lastResult.color.toUpperCase())})</strong> —
            ${r.lastResult.won ? `🎉 Won <strong class="mono">${gbp(r.lastResult.payout_pence)}</strong>!` : 'House wins.'}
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
        <button class="btn btn-gold" onclick="spinRoulette()" ${r.spinning ? 'disabled' : ''}>
          ${r.spinning ? '🎡 Spinning…' : `🎡 Spin Wheel (${gbp(casinoState.stakePence)})`}
        </button>
      </div>
    </div>
  `;
}

async function spinRoulette() {
  if (casinoState.roulette.spinning) return;
  casinoState.roulette.spinning = true;
  casinoState.roulette.wheelDeg += 720 + Math.floor(Math.random() * 360);
  playCasinoBeep('click');
  renderCurrentTab();
  try {
    const [res] = await Promise.all([
      api('/api/casino/roulette/spin', {
        method: 'POST',
        body: JSON.stringify({
          stake_pence: casinoState.stakePence,
          bet_type: casinoState.roulette.betType,
          bet_number: casinoState.roulette.betNumber,
        }),
      }),
      new Promise(r => setTimeout(r, 750)),
    ]);
    casinoState.roulette.lastResult = res;
    casinoState.roulette.history.unshift({ pocket: res.pocket, color: res.color });
    syncCoinsFromCasino(res);
    playCasinoBeep(res.won ? 'win' : 'lose');
    await fetchCasinoState();
  } catch (err) {
    toast(err.message, 'error');
  } finally {
    casinoState.roulette.spinning = false;
    renderCurrentTab();
  }
}

// ============================================================================
// 3. 3-REEL SLOT MACHINE
// ============================================================================
function renderCasinoSlots() {
  const s = casinoState.slots;
  return `
    <div class="card casino-table-card">
      <div style="margin-bottom:10px;">
        <h2 style="font-size:1.15rem;font-weight:800;margin:0;">🎰 HouseQuest 777 Slots</h2>
        <div class="muted-xs">7️⃣7️⃣7️⃣ = 25× • 👑👑👑 = 10× • 💎💎💎 = 5× • 🔔🔔🔔 = 3× • 🧹🧹🧹 = 2× • 🍒/🍋 = 1.4× • Hi-Pair = 0.6×</div>
      </div>

      ${renderStakeBarHtml(s.spinning)}

      <div class="casino-felt" style="text-align:center;">
        <div class="slot-machine-frame">
          ${s.reels.map(sym => `<div class="slot-reel ${s.spinning ? 'is-spinning' : ''}">${s.spinning ? '🌀' : sym}</div>`).join('')}
        </div>
        ${s.lastMsg ? `<div class="casino-result-banner ${s.lastWin ? 'is-win' : 'is-lose'}" style="margin-top:12px;">${esc(s.lastMsg)}</div>` : ''}
      </div>

      <div style="text-align:center;margin-top:14px;">
        <button class="btn btn-gold" style="min-width:200px;font-size:1rem;" onclick="spinSlots()" ${s.spinning ? 'disabled' : ''}>
          ${s.spinning ? '🎰 Spinning…' : `🎰 SPIN (${gbp(casinoState.stakePence)})`}
        </button>
      </div>
    </div>
  `;
}

async function spinSlots() {
  if (casinoState.slots.spinning) return;
  casinoState.slots.spinning = true;
  playCasinoBeep('click');
  renderCurrentTab();
  try {
    const [res] = await Promise.all([
      api('/api/casino/slots/spin', {
        method: 'POST',
        body: JSON.stringify({ stake_pence: casinoState.stakePence }),
      }),
      new Promise(r => setTimeout(r, 550)),
    ]);
    casinoState.slots.reels = res.reels;
    casinoState.slots.lastWin = res.payout_pence >= res.stake_pence;
    casinoState.slots.lastMsg = res.payout_pence > 0
      ? `${res.label} — Won ${gbp(res.payout_pence)} (${res.mult}×)!`
      : `House wins (-${gbp(res.stake_pence)})`;
    syncCoinsFromCasino(res);
    playCasinoBeep(res.payout_pence >= res.stake_pence ? 'win' : 'lose');
    await fetchCasinoState();
  } catch (err) {
    toast(err.message, 'error');
  } finally {
    casinoState.slots.spinning = false;
    renderCurrentTab();
  }
}

// ============================================================================
// 4. MINES (5x5 GRID)
// ============================================================================
function renderCasinoMines() {
  const active = casinoState.data?.active_sessions?.mines;
  const fin = casinoState.mines.lastFinished;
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
            ${fin.hit_mine
              ? `💥 BOOM! Hit a mine — House wins (-${gbp(fin.stake_pence)}).`
              : `💎 Cashed out at ${fin.current_mult}× for <strong class="mono">${gbp(fin.payout_pence)}</strong>!`}
          </div>
        ` : ''}
      </div>

      <div style="display:flex;justify-content:center;gap:10px;flex-wrap:wrap;margin-top:14px;">
        ${active ? `
          <button class="btn btn-green" onclick="cashoutMines()" ${!active.revealed.length || casinoState.busy ? 'disabled' : ''}>
            💰 Cash Out ${gbp(active.cashout_pence)}
          </button>
        ` : `
          <button class="btn btn-gold" onclick="startMines()" ${casinoState.busy ? 'disabled' : ''}>
            💣 Start Mines (${gbp(casinoState.stakePence)} • ${casinoState.mines.mineCount} Bombs)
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
      body: JSON.stringify({ stake_pence: casinoState.stakePence, mine_count: casinoState.mines.mineCount }),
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
      body: JSON.stringify({ tile }),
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
    const res = await api('/api/casino/mines/cashout', { method: 'POST', body: '{}' });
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
// 5. CRASH (MULTIPLIER ROCKET)
// ============================================================================
function renderCasinoCrash() {
  const c = casinoState.crash;
  return `
    <div class="card casino-table-card">
      <div style="margin-bottom:10px;">
        <h2 style="font-size:1.15rem;font-weight:800;margin:0;">🚀 Crash Rocket</h2>
        <div class="muted-xs">Watch the multiplier climb and smash Cash Out before the rocket explodes!</div>
      </div>

      ${renderStakeBarHtml(c.running)}

      <div class="casino-felt" style="text-align:center;padding:24px 16px;">
        <div id="crash-mult-display" class="crash-mult-display ${c.running ? 'is-climbing' : c.lastResult ? (c.lastResult.won ? 'is-win' : 'is-crashed') : ''}">
          ${c.running ? `${c.liveMult.toFixed(2)}×` : c.lastResult ? `${Number(c.lastResult.crash_point || 1).toFixed(2)}×` : '1.00×'}
        </div>
        <div class="muted-xs" style="margin-top:4px;">
          ${c.running
            ? `🚀 Rocket climbing… Cash out value: <strong id="crash-live-val" class="mono text-gold">${gbp(Math.round(casinoState.stakePence * c.liveMult))}</strong>`
            : c.lastResult
            ? (c.lastResult.won
                ? `🎉 Cashed out at <strong>${c.lastResult.cash_mult || c.lastResult.target_mult}×</strong> for <strong class="mono text-gold">${gbp(c.lastResult.payout_pence)}</strong>! (Rocket crashed at ${c.lastResult.crash_point}×)`
                : `💥 CRASHED at <strong>${c.lastResult.crash_point}×</strong>! House wins (-${gbp(c.lastResult.stake_pence)}).`)
            : 'Optionally set an Auto Cash-Out target (e.g. 2.00×) or fly manually!'}
        </div>

        <div style="display:flex;justify-content:center;align-items:center;gap:8px;margin-top:14px;flex-wrap:wrap;">
          <label class="muted-xs" style="font-weight:700;">Auto Cash-Out (optional):</label>
          <input type="number" step="0.1" min="1.1" max="20" placeholder="Manual" value="${esc(c.autoCashout)}"
                 style="width:110px;text-align:center;" ${c.running ? 'disabled' : ''}
                 oninput="casinoState.crash.autoCashout=this.value" />
        </div>
      </div>

      <div style="display:flex;justify-content:center;gap:10px;margin-top:14px;">
        ${c.running ? `
          <button class="btn btn-green" style="min-width:210px;font-size:1.05rem;" onclick="cashoutCrashLive(false)">
            💰 CASH OUT NOW
          </button>
        ` : `
          <button class="btn btn-gold" style="min-width:210px;font-size:1rem;" onclick="startCrashFlight()" ${casinoState.busy ? 'disabled' : ''}>
            🚀 Launch Rocket (${gbp(casinoState.stakePence)})
          </button>
        `}
      </div>
    </div>
  `;
}

async function startCrashFlight() {
  if (casinoState.busy || casinoState.crash.running) return;
  casinoState.busy = true;
  casinoState.crash.lastResult = null;
  playCasinoBeep('click');
  try {
    const autoVal = Number(casinoState.crash.autoCashout);
    const res = await api('/api/casino/crash/start', {
      method: 'POST',
      body: JSON.stringify({
        stake_pence: casinoState.stakePence,
        auto_cashout: autoVal >= 1.1 ? autoVal : null,
      }),
    });
    syncCoinsFromCasino(res);

    if (res.instant_resolved) {
      // Animate smoothly up to min(crash_point, target) then show exact result
      casinoState.crash.running = true;
      casinoState.crash.liveMult = 1.0;
      renderCurrentTab();
      const targetShow = Math.min(Number(res.crash_point) || 1, Number(res.target_mult) || Number(res.crash_point) || 1);
      const startTs = performance.now();
      const tick = (now) => {
        const sec = (now - startTs) / 1000;
        const m = Number(Math.exp(sec * 0.25).toFixed(2));
        const el = document.getElementById('crash-mult-display');
        if (m >= targetShow) {
          casinoState.crash.running = false;
          casinoState.crash.lastResult = res;
          playCasinoBeep(res.won ? 'win' : 'lose');
          fetchCasinoState().then(() => renderCurrentTab());
          return;
        }
        if (el) el.textContent = `${m.toFixed(2)}×`;
        casinoState.crash.rafId = requestAnimationFrame(tick);
      };
      casinoState.crash.rafId = requestAnimationFrame(tick);
      return;
    }

    // Manual live flight!
    casinoState.crash.running = true;
    casinoState.crash.sessionId = res.session_id;
    casinoState.crash.startedAt = Date.now();
    casinoState.crash.liveMult = 1.0;
    renderCurrentTab();

    const tickLive = () => {
      if (!casinoState.crash.running) return;
      const sec = (Date.now() - casinoState.crash.startedAt) / 1000;
      const m = Number(Math.exp(sec * 0.14).toFixed(2));
      casinoState.crash.liveMult = m;
      const el = document.getElementById('crash-mult-display');
      const valEl = document.getElementById('crash-live-val');
      if (el) el.textContent = `${m.toFixed(2)}×`;
      if (valEl) valEl.textContent = gbp(Math.round(casinoState.stakePence * m));
      if (m >= 25) {
        cashoutCrashLive(false);
        return;
      }
      casinoState.crash.rafId = requestAnimationFrame(tickLive);
    };
    casinoState.crash.rafId = requestAnimationFrame(tickLive);
  } catch (err) {
    toast(err.message, 'error');
  } finally {
    casinoState.busy = false;
  }
}

async function cashoutCrashLive(busted = false) {
  if (!casinoState.crash.running) return;
  casinoState.crash.running = false;
  if (casinoState.crash.rafId) {
    cancelAnimationFrame(casinoState.crash.rafId);
    casinoState.crash.rafId = null;
  }
  try {
    const res = await api('/api/casino/crash/cashout', {
      method: 'POST',
      body: JSON.stringify({ client_mult: casinoState.crash.liveMult, busted }),
    });
    casinoState.crash.lastResult = res;
    syncCoinsFromCasino(res);
    playCasinoBeep(res.won ? 'win' : 'lose');
    await fetchCasinoState();
  } catch (err) {
    toast(err.message, 'error');
  } finally {
    renderCurrentTab();
  }
}

// ============================================================================
// 6. PLINKO
// ============================================================================
function renderCasinoPlinko() {
  const p = casinoState.plinko;
  const rows = p.rows;
  const last = p.lastDrop;

  // Build crisp SVG peg board + trajectory line for the last drop!
  const w = 360;
  const h = rows === 12 ? 270 : 210;
  const topY = 20;
  const rowGap = (h - 52) / rows;
  const colGap = (w - 50) / (rows + 2);
  let pegsSvg = '';
  for (let r = 0; r < rows; r++) {
    const count = r + 3;
    const rowWidth = (count - 1) * colGap;
    const startX = (w - rowWidth) / 2;
    const y = topY + r * rowGap;
    for (let c = 0; c < count; c++) {
      pegsSvg += `<circle cx="${(startX + c * colGap).toFixed(1)}" cy="${y.toFixed(1)}" r="3.2" fill="#94a3b8" />`;
    }
  }

  let pathSvg = '';
  if (last && last.rows === rows && Array.isArray(last.path)) {
    let rights = 0;
    const pts = [`${(w / 2).toFixed(1)},${(topY - 10).toFixed(1)}`];
    for (let r = 0; r < rows; r++) {
      rights += last.path[r];
      const count = r + 3;
      const rowWidth = (count - 1) * colGap;
      const startX = (w - rowWidth) / 2;
      const x = startX + (rights + 0.5) * colGap;
      const y = topY + (r + 0.6) * rowGap;
      pts.push(`${x.toFixed(1)},${y.toFixed(1)}`);
    }
    const lastPt = pts[pts.length - 1].split(',');
    pathSvg = `
      <polyline points="${pts.join(' ')}" fill="none" stroke="#f59e0b" stroke-width="2.5" stroke-dasharray="4 3" opacity="0.85" />
      <circle cx="${lastPt[0]}" cy="${lastPt[1]}" r="6.5" fill="#facc15" stroke="#ffffff" stroke-width="2" />
    `;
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
          <div class="muted-xs">Drop chips down the peg board — center pockets lose, outer corners pay huge!</div>
        </div>
        <div style="display:flex;gap:5px;flex-wrap:wrap;">
          ${[8, 12].map(r => `<button class="btn btn-xs ${p.rows === r ? 'btn-primary' : ''}" onclick="casinoState.plinko.rows=${r};casinoState.plinko.lastDrop=null;renderCurrentTab();">${r} Rows</button>`).join('')}
          ${['low', 'medium', 'high'].map(rk => `<button class="btn btn-xs ${p.risk === rk ? 'btn-gold' : ''}" onclick="casinoState.plinko.risk='${rk}';casinoState.plinko.lastDrop=null;renderCurrentTab();">${rk.toUpperCase()}</button>`).join('')}
        </div>
      </div>

      ${renderStakeBarHtml(p.animating)}

      <div class="casino-felt" style="text-align:center;">
        <svg viewBox="0 0 ${w} ${h}" style="width:100%;max-width:420px;display:block;margin:0 auto;">
          ${pegsSvg}
          ${pathSvg}
        </svg>
        <div class="plinko-buckets" style="grid-template-columns:repeat(${buckets.length}, minmax(0, 1fr));">
          ${buckets.map((m, idx) => {
            const isHit = last && last.rows === rows && last.slot_index === idx;
            const cls = m >= 5 ? 'b-jackpot' : m >= 1.1 ? 'b-win' : 'b-low';
            return `<div class="plinko-bucket ${cls} ${isHit ? 'is-hit' : ''}">${m}×</div>`;
          }).join('')}
        </div>
        ${last ? `
          <div class="casino-result-banner ${last.payout_pence >= last.stake_pence ? 'is-win' : 'is-lose'}" style="margin-top:10px;">
            Landed <strong>${last.mult}×</strong> — Payout: <strong class="mono">${gbp(last.payout_pence)}</strong>
          </div>
        ` : ''}
      </div>

      <div style="text-align:center;margin-top:14px;">
        <button class="btn btn-gold" style="min-width:200px;" onclick="dropPlinkoChip()" ${p.animating ? 'disabled' : ''}>
          📍 Drop Chip (${gbp(casinoState.stakePence)})
        </button>
      </div>
    </div>
  `;
}

async function dropPlinkoChip() {
  if (casinoState.plinko.animating) return;
  casinoState.plinko.animating = true;
  playCasinoBeep('click');
  try {
    const res = await api('/api/casino/plinko/drop', {
      method: 'POST',
      body: JSON.stringify({ stake_pence: casinoState.stakePence, rows: casinoState.plinko.rows, risk: casinoState.plinko.risk }),
    });
    casinoState.plinko.lastDrop = res;
    syncCoinsFromCasino(res);
    playCasinoBeep(res.payout_pence >= res.stake_pence ? 'win' : 'lose');
    await fetchCasinoState();
  } catch (err) {
    toast(err.message, 'error');
  } finally {
    casinoState.plinko.animating = false;
    renderCurrentTab();
  }
}

// ============================================================================
// 7. HI-LO STREAK
// ============================================================================
function renderCasinoHiLo() {
  const active = casinoState.data?.active_sessions?.hilo;
  const fin = casinoState.hilo.lastFinished;

  return `
    <div class="card casino-table-card">
      <div style="margin-bottom:10px;">
        <h2 style="font-size:1.15rem;font-weight:800;margin:0;">🃏 Hi-Lo Card Streak</h2>
        <div class="muted-xs">Guess Higher or Lower (Ace = low, King = high; ties go to the House!) — chain streaks and cash out!</div>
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
              <button class="btn btn-green" onclick="cashoutHiLo()" ${casinoState.busy ? 'disabled' : ''}>
                💰 Cash Out ${gbp(active.cashout_pence)}
              </button>
            ` : ''}
          </div>
        ` : `
          ${fin ? `
            <div class="card-hand-row" style="justify-content:center;margin-bottom:10px;">
              ${(fin.history || []).slice(-5).map(renderPlayingCardHtml).join('')}
            </div>
            <div class="casino-result-banner ${fin.cashed_out ? 'is-win' : 'is-lose'}" style="margin-bottom:12px;">
              ${fin.cashed_out
                ? `🎉 Cashed out Hi-Lo (${fin.streak} streak) for <strong class="mono">${gbp(fin.payout_pence)}</strong>!`
                : `💥 Missed on ${esc(fin.next_card?.rank || '')}${esc(fin.next_card?.suit || '')}! House wins (-${gbp(fin.stake_pence)}).`}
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
          <button class="btn btn-gold" onclick="startHiLo()" ${casinoState.busy ? 'disabled' : ''}>
            🃏 Deal Hi-Lo (${gbp(casinoState.stakePence)})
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
      body: JSON.stringify({ stake_pence: casinoState.stakePence }),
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
      body: JSON.stringify({ direction }),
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
    const res = await api('/api/casino/hilo/cashout', { method: 'POST', body: '{}' });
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
// 8. INSTANT SCRATCH CARDS
// ============================================================================
function renderCasinoScratch() {
  const sc = casinoState.scratch;
  const tiers = casinoState.data?.scratch_tiers || [
    { id: 'bronze', name: 'Bronze Ticket', price_pence: 50, icon: '🥉' },
    { id: 'silver', name: 'Silver Ticket', price_pence: 100, icon: '🥈' },
    { id: 'gold',   name: 'Gold Ticket',   price_pence: 200, icon: '🥇' },
  ];
  const card = sc.activeCard;
  const allRevealed = card && sc.revealedMask.every(Boolean);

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
          <div style="font-weight:800;margin-bottom:10px;">${card.tier.icon} ${esc(card.tier.name)} — Tap or swipe panels to scratch!</div>
          <div class="scratch-grid">
            ${card.panels.map((sym, idx) => {
              const rev = sc.revealedMask[idx];
              const isWinSym = allRevealed && card.win_symbol === sym;
              return `
                <button type="button"
                        class="scratch-panel ${rev ? 'is-scratched' : ''} ${isWinSym ? 'is-match' : ''}"
                        onclick="scratchPanel(${idx})"
                        onpointerenter="if(event.buttons===1) scratchPanel(${idx})">
                  ${rev ? `<span>${sym}</span>` : `<span class="scratch-foil">✨ SCRATCH</span>`}
                </button>
              `;
            }).join('')}
          </div>
          ${allRevealed ? `
            <div class="casino-result-banner ${card.payout_pence > 0 ? 'is-win' : 'is-lose'}" style="margin-top:12px;">
              ${card.payout_pence > 0
                ? `🎉 Matched 3× ${card.win_symbol} (${card.mult}×) — Won <strong class="mono">${gbp(card.payout_pence)}</strong>!`
                : 'No 3-of-a-kind this time — House wins!'}
            </div>
          ` : `
            <div style="margin-top:10px;">
              <button type="button" class="btn btn-xs" onclick="revealAllScratchPanels()">✨ Reveal All Panels</button>
            </div>
          `}
        ` : `
          <div style="padding:24px 10px;">
            <div style="font-size:2.4rem;margin-bottom:6px;">🎫</div>
            <div style="font-weight:800;">Pick a Bronze, Silver, or Gold Scratch Card below!</div>
          </div>
        `}
      </div>

      <div style="text-align:center;margin-top:14px;">
        <button class="btn btn-gold" onclick="buyScratchCard()" ${casinoState.busy ? 'disabled' : ''}>
          🎫 Buy &amp; Scratch ${esc((tiers.find(t => t.id === sc.tierId) || tiers[0]).name)} (${gbp((tiers.find(t => t.id === sc.tierId) || tiers[0]).price_pence)})
        </button>
      </div>
    </div>
  `;
}

async function buyScratchCard() {
  if (casinoState.busy) return;
  casinoState.busy = true;
  playCasinoBeep('click');
  try {
    const res = await api('/api/casino/scratch/buy', {
      method: 'POST',
      body: JSON.stringify({ tier_id: casinoState.scratch.tierId }),
    });
    casinoState.scratch.activeCard = res;
    casinoState.scratch.revealedMask = [false, false, false, false, false, false];
    syncCoinsFromCasino(res);
    await fetchCasinoState();
  } catch (err) {
    toast(err.message, 'error');
  } finally {
    casinoState.busy = false;
    renderCurrentTab();
  }
}

function scratchPanel(idx) {
  const sc = casinoState.scratch;
  if (!sc.activeCard || sc.revealedMask[idx]) return;
  sc.revealedMask[idx] = true;
  playCasinoBeep('click');
  if (sc.revealedMask.every(Boolean)) {
    playCasinoBeep(sc.activeCard.payout_pence > 0 ? 'win' : 'lose');
  }
  renderCurrentTab();
}

function revealAllScratchPanels() {
  const sc = casinoState.scratch;
  if (!sc.activeCard) return;
  sc.revealedMask = [true, true, true, true, true, true];
  playCasinoBeep(sc.activeCard.payout_pence > 0 ? 'win' : 'lose');
  renderCurrentTab();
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
        ? '🎰 Virtual Casino enabled for this household!'
        : 'Virtual Casino disabled for this household.',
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
    toast('🎰 Virtual Casino settings saved!', 'gold');
    await refreshAll();
  } catch (err) {
    toast(err.message, 'error');
  }
}
