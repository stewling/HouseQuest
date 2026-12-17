'use strict';

// ============================================================================
// HouseQuest Extended Features Frontend Module:
// - Growing House Mascot (Pokémon Partner Evolution) & Monthly Quest Trail
// - Vault Card "Trade-Up Forge" (5 cards -> 1 house-edged card)
// - Household Insights & Slipping-Chore Analytics
// - Strict Mode Approval Queue & Proof Photo Compression
// - Household Log Cheers
// - Printable Offline SVG QR Code & NFC Quick-Complete Modal
// - 15-Minute Speed Clean Blitz Mode
// - Native PWA Web Push Subscription Management
// - Kid Mode Helper
// ============================================================================

const featuresState = {
  householdSubTab: 'overview', // 'overview' | 'insights' | 'approvals'
  insights: null,
  approvals: null,
  forgeSelectedIds: [],
  forgeResult: null,
  blitz: {
    open: false,
    secondsLeft: 15 * 60,
    running: false,
    timerId: null,
    choreIds: [],
    completedIds: [],
  },
  qrDeepLinkHandled: false,
};

function applyKidModeClass() {
  const u = state.data?.active_user;
  const isKid = Boolean(u && (u.kid_mode || u.role === 'child'));
  document.body.classList.toggle('kid-mode', isKid);
}

// ============================================================================
// 1. GROWING HOUSE MASCOT & MONTHLY POKEMON REGION QUEST TRAIL
// ============================================================================
let _mascotAudioCtx = null;

function isMascotSfxEnabled() {
  try {
    return localStorage.getItem('hq_mascot_sfx') !== '0';
  } catch {
    return true;
  }
}

function toggleMascotSfx() {
  const next = !isMascotSfxEnabled();
  try { localStorage.setItem('hq_mascot_sfx', next ? '1' : '0'); } catch {}
  if (next) playMascotChirp('hop');
  const btn = document.getElementById('mascot-sfx-btn');
  if (btn) {
    btn.textContent = next ? '🔊' : '🔇';
    btn.title = next ? 'Partner Chirp Sound: ON (click to mute)' : 'Partner Chirp Sound: OFF (click to unmute)';
  }
}

function getMascotAnimatedSpriteUrl(dex) {
  return `https://raw.githubusercontent.com/PokeAPI/sprites/master/sprites/pokemon/versions/generation-v/black-white/animated/${dex}.gif`;
}

function getMascotStaticSpriteUrl(dex) {
  return `https://raw.githubusercontent.com/PokeAPI/sprites/master/sprites/pokemon/${dex}.png`;
}

function renderMascotEggSvg(accent = '#eab308', sizeCls = '') {
  const safeAccent = /^#[0-9a-fA-F]{3,8}$/.test(accent) ? accent : '#eab308';
  const gradId = `hqEggGrad-${safeAccent.slice(1)}-${sizeCls || 'lg'}`;
  return `
    <svg class="mascot-egg-svg ${sizeCls}" viewBox="0 0 64 78" aria-label="Pokémon Egg">
      <defs>
        <radialGradient id="${gradId}" cx="36%" cy="28%" r="72%">
          <stop offset="0%" stop-color="#fffdf5"/>
          <stop offset="68%" stop-color="#f3ead8"/>
          <stop offset="100%" stop-color="#d5c6ac"/>
        </radialGradient>
      </defs>
      <path d="M32 4 C48 4 58 28 58 48 C58 65 47 74 32 74 C17 74 6 65 6 48 C6 28 16 4 32 4 Z"
            fill="url(#${gradId})" stroke="${safeAccent}" stroke-width="2.6"/>
      <circle cx="23" cy="34" r="7" fill="${safeAccent}" opacity="0.85"/>
      <circle cx="44" cy="48" r="8.5" fill="${safeAccent}" opacity="0.8"/>
      <circle cx="28" cy="59" r="5" fill="${safeAccent}" opacity="0.72"/>
      <circle cx="42" cy="24" r="4.5" fill="${safeAccent}" opacity="0.68"/>
      <ellipse cx="24" cy="19" rx="5" ry="9" transform="rotate(-22 24 19)" fill="#ffffff" opacity="0.65"/>
    </svg>
  `;
}

function getMascotMoodIdleClass(m) {
  const lbl = String(m?.mood?.label || '').toLowerCase();
  if (lbl === 'sleepy') return 'is-sleepy';
  if (lbl === 'grumpy') return 'is-grumpy';
  return 'is-happy';
}

function renderMascotMoodBadgeHtml(m) {
  const lbl = String(m?.mood?.label || '').toLowerCase();
  if (lbl === 'sleepy') return '<div class="mascot-mood-zzz" aria-hidden="true">Zzz</div>';
  if (lbl === 'grumpy') return '<div class="mascot-mood-grump" aria-hidden="true">💢</div>';
  return '';
}

function renderMascotSpriteMarkup(m, opts = {}) {
  if (!m) return '';
  const size = opts.size || 'lg'; // 'lg' | 'md' | 'sm' | 'xs'
  const animated = opts.animated !== false;
  const dex = opts.dex !== undefined ? opts.dex : m.stage_dex;
  const petSprite = opts.petSprite !== undefined ? opts.petSprite : m.stage_pet_sprite;
  const accent = m.accent || '#eab308';
  const stageName = opts.name || m.stage_name || m.name || 'Partner';
  const idleCls = opts.staticIdle ? '' : getMascotMoodIdleClass(m);

  if (petSprite && typeof renderTamagotchiPetSvg === 'function') {
    return renderTamagotchiPetSvg(petSprite, { size, idleCls, name: stageName });
  }

  if (!dex) {
    const eggCls = size === 'sm' || size === 'xs' ? 'sm' : size === 'md' ? 'md' : '';
    return renderMascotEggSvg(accent, eggCls);
  }

  const src = animated ? getMascotAnimatedSpriteUrl(dex) : getMascotStaticSpriteUrl(dex);
  const fallback = getMascotStaticSpriteUrl(dex);
  return `<img class="mascot-pixel-sprite size-${size} ${idleCls}" src="${src}" onerror="this.onerror=null;this.src='${fallback}'" alt="${esc(stageName)}" decoding="async" />`;
}

function playMascotChirp(type = 'hop') {
  if (!isMascotSfxEnabled()) return;
  try {
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    if (!_mascotAudioCtx) _mascotAudioCtx = new AC();
    if (_mascotAudioCtx.state === 'suspended') _mascotAudioCtx.resume();

    const now = _mascotAudioCtx.currentTime;
    const osc = _mascotAudioCtx.createOscillator();
    const gain = _mascotAudioCtx.createGain();
    osc.connect(gain);
    gain.connect(_mascotAudioCtx.destination);

    if (type === 'egg') {
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(320, now);
      osc.frequency.exponentialRampToValueAtTime(480, now + 0.08);
      osc.frequency.exponentialRampToValueAtTime(390, now + 0.16);
      gain.gain.setValueAtTime(0.08, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.19);
      osc.start(now);
      osc.stop(now + 0.2);
    } else if (type === 'attack') {
      osc.type = 'square';
      osc.frequency.setValueAtTime(520, now);
      osc.frequency.exponentialRampToValueAtTime(980, now + 0.09);
      osc.frequency.exponentialRampToValueAtTime(660, now + 0.18);
      osc.frequency.exponentialRampToValueAtTime(1180, now + 0.28);
      gain.gain.setValueAtTime(0.05, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.31);
      osc.start(now);
      osc.stop(now + 0.32);
    } else {
      osc.type = 'sine';
      const base = 520 + Math.random() * 150;
      osc.frequency.setValueAtTime(base, now);
      osc.frequency.exponentialRampToValueAtTime(base * 1.48, now + 0.09);
      osc.frequency.exponentialRampToValueAtTime(base * 1.25, now + 0.16);
      osc.frequency.exponentialRampToValueAtTime(base * 1.72, now + 0.24);
      gain.gain.setValueAtTime(0.07, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.27);
      osc.start(now);
      osc.stop(now + 0.28);
    }
  } catch {}
}

function spawnMascotFx(fxId, forcedSpeech = null) {
  const fx = document.getElementById(fxId);
  if (!fx) return;
  const m = state.data?.mascot;
  if (!m) return;

  const accent = m.accent || '#eab308';
  const ring = document.createElement('div');
  ring.className = 'mascot-shockwave';
  ring.style.borderColor = accent;
  fx.appendChild(ring);
  setTimeout(() => ring.remove(), 600);

  const isHatched = Boolean(m.stage_dex || m.stage_pet_sprite);
  const baseParticles = isHatched ? [...(m.particles || ['✨', '⭐']), '❤️'] : ['✨', '💫', '❓', '💛'];
  for (let i = 0; i < 7; i++) {
    const p = document.createElement('div');
    p.className = 'mascot-fx-particle';
    p.textContent = baseParticles[i % baseParticles.length];
    const angle = (Math.PI * 2 * i) / 7 + (Math.random() - 0.5) * 0.4;
    const dist = 30 + Math.random() * 26;
    p.style.left = '50%';
    p.style.top = '48%';
    p.style.setProperty('--dx', `${Math.cos(angle) * dist}px`);
    p.style.setProperty('--dy', `${Math.sin(angle) * dist - 16}px`);
    fx.appendChild(p);
    setTimeout(() => p.remove(), 980);
  }

  const prevBubble = fx.querySelector('.mascot-speech-pop');
  if (prevBubble) prevBubble.remove();
  const bubble = document.createElement('div');
  bubble.className = 'mascot-speech-pop';
  const moodLbl = String(m.mood?.label || '').toLowerCase();
  if (forcedSpeech) {
    bubble.textContent = forcedSpeech;
  } else if (!isHatched) {
    bubble.textContent = 'Wiggle wiggle! ✨';
  } else if (moodLbl === 'sleepy') {
    bubble.textContent = 'Yawn... happy! 💤';
  } else if (moodLbl === 'grumpy') {
    bubble.textContent = 'Okay okay... ❤️';
  } else {
    const cries = m.cries && m.cries.length ? m.cries : ['Happy! ✨'];
    bubble.textContent = cries[Math.floor(Math.random() * cries.length)];
  }
  fx.appendChild(bubble);
  setTimeout(() => bubble.remove(), 1450);
}

function animateMascotSpot(wrapId, fxId, forcedAnim = null, forcedSpeech = null) {
  const m = state.data?.mascot;
  if (!m) return;
  const isEgg = !(m.stage_dex || m.stage_pet_sprite);
  const pool = ['hop', 'squish', 'attack', 'spin'];
  const animKind = isEgg ? 'egg' : (forcedAnim || pool[Math.floor(Math.random() * pool.length)]);

  const wrap = document.getElementById(wrapId);
  const el = wrap ? wrap.firstElementChild : null;
  if (el) {
    el.classList.remove('mascot-react-hop', 'mascot-react-spin', 'mascot-react-attack', 'mascot-react-squish', 'mascot-react-egg');
    void el.offsetWidth;
    el.classList.add(`mascot-react-${animKind}`);
    setTimeout(() => el.classList.remove(`mascot-react-${animKind}`), 820);
  }

  spawnMascotFx(fxId, forcedSpeech);
  playMascotChirp(animKind);
}

function cheerHouseMascot(wrapId = 'mascot-sprite-main', fxId = 'mascot-fx-main') {
  const m = state.data?.mascot;
  if (!m) return;
  const isHatched = Boolean(m.stage_dex || m.stage_pet_sprite);
  const speech = isHatched ? `${m.name} used Cheer! ✨` : 'Something is moving inside! ✨';
  animateMascotSpot(wrapId, fxId, 'attack', speech);
}

function renderMascotAndTrailSection() {
  const m = state.data?.mascot;
  const trail = state.data?.quest_trail;
  if (!m || !trail) return '';
  const isAdmin = state.data?.active_user?.role === 'admin';
  const isShared = state.data?.active_user?.role === 'household';
  const sfxOn = isMascotSfxEnabled();
  const habCls = `mascot-hab-${m.species || 'pikachu'}`;

  const packsOn = typeof isPackArenaEnabled === 'function' ? isPackArenaEnabled() : true;
  const currentLap = Number(trail.current_lap || 1);
  const dieMax = Number(trail.die_max || 3);
  const starsPerRoll = Number(trail.stars_per_roll || 3);
  const tilesHtml = (trail.tiles || []).map(t => {
    const isHere = t.space === trail.current_space;
    const isPassed = t.space < trail.current_space;
    const cls = `trail-tile ${isHere ? 'is-here is-mascot-tile' : ''} ${isPassed ? 'is-passed' : ''} trail-type-${t.type}`;
    const displayIcon = (!packsOn && t.type === 'pack') ? '🪙' : t.icon;
    const displayTag = t.type === 'coins'
      ? gbp(t.amount_pence)
      : t.type === 'pack'
        ? (packsOn ? '80p Pack' : '£0.80')
        : t.type === 'boost'
          ? `+${t.spaces || 1}`
          : `LAP ${currentLap}`;
    const displayLabel = (!packsOn && t.type === 'pack') ? 'Bonus Coin Chest (+£0.80 each)' : t.label;
    return `
      <div class="${cls}"
        ${isHere ? `onclick="animateMascotSpot('mascot-sprite-trail','mascot-fx-trail','hop')" title="${esc(m.name)} is on Step ${t.space}: ${esc(displayLabel)} — Click to hop!"` : `title="Step ${t.space}: ${esc(displayLabel)}"`}>
        <span class="trail-num">${t.space}</span>
        ${isHere ? `
          <div class="trail-mascot-wrap" id="mascot-sprite-trail">${renderMascotSpriteMarkup(m, { size: 'sm' })}</div>
          <div class="mascot-fx-layer" id="mascot-fx-trail"></div>
        ` : `<span class="trail-ico">${esc(displayIcon)}</span>`}
        ${t.type !== 'path' ? `<span class="trail-tag">${displayTag}</span>` : ''}
      </div>
    `;
  }).join('');

  const evoStages = Array.isArray(m.stages) ? m.stages : [];
  const evoStripHtml = evoStages.length ? `
    <div class="mascot-evo-strip" aria-label="Evolution Line">
      ${evoStages.map((st, idx) => {
        const unlocked = idx <= (m.stage_index || 0);
        const current = idx === (m.stage_index || 0);
        const shortName = String(st.name || '').replace(/ Egg$/i, '');
        const thumb = st.pet_sprite && typeof renderTamagotchiPetSvg === 'function'
          ? renderTamagotchiPetSvg(st.pet_sprite, { size: 'xs', name: st.name })
          : st.dex
            ? `<img class="mascot-pixel-sprite size-xs" src="${getMascotStaticSpriteUrl(st.dex)}" alt="${esc(st.name)}" loading="lazy" />`
            : renderMascotEggSvg(m.accent, 'sm');
        return `
          <div class="mascot-evo-node ${unlocked ? 'is-unlocked' : ''} ${current ? 'is-current' : ''}"
            style="${current ? `--evo-accent:${esc(m.accent)};` : ''}"
            title="${esc(st.name)} — ${st.min_xp} XP${current ? ' (Current)' : unlocked ? ' (Unlocked)' : ' (Locked)'}">
            ${thumb}
            <span>${esc(shortName)}</span>
          </div>
          ${idx < evoStages.length - 1 ? '<span class="mascot-evo-arrow" aria-hidden="true">➜</span>' : ''}
        `;
      }).join('')}
    </div>
  ` : '';

  const xpSummary = m.next_stage
    ? `${m.xp} / ${m.next_stage.min_xp} XP → ${esc(m.next_stage.name)}`
    : `${m.xp} XP • 👑 Max Stage`;

  return `
    <div class="card mascot-trail-unified" style="border-color:${esc(m.accent)}44;--mascot-accent:${esc(m.accent)};margin-bottom:20px;">
      <!-- Left: Compact Household Partner Habitat & Evolution Line -->
      <div class="mascot-trail-partner-col">
        <div class="mascot-card-top">
          <div class="mascot-habitat-box" style="border-color:${esc(m.accent)};box-shadow:inset 0 0 22px rgba(0,0,0,0.45), 0 0 20px ${esc(m.accent)}40;"
            onclick="animateMascotSpot('mascot-sprite-main','mascot-fx-main')"
            title="Click to animate ${esc(m.name)}!">
            <div class="mascot-habitat-bg ${habCls}">
              <div class="mascot-habitat-stars"></div>
              <div class="mascot-habitat-ground"></div>
            </div>
            <div class="mascot-habitat-shadow"></div>
            <div class="mascot-sprite-stage" id="mascot-sprite-main">
              ${renderMascotSpriteMarkup(m, { size: 'lg' })}
            </div>
            <div class="mascot-fx-layer" id="mascot-fx-main"></div>
            ${renderMascotMoodBadgeHtml(m)}
          </div>

          <div class="mascot-card-meta">
            <div style="display:flex;align-items:center;gap:6px;flex-wrap:wrap;">
              <h2 style="font-size:1.12rem;font-weight:800;margin:0;">${esc(m.name)}</h2>
              <span class="badge-pill" style="background:${esc(m.accent)}22;color:${esc(m.accent)};border:1px solid ${esc(m.accent)}55;">${esc(m.stage_name)}</span>
              <span class="hp-pill ${m.mood.tone}">${esc(m.mood.icon)} ${esc(m.mood.label)}</span>
            </div>
            <div class="muted-xs" style="margin-top:3px;">${esc(m.stage_title)} • ${xpSummary}</div>
            <div style="display:flex;gap:5px;flex-wrap:wrap;margin-top:8px;">
              <button type="button" class="btn btn-xs" onclick="petHouseMascot()">🤗 Pet</button>
              <button type="button" class="btn btn-xs" onclick="cheerHouseMascot()">✨ Cheer</button>
              <button type="button" id="mascot-sfx-btn" class="btn btn-xs" onclick="toggleMascotSfx()" title="${sfxOn ? 'Partner Chirp Sound: ON (click to mute)' : 'Partner Chirp Sound: OFF (click to unmute)'}">${sfxOn ? '🔊' : '🔇'}</button>
              ${isAdmin ? `<button type="button" class="btn btn-xs" onclick="openMascotConfigModal()">✏️ Edit</button>` : ''}
            </div>
          </div>
        </div>

        <div class="mascot-quote" style="border-left:3px solid ${esc(m.accent)};margin-top:10px;">"${esc(m.mood.quote)}"</div>
        ${evoStripHtml}
      </div>

      <!-- Right: Endless Monthly Quest Trail -->
      <div class="mascot-trail-board-col">
        <div style="display:flex;align-items:center;justify-content:space-between;gap:10px;flex-wrap:wrap;margin-bottom:10px;">
          <div>
            <div style="display:flex;align-items:center;gap:7px;flex-wrap:wrap;">
              <h2 style="font-size:1.1rem;font-weight:800;margin:0;">${esc(trail.theme_icon)} ${esc(trail.theme_name)}</h2>
              <span class="badge-pill" style="background:rgba(56,189,248,0.14);color:var(--accent);border:1px solid rgba(56,189,248,0.35);">Lap ${currentLap}</span>
              ${trail.is_new_record ? `<span class="badge-pill" style="background:rgba(245,158,11,0.18);color:var(--text-gold);border:1px solid rgba(245,158,11,0.45);">🔥 NEW RECORD!</span>` : ''}
            </div>
            <div class="muted-xs" style="margin-top:3px;">
              <strong>${trail.current_space}</strong> step${trail.current_space === 1 ? '' : 's'} this month • ⭐ ${trail.stars_total} stars
              ${trail.best_record && trail.best_record.steps > 0 ? ` • 🏆 Best: <strong>${trail.best_record.steps}</strong>${trail.best_record.month_key !== trail.month_key ? ` (${esc(trail.best_record.month_key)})` : ''}` : ''}
            </div>
          </div>
          <div style="display:flex;align-items:center;gap:7px;flex-wrap:wrap;">
            <span class="q-stat-pill">🎲 <strong>${trail.rolls_banked}</strong> ready</span>
            ${!isShared ? `
              <button class="btn btn-gold btn-sm" onclick="rollQuestTrailDie()" ${trail.can_roll_now ? '' : 'disabled'}>
                🎲 Roll (1–${dieMax})
              </button>
            ` : ''}
          </div>
        </div>

        <div class="trail-board-grid">
          ${tilesHtml}
        </div>

        <div style="display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:6px;margin-top:9px;font-size:0.76rem;" class="muted-xs">
          <span>Every ${starsPerRoll} chores/quests = 1 roll (${trail.stars_to_next_roll} more for next) • Endless monthly laps</span>
          <span>Today: ${trail.rolls_today}/${trail.max_rolls_per_day} rolls</span>
        </div>

        ${(trail.past_months || []).length ? `
          <div class="trail-records-strip">
            <span class="muted-xs" style="font-weight:700;">🏆 Past Scores:</span>
            ${trail.past_months.slice(0, 4).map(pm => `
              <span class="trail-record-chip" title="${esc(pm.theme_name)} (${pm.laps} lap${pm.laps === 1 ? '' : 's'})">
                ${esc(pm.month_key)}: <strong>${pm.steps} steps</strong>
              </span>
            `).join('')}
          </div>
        ` : ''}

        ${(trail.history || []).length ? `
          <div style="margin-top:8px;padding-top:8px;border-top:1px solid var(--border);font-size:0.76rem;">
            ${trail.history.slice(0, 2).map(h => `
              <div style="display:flex;justify-content:space-between;gap:8px;padding:2px 0;">
                <span>${esc(h.avatar || '⚡')} <strong>${esc(h.by)}</strong> rolled 🎲 <strong>${h.die}</strong> → Step ${h.space} ${esc(h.tile_icon || '')}</span>
                <span class="muted-xs">${esc(h.reward_summary || '')}</span>
              </div>
            `).join('')}
          </div>
        ` : ''}
      </div>
    </div>
  `;
}

async function petHouseMascot(wrapId = 'mascot-sprite-main', fxId = 'mascot-fx-main') {
  animateMascotSpot(wrapId, fxId);
  try {
    const res = await api('/api/mascot/pet', { method: 'POST', body: '{}' });
    toast(`🐾 ${res.message}`, 'gold');
  } catch (err) {
    toast(err.message, 'error');
  }
}

async function rollQuestTrailDie() {
  try {
    const res = await api('/api/trail/roll', { method: 'POST', body: '{}' });
    const rewardText = (res.rewards_summary || []).length ? ` — ${res.rewards_summary.join(' ')}` : '';
    const lapTag = res.lap ? ` (Lap ${res.lap})` : '';
    toast(`🎲 Rolled +${res.die}! Now at Step ${res.space}${lapTag}${rewardText}`, 'gold');
    await refreshAll();
    setTimeout(() => animateMascotSpot('mascot-sprite-trail', 'mascot-fx-trail', 'hop', `Step ${res.space}! 🎲`), 120);
  } catch (err) {
    toast(err.message, 'error');
  }
}

function filterMascotSpeciesGrid(cat, btnEl) {
  const modal = btnEl?.closest('.modal-card') || document.getElementById('modal-root');
  if (!modal) return;
  modal.querySelectorAll('.mascot-cat-tab').forEach(b => b.classList.remove('active'));
  if (btnEl) btnEl.classList.add('active');
  modal.querySelectorAll('.mascot-species-opt').forEach(card => {
    const c = card.getAttribute('data-cat') || 'pokemon';
    card.style.display = (cat === 'all' || c === cat) ? '' : 'none';
  });
}

function openMascotConfigModal() {
  const m = state.data?.mascot;
  if (!m) return;
  const allSp = m.all_species || [];
  const pokeCount = allSp.filter(s => (s.category || 'pokemon') === 'pokemon').length;
  const petCount = allSp.filter(s => s.category === 'pet').length;
  const packsOn = typeof isPackArenaEnabled === 'function' ? isPackArenaEnabled() : true;
  const defaultCat = (!packsOn && m.category === 'pet') ? 'pet' : 'all';

  openModal(`
    <div class="modal-head">
      <h2>🐾 Choose Household Partner</h2>
      <button class="modal-close" onclick="closeModal()">✕</button>
    </div>
    <form onsubmit="saveMascotConfig(event)">
      <div class="form-group">
        <label>Partner Nickname</label>
        <input name="name" required maxlength="28" value="${esc(m.name)}" />
      </div>
      <div class="form-group">
        <div style="display:flex;align-items:center;justify-content:space-between;gap:8px;flex-wrap:wrap;margin-bottom:8px;">
          <label style="margin:0;">Partner Evolution Line (hatches from Egg)</label>
          <div class="mascot-cat-tabs">
            <button type="button" class="mascot-cat-tab ${defaultCat === 'all' ? 'active' : ''}" onclick="filterMascotSpeciesGrid('all', this)">🐾 All (${allSp.length})</button>
            <button type="button" class="mascot-cat-tab" onclick="filterMascotSpeciesGrid('pokemon', this)">⚡ Pokémon (${pokeCount})</button>
            <button type="button" class="mascot-cat-tab ${defaultCat === 'pet' ? 'active' : ''}" onclick="filterMascotSpeciesGrid('pet', this)">🐣 Virtual Pets (${petCount})</button>
          </div>
        </div>
        <div class="mascot-species-grid">
          ${allSp.map(sp => {
            const cat = sp.category || 'pokemon';
            const hiddenStyle = (defaultCat !== 'all' && cat !== defaultCat) ? 'display:none;' : '';
            return `
            <label class="mascot-species-opt ${sp.id === m.species ? 'active' : ''}" data-cat="${esc(cat)}" style="${hiddenStyle}">
              <input type="radio" name="species" value="${esc(sp.id)}" ${sp.id === m.species ? 'checked' : ''} style="display:none;" onchange="this.closest('.mascot-species-grid').querySelectorAll('.mascot-species-opt').forEach(el=>el.classList.remove('active'));this.closest('.mascot-species-opt').classList.add('active');" />
              <div class="mascot-species-sprites">
                ${sp.stages.slice(1).map(st => st.pet_sprite && typeof renderTamagotchiPetSvg === 'function'
                  ? renderTamagotchiPetSvg(st.pet_sprite, { size: 'xs', name: st.name })
                  : st.dex
                    ? `<img class="mascot-pixel-sprite size-xs" src="${getMascotStaticSpriteUrl(st.dex)}" alt="${esc(st.name)}" loading="lazy" />`
                    : `<span>${esc(st.icon)}</span>`).join('<span class="mascot-evo-arrow">→</span>')}
              </div>
              <div style="font-weight:800;font-size:0.84rem;margin-top:4px;display:flex;align-items:center;justify-content:center;gap:5px;">
                <span>${esc(sp.label)}</span>
                <span class="mascot-cat-pill ${cat === 'pet' ? 'is-pet' : ''}">${cat === 'pet' ? 'Pet' : 'PKM'}</span>
              </div>
              <div class="muted-xs">${sp.stages.slice(1).map(st => st.name).join(' → ')}</div>
            </label>
          `;
          }).join('')}
        </div>
      </div>
      <div style="display:flex;justify-content:flex-end;gap:8px;margin-top:14px;">
        <button type="button" class="btn" onclick="closeModal()">Cancel</button>
        <button type="submit" class="btn btn-primary">Save Partner</button>
      </div>
    </form>
  `);
}

async function saveMascotConfig(e) {
  e.preventDefault();
  const fd = new FormData(e.target);
  try {
    await api('/api/admin/mascot', {
      method: 'PATCH',
      body: JSON.stringify({
        name: fd.get('name'),
        species: fd.get('species'),
      }),
    });
    closeModal();
    toast('🐾 Household Partner updated!', 'gold');
    await refreshAll();
  } catch (err) {
    toast(err.message, 'error');
  }
}

// ============================================================================
// 2. VAULT CARD "TRADE-UP FORGE" (5 CARDS -> 1 HOUSE-EDGED MYSTERY CARD)
// ============================================================================
function renderVaultForgeSubTab() {
  const vault = (state.vaultCards || []).filter(c => !c.is_sold && !c.is_locked);
  const selectedSet = new Set(featuresState.forgeSelectedIds.filter(id => vault.some(c => c.id === id)));
  featuresState.forgeSelectedIds = [...selectedSet];

  const selectedCards = vault.filter(c => selectedSet.has(c.id));
  const inputPence = selectedCards.reduce((a, c) => a + (c.market_value_pence || 10), 0);

  return `
    <div class="card" style="margin-bottom:16px;border-color:rgba(249,115,22,0.45);">
      <div style="display:flex;justify-content:space-between;align-items:flex-start;gap:12px;flex-wrap:wrap;">
        <div>
          <h2 style="font-size:1.2rem;font-weight:800;margin-bottom:4px;">🔥 Vault Trade-Up Forge</h2>
          <p class="muted-xs" style="max-width:680px;line-height:1.5;">
            Sacrifice <strong>5 unlocked Vault cards</strong> to forge <strong>1 mystery Pokémon card</strong> — turn bulk duplicates into a shot at a <strong>1.5×–4.5× Upgrade</strong> or graded <strong>PSA 9 / PSA 10</strong> hit!
          </p>
        </div>
        <div style="display:flex;gap:8px;flex-wrap:wrap;align-items:center;">
          <button class="btn btn-sm" onclick="forgeAutoPickLowest()">⚡ Auto-Pick 5 Lowest</button>
          ${selectedCards.length ? `<button class="btn btn-sm" onclick="forgeClearSelection()">Clear</button>` : ''}
        </div>
      </div>

      <div class="forge-slots-bar">
        ${[0, 1, 2, 3, 4].map(idx => {
          const card = selectedCards[idx];
          if (!card) {
            return `<div class="forge-slot empty"><span>Slot ${idx + 1}</span></div>`;
          }
          return `
            <div class="forge-slot filled" onclick="toggleForgeCard(${card.id})" title="Click to remove">
              <img src="${esc(card.image_url || '')}" alt="${esc(card.card_name || card.name || '')}" onerror="this.style.display='none'" />
              <div class="forge-slot-meta">
                <div style="font-weight:700;font-size:0.74rem;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;">${esc(card.card_name || card.name || '')}</div>
                <div class="text-gold" style="font-size:0.72rem;font-weight:800;">${gbp(card.market_value_pence)}</div>
              </div>
            </div>
          `;
        }).join('')}
      </div>

      <div style="display:flex;justify-content:space-between;align-items:center;gap:12px;flex-wrap:wrap;margin-top:12px;padding-top:12px;border-top:1px solid var(--border);">
        <div style="font-size:0.86rem;">
          Selected: <strong>${selectedCards.length} / 5</strong> • Combined Input Value: <strong class="text-gold">${gbp(inputPence)}</strong>
          <span class="muted-xs" style="margin-left:8px;">(55% Small Forge • 27% Steady • 12% Upgrade • 5% Super • 1% Mythic)</span>
        </div>
        <button class="btn btn-gold" onclick="executeVaultForge()" ${selectedCards.length === 5 ? '' : 'disabled'}>
          🔥 Forge 5 Cards Now
        </button>
      </div>
    </div>

    ${!vault.length ? `
      <div class="card" style="text-align:center;padding:30px;">
        <div style="font-size:2rem;margin-bottom:6px;">🔥</div>
        <div style="font-weight:800;">No unlocked Vault cards available</div>
        <div class="muted-xs">Rip some packs in the Pack Arena or unlock cards in your Vault to use the Trade-Up Forge.</div>
      </div>
    ` : `
      <div class="forge-pick-grid">
        ${vault.slice().sort((a, b) => a.market_value_pence - b.market_value_pence).map(c => {
          const picked = selectedSet.has(c.id);
          return `
            <div class="forge-pick-card ${picked ? 'selected' : ''}" onclick="toggleForgeCard(${c.id})">
              <div class="forge-pick-check">${picked ? '✓' : '+'}</div>
              <img src="${esc(c.image_url || '')}" alt="${esc(c.card_name || c.name || '')}" loading="lazy" />
              <div style="font-weight:700;font-size:0.78rem;margin-top:6px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;">${esc(c.card_name || c.name || '')}</div>
              <div class="muted-xs" style="font-size:0.7rem;">${esc(c.grade || 'RAW')}</div>
              <div class="text-gold" style="font-weight:800;font-size:0.8rem;">${gbp(c.market_value_pence)}</div>
            </div>
          `;
        }).join('')}
      </div>
    `}
  `;
}

function toggleForgeCard(cardId) {
  const idx = featuresState.forgeSelectedIds.indexOf(cardId);
  if (idx >= 0) {
    featuresState.forgeSelectedIds.splice(idx, 1);
  } else {
    if (featuresState.forgeSelectedIds.length >= 5) {
      return toast('You already picked 5 cards — remove one or click Forge!', 'info');
    }
    featuresState.forgeSelectedIds.push(cardId);
  }
  renderCurrentTab();
}

function forgeAutoPickLowest() {
  const unlocked = (state.vaultCards || [])
    .filter(c => !c.is_sold && !c.is_locked)
    .sort((a, b) => a.market_value_pence - b.market_value_pence);
  if (unlocked.length < 5) return toast('You need at least 5 unlocked cards in your Vault to forge!', 'error');
  featuresState.forgeSelectedIds = unlocked.slice(0, 5).map(c => c.id);
  renderCurrentTab();
}

function forgeClearSelection() {
  featuresState.forgeSelectedIds = [];
  renderCurrentTab();
}

async function executeVaultForge() {
  if (featuresState.forgeSelectedIds.length !== 5) return;
  if (!confirm('Sacrifice these 5 cards permanently into the Trade-Up Forge for 1 mystery card?')) return;
  try {
    const res = await api('/api/vault/forge', {
      method: 'POST',
      body: JSON.stringify({ vault_card_ids: featuresState.forgeSelectedIds }),
    });
    featuresState.forgeSelectedIds = [];
    const c = res.card;
    const isProfit = c.market_value_pence >= res.input_value_pence;
    openModal(`
      <div class="modal-head">
        <h2>🔥 ${esc(res.forge_tier)}</h2>
        <button class="modal-close" onclick="closeModal()">✕</button>
      </div>
      <div style="text-align:center;padding:8px 0;">
        <img src="${esc(c.image_url || '')}" alt="${esc(c.card_name || c.name || '')}" style="max-width:210px;border-radius:12px;box-shadow:0 16px 38px rgba(0,0,0,0.55);margin-bottom:12px;" />
        <div style="font-size:1.25rem;font-weight:800;">${esc(c.card_name || c.name || '')}</div>
        <div class="muted-xs" style="margin-top:2px;">${esc(c.set_name || '')} • ${esc(c.grade)}</div>
        <div style="display:flex;justify-content:center;gap:10px;margin:12px 0;flex-wrap:wrap;">
          <span class="q-stat-pill">Input: ${gbp(res.input_value_pence)}</span>
          <span class="q-stat-pill" style="color:${isProfit ? 'var(--green)' : 'var(--amber)'};font-weight:800;">Forged: ${gbp(c.market_value_pence)} (${res.multiplier}×)</span>
        </div>
        <div style="display:flex;justify-content:center;gap:8px;margin-top:14px;">
          <button class="btn btn-gold" onclick="closeModal();sellVaultCard(${c.id})">💰 Quick-Sell (${gbp(c.sell_value_pence || Math.round(c.market_value_pence * 0.8))})</button>
          <button class="btn btn-primary" onclick="closeModal()">💎 Keep in Vault</button>
        </div>
      </div>
    `);
    await refreshAll();
    if (typeof fetchVault === 'function') await fetchVault();
  } catch (err) {
    toast(err.message, 'error');
  }
}

// ============================================================================
// 3. HOUSEHOLD SUB-TABS: INSIGHTS & ANALYTICS + STRICT MODE APPROVALS
// ============================================================================
async function setHouseholdSubTab(sub) {
  featuresState.householdSubTab = sub;
  if (sub === 'insights') await loadHouseholdInsights();
  if (sub === 'approvals') await loadApprovalsQueue();
  renderCurrentTab();
}

async function loadHouseholdInsights() {
  try {
    featuresState.insights = await api('/api/insights');
  } catch (err) {
    toast(err.message, 'error');
  }
}

async function loadApprovalsQueue() {
  try {
    featuresState.approvals = await api('/api/approvals');
  } catch (err) {
    toast(err.message, 'error');
  }
}

function renderHouseholdInsightsSubTab() {
  const ins = featuresState.insights;
  if (!ins) {
    loadHouseholdInsights().then(() => renderCurrentTab());
    return `<div class="card" style="padding:32px;text-align:center;">Loading Household Insights…</div>`;
  }

  const maxDay = Math.max(1, ...(ins.weekday_breakdown || []).map(d => d.count));
  const econ = ins.pack_economy || {};

  return `
    <div class="two-col" style="margin-bottom:16px;">
      <div class="card">
        <h3 style="font-size:1.05rem;font-weight:800;margin-bottom:4px;">👥 30-Day Chore Contribution Split</h3>
        <div class="muted-xs" style="margin-bottom:14px;">${ins.total_tasks_30d} chores &amp; quests completed in the last 30 days</div>
        ${(ins.per_player || []).map(p => `
          <div style="margin-bottom:12px;">
            <div style="display:flex;justify-content:space-between;font-size:0.86rem;margin-bottom:4px;">
              <span>${esc(p.avatar || '⚡')} <strong>${esc(p.name)}</strong> <span class="muted-xs">(Lv ${p.level})</span></span>
              <span><strong>${p.total_tasks_30d}</strong> tasks (${p.share_pct}%) • <span class="text-gold">${gbp(p.coins_30d)}</span></span>
            </div>
            <div class="hp-bar-track" style="height:10px;">
              <div class="hp-bar-fill healthy" style="width:${Math.max(4, p.share_pct)}%;"></div>
            </div>
          </div>
        `).join('')}
      </div>

      <div class="card">
        <h3 style="font-size:1.05rem;font-weight:800;margin-bottom:4px;">📅 Busiest Cleaning Days (Last 30 Days)</h3>
        <div class="muted-xs" style="margin-bottom:14px;">When the household gets the most done</div>
        <div class="insights-day-bars">
          ${(ins.weekday_breakdown || []).map(d => {
            const hPct = Math.max(8, Math.round((d.count / maxDay) * 100));
            return `
              <div class="insights-day-col">
                <div class="insights-day-num">${d.count}</div>
                <div class="insights-day-track">
                  <div class="insights-day-fill" style="height:${hPct}%;"></div>
                </div>
                <div class="insights-day-lbl">${esc(d.day)}</div>
              </div>
            `;
          }).join('')}
        </div>
      </div>
    </div>

    <div class="two-col">
      <div class="card">
        <h3 style="font-size:1.05rem;font-weight:800;margin-bottom:4px;">⚠️ Most Frequently Slipping Chores</h3>
        <div class="muted-xs" style="margin-bottom:12px;">Chores currently lowest HP or rescued most often over the last 30 days</div>
        ${!(ins.slipping_chores || []).length ? `<div class="muted-xs">No chores yet.</div>` : `
          <div style="display:flex;flex-direction:column;gap:8px;">
            ${ins.slipping_chores.map(c => `
              <div class="insight-slip-row">
                <div style="min-width:0;flex:1;">
                  <div style="font-weight:700;font-size:0.88rem;">${esc(c.room_icon)} ${esc(c.title)} <span class="muted-xs">(${esc(c.room_name)})</span></div>
                  <div class="muted-xs">${esc(c.schedule_label)} • ${c.completions_30d} done / ${c.rescues_30d} overdue rescues (30d)</div>
                </div>
                <span class="hp-pill ${c.status}">${c.hp}% HP</span>
                <button class="btn btn-success btn-xs" onclick="completeChore(${c.id})">✓ Done</button>
              </div>
            `).join('')}
          </div>
        `}
      </div>

      ${(typeof isPackArenaEnabled !== 'function' || isPackArenaEnabled()) ? `
      <div class="card">
        <h3 style="font-size:1.05rem;font-weight:800;margin-bottom:4px;">🎴 Pack Arena Stats</h3>
        <div class="muted-xs" style="margin-bottom:14px;">Lifetime household packs opened &amp; card value pulled</div>
        <div class="insights-econ-grid" style="grid-template-columns:repeat(3,1fr);">
          <div class="insights-econ-box">
            <div class="muted-xs">Packs Opened</div>
            <div style="font-size:1.35rem;font-weight:900;">${econ.packs_opened || 0}</div>
          </div>
          <div class="insights-econ-box">
            <div class="muted-xs">Total Spent</div>
            <div style="font-size:1.35rem;font-weight:900;" class="text-gold">${gbp(econ.total_spend_pence || 0)}</div>
          </div>
          <div class="insights-econ-box">
            <div class="muted-xs">Total Card Value</div>
            <div style="font-size:1.35rem;font-weight:900;color:var(--green);">${gbp(econ.total_value_pence || 0)}</div>
          </div>
        </div>
        ${econ.top_card ? `
          <div style="margin-top:12px;padding:10px 12px;border-radius:10px;background:var(--surface-inset);border:1px solid var(--border);font-size:0.84rem;">
            👑 <strong>Biggest Household Pull:</strong> ${esc(econ.top_card.name)} (${esc(econ.top_card.grade)}) — <strong class="text-gold">${gbp(econ.top_card.market_value_pence)}</strong> by ${esc(econ.top_card.owner_name)}
          </div>
        ` : ''}
      </div>
      ` : `
      <div class="card">
        <h3 style="font-size:1.05rem;font-weight:800;margin-bottom:4px;">🏆 30-Day Household Highlights</h3>
        <div class="muted-xs" style="margin-bottom:14px;">${typeof isCasinoEnabled === 'function' && isCasinoEnabled() ? 'Casino Mode active — chores fund games &amp; Real-Life Rewards!' : 'Chores-Only Mode active — earning coins for Real-Life Rewards!'}</div>
        <div class="insights-econ-grid">
          <div class="insights-econ-box">
            <div class="muted-xs">Tasks Done (30d)</div>
            <div style="font-size:1.35rem;font-weight:900;color:var(--green);">${ins.total_tasks_30d || 0}</div>
          </div>
          <div class="insights-econ-box">
            <div class="muted-xs">Coins Earned (30d)</div>
            <div style="font-size:1.35rem;font-weight:900;" class="text-gold">${gbp((ins.per_player || []).reduce((a, p) => a + (p.coins_30d || 0), 0))}</div>
          </div>
        </div>
      </div>
      `}
    </div>

    ${(() => {
      const cEcon = ins.casino_economy || {};
      const showCasinoCard = (typeof isCasinoEnabled !== 'function' || isCasinoEnabled()) || (cEcon.plays || 0) > 0;
      if (!showCasinoCard) return '';
      const net = Number(cEcon.net_pnl_pence || 0);
      return `
    <div class="card" style="margin-top:16px;">
      <div style="display:flex;justify-content:space-between;align-items:center;gap:8px;flex-wrap:wrap;margin-bottom:12px;">
        <div>
          <h3 style="font-size:1.05rem;font-weight:800;margin-bottom:2px;">🎰 Casino Stats</h3>
          <div class="muted-xs">Lifetime household plays &amp; payouts across all 7 casino games</div>
        </div>
        ${cEcon.biggest_win_pence ? `<span class="q-stat-pill">🏆 Biggest Win: <strong class="mono text-gold">${gbp(cEcon.biggest_win_pence)}</strong></span>` : ''}
      </div>
      <div class="insights-econ-grid" style="grid-template-columns:repeat(auto-fit,minmax(130px,1fr));">
        <div class="insights-econ-box">
          <div class="muted-xs">Total Plays</div>
          <div style="font-size:1.3rem;font-weight:900;">${cEcon.plays || 0}</div>
        </div>
        <div class="insights-econ-box">
          <div class="muted-xs">Total Wagered</div>
          <div style="font-size:1.3rem;font-weight:900;" class="text-gold">${gbp(cEcon.wagered_pence || 0)}</div>
        </div>
        <div class="insights-econ-box">
          <div class="muted-xs">Total Won</div>
          <div style="font-size:1.3rem;font-weight:900;color:var(--green);">${gbp(cEcon.won_pence || 0)}</div>
        </div>
        <div class="insights-econ-box">
          <div class="muted-xs">Player Net P&amp;L</div>
          <div style="font-size:1.3rem;font-weight:900;color:${net >= 0 ? 'var(--green)' : 'var(--text-red)'};">${net >= 0 ? '+' : '-'}${gbp(Math.abs(net))}</div>
        </div>
      </div>
    </div>`;
    })()}
  `;
}

function renderHouseholdApprovalsSubTab() {
  const data = featuresState.approvals;
  if (!data) {
    loadApprovalsQueue().then(() => renderCurrentTab());
    return `<div class="card" style="padding:32px;text-align:center;">Loading Strict Mode Approvals…</div>`;
  }
  const isAdmin = state.data?.active_user?.role === 'admin';
  const subs = data.submissions || [];

  return `
    <div class="card" style="margin-bottom:16px;">
      <div style="display:flex;justify-content:space-between;align-items:center;gap:12px;flex-wrap:wrap;">
        <div>
          <h3 style="font-size:1.1rem;font-weight:800;margin-bottom:4px;">🛡️ Strict Mode Chore Approvals</h3>
          <div class="muted-xs">
            When enabled on a chore (or globally for Child accounts), completions wait here with optional 📸 proof photos until an Admin approves them.
          </div>
        </div>
        ${isAdmin ? `
          <label style="display:flex;align-items:center;gap:8px;font-weight:700;font-size:0.86rem;cursor:pointer;padding:8px 12px;border-radius:10px;background:var(--surface-inset);border:1px solid var(--border-strong);">
            <input type="checkbox" ${data.strict_mode_children ? 'checked' : ''} onchange="toggleStrictModeChildren(this.checked)" style="width:auto;" />
            Require Admin Approval for Child Accounts
          </label>
        ` : ''}
      </div>
    </div>

    ${!subs.length ? `
      <div class="card" style="text-align:center;padding:30px;">
        <div style="font-size:2rem;margin-bottom:6px;">✅</div>
        <div style="font-weight:800;">No chore submissions waiting right now</div>
        <div class="muted-xs">Enable "Require Admin Approval" on any chore or toggle Strict Mode for Child accounts above.</div>
      </div>
    ` : `
      <div style="display:flex;flex-direction:column;gap:10px;">
        ${subs.map(s => `
          <div class="card" style="padding:14px 16px;border-left:4px solid ${s.status === 'pending' ? '#f59e0b' : s.status === 'approved' ? '#22c55e' : '#ef4444'};">
            <div style="display:flex;justify-content:space-between;align-items:flex-start;gap:12px;flex-wrap:wrap;">
              <div style="flex:1;min-width:220px;">
                <div style="display:flex;align-items:center;gap:8px;flex-wrap:wrap;margin-bottom:4px;">
                  <span style="font-weight:800;font-size:0.98rem;">${esc(s.room_icon)} ${esc(s.chore_title)}</span>
                  <span class="hp-pill ${s.status === 'pending' ? 'warning' : s.status === 'approved' ? 'healthy' : 'critical'}">${esc(s.status.toUpperCase())}</span>
                </div>
                <div class="muted-xs">
                  Submitted by ${esc(s.user_avatar || '⚡')} <strong>${esc(s.user_name)}</strong> (${esc(s.room_name)}) • ${esc(new Date(s.created_at + 'Z').toLocaleString())}
                </div>
                ${s.note ? `<div class="log-note-chip" style="margin-top:6px;">📝 ${esc(s.note)}</div>` : ''}
                ${s.review_note ? `<div class="muted-xs" style="margin-top:5px;">Admin note (${esc(s.reviewer_name || 'Admin')}): "${esc(s.review_note)}"</div>` : ''}
              </div>
              ${s.proof_image_data ? `
                <img src="${esc(s.proof_image_data)}" alt="Proof photo" onclick="openProofLightbox(this.src)" style="width:92px;height:92px;object-fit:cover;border-radius:10px;border:1px solid var(--border-strong);cursor:zoom-in;" />
              ` : ''}
              ${isAdmin && s.status === 'pending' ? `
                <div style="display:flex;gap:6px;flex-wrap:wrap;">
                  <button class="btn btn-success btn-sm" onclick="reviewChoreSubmission(${s.id}, 'approve')">✅ Approve</button>
                  <button class="btn btn-danger btn-sm" onclick="reviewChoreSubmission(${s.id}, 'reject')">✕ Reject</button>
                </div>
              ` : ''}
            </div>
          </div>
        `).join('')}
      </div>
    `}
  `;
}

function openProofLightbox(src) {
  openModal(`
    <div class="modal-head">
      <h2>📸 Chore Proof Photo</h2>
      <button class="modal-close" onclick="closeModal()">✕</button>
    </div>
    <div style="text-align:center;">
      <img src="${esc(src)}" alt="Proof photo" style="max-width:100%;max-height:70vh;border-radius:12px;" />
    </div>
  `);
}

async function toggleStrictModeChildren(enabled) {
  try {
    await api('/api/admin/strict-mode', {
      method: 'PATCH',
      body: JSON.stringify({ strict_mode_children: Boolean(enabled) }),
    });
    toast(enabled ? '🛡️ Strict Mode enabled for Child accounts!' : 'Strict Mode disabled for Child accounts.', 'gold');
    await loadApprovalsQueue();
    await refreshAll();
  } catch (err) {
    toast(err.message, 'error');
  }
}

async function reviewChoreSubmission(subId, action) {
  let reviewNote = '';
  if (action === 'reject') {
    const resp = prompt('Optional feedback note for why it needs another look:', '');
    if (resp === null) return;
    reviewNote = resp;
  }
  try {
    await api(`/api/approvals/${subId}/review`, {
      method: 'POST',
      body: JSON.stringify({ action, review_note: reviewNote }),
    });
    toast(action === 'approve' ? '✅ Chore approved — coins & XP awarded!' : '✕ Submission rejected.', action === 'approve' ? 'gold' : 'info');
    await loadApprovalsQueue();
    await refreshAll();
  } catch (err) {
    toast(err.message, 'error');
  }
}

// Proof photo client-side compression helper (~640px max JPEG so SQLite stays lean)
function compressProofImageFile(file) {
  return new Promise((resolve) => {
    if (!file) return resolve('');
    const reader = new FileReader();
    reader.onload = () => {
      const img = new Image();
      img.onload = () => {
        const maxDim = 640;
        let { width, height } = img;
        if (width > maxDim || height > maxDim) {
          const ratio = Math.min(maxDim / width, maxDim / height);
          width = Math.round(width * ratio);
          height = Math.round(height * ratio);
        }
        const canvas = document.createElement('canvas');
        canvas.width = width;
        canvas.height = height;
        const ctx = canvas.getContext('2d');
        ctx.drawImage(img, 0, 0, width, height);
        resolve(canvas.toDataURL('image/jpeg', 0.72));
      };
      img.onerror = () => resolve('');
      img.src = reader.result;
    };
    reader.onerror = () => resolve('');
    reader.readAsDataURL(file);
  });
}

// ============================================================================
// 4. HOUSEHOLD LOG CHEERS
// ============================================================================
async function toggleActivityCheer(activityId) {
  try {
    const res = await api(`/api/activity/${activityId}/cheer`, { method: 'POST', body: '{}' });
    toast(res.cheered ? '👏 Sent a Cheer!' : 'Cheer removed', res.cheered ? 'gold' : 'info');
    if (typeof loadFilteredActivity === 'function' && state.tab === 'household') {
      await loadFilteredActivity();
    } else {
      await refreshAll();
    }
  } catch (err) {
    toast(err.message, 'error');
  }
}

// ============================================================================
// 5. 15-MINUTE SPEED CLEAN BLITZ MODE
// ============================================================================
function openSpeedCleanModal() {
  const allChores = (state.data?.rooms || []).flatMap(r =>
    (r.chores || []).map(c => ({ ...c, room_name: r.name, room_icon: r.icon }))
  );
  if (!allChores.length) return toast('Add some chores first to start a 15-Minute Speed Clean!', 'info');

  const players = (state.data?.users || []).filter(u => u.role !== 'household');
  const me = state.data?.active_user;
  const defaultPartner = players.find(p => p.id !== me?.id) || players[0] || null;

  if (!featuresState.blitz.open) {
    const urgent = allChores
      .slice()
      .sort((a, b) => a.health.hp - b.health.hp)
      .slice(0, 4)
      .map(c => c.id);
    featuresState.blitz.choreIds = urgent;
    featuresState.blitz.completedIds = [];
    featuresState.blitz.completedLabels = {};
    featuresState.blitz.actorByChore = {};
    featuresState.blitz.mode = 'per_task'; // 'per_task' | 'split_all'
    featuresState.blitz.partnerId = defaultPartner ? String(defaultPartner.id) : '';
    featuresState.blitz.secondsLeft = 15 * 60;
    featuresState.blitz.running = false;
    featuresState.blitz.open = true;
  }
  renderSpeedCleanModal();
}

function setBlitzMode(mode) {
  featuresState.blitz.mode = mode === 'split_all' ? 'split_all' : 'per_task';
  renderSpeedCleanModal();
}

function setBlitzPartner(partnerVal) {
  featuresState.blitz.partnerId = String(partnerVal || '');
  renderSpeedCleanModal();
}

function setBlitzChoreActor(choreId, userId) {
  if (!featuresState.blitz.actorByChore) featuresState.blitz.actorByChore = {};
  featuresState.blitz.actorByChore[choreId] = Number(userId);
}

function renderSpeedCleanModal() {
  const b = featuresState.blitz;
  const allChores = (state.data?.rooms || []).flatMap(r =>
    (r.chores || []).map(c => ({ ...c, room_name: r.name, room_icon: r.icon }))
  );
  const picked = b.choreIds.map(id => allChores.find(c => c.id === id)).filter(Boolean);
  const mins = String(Math.floor(b.secondsLeft / 60)).padStart(2, '0');
  const secs = String(b.secondsLeft % 60).padStart(2, '0');
  const doneCount = picked.filter(c => b.completedIds.includes(c.id)).length;
  const allDone = picked.length > 0 && doneCount === picked.length;

  const me = state.data?.active_user;
  const isShared = me?.role === 'household';
  const canPickActor = me?.role !== 'child';
  const players = (state.data?.users || []).filter(u => u.role !== 'household');
  const otherPlayers = players.filter(p => p.id !== me?.id);
  const hasTeam = players.length >= 2;

  if (hasTeam && !b.partnerId) {
    b.partnerId = otherPlayers.length ? String(otherPlayers[0].id) : 'all';
  }
  const splitAllMode = hasTeam && b.mode === 'split_all';
  const partnerObj = players.find(p => String(p.id) === String(b.partnerId));
  const splitTargetLabel = b.partnerId === 'all' || isShared
    ? `All ${players.length} Members`
    : partnerObj
    ? `50/50 w/ ${partnerObj.avatar} ${partnerObj.name}`
    : '50/50';

  openModal(`
    <div class="modal-head">
      <h2>⏱️ 15-Minute Speed Clean Blitz</h2>
      <button class="modal-close" onclick="closeSpeedCleanModal()">✕</button>
    </div>
    <div style="text-align:center;margin-bottom:12px;">
      <div class="blitz-timer-display ${b.running ? 'is-running' : ''} ${b.secondsLeft <= 60 ? 'is-low' : ''}">
        ${mins}:${secs}
      </div>
      <div class="muted-xs" style="margin-bottom:10px;">
        ${allDone ? '🎉 BLITZ COMPLETE! Incredible hustle!' : `Knock out these ${picked.length} highest-impact chores (${doneCount}/${picked.length} done)`}
      </div>
      <div style="display:flex;justify-content:center;gap:8px;flex-wrap:wrap;">
        <button class="btn ${b.running ? 'btn-gold' : 'btn-primary'} btn-sm" onclick="toggleBlitzTimer()">
          ${b.running ? '⏸ Pause Timer' : '▶ Start 15:00 Timer'}
        </button>
        <button class="btn btn-sm" onclick="resetBlitzTimer()">↺ Reset</button>
      </div>
    </div>

    ${hasTeam ? `
      <div class="blitz-team-bar">
        <div style="display:flex;justify-content:space-between;align-items:center;gap:8px;flex-wrap:wrap;">
          <div style="display:flex;gap:6px;flex-wrap:wrap;">
            <button type="button" class="btn btn-xs ${!splitAllMode ? 'btn-primary' : ''}" onclick="setBlitzMode('per_task')">
              👤 Pick Per Task
            </button>
            <button type="button" class="btn btn-xs ${splitAllMode ? 'btn-gold' : ''}" onclick="setBlitzMode('split_all')">
              🤝 Split All Tasks
            </button>
          </div>
          ${!isShared ? `
            <div style="display:flex;align-items:center;gap:6px;flex-wrap:wrap;">
              <span class="muted-xs" style="font-weight:700;">Split with:</span>
              <select class="blitz-who-select" style="min-width:120px;flex:0 1 auto;" onchange="setBlitzPartner(this.value)">
                ${otherPlayers.map(p => `<option value="${p.id}" ${String(b.partnerId) === String(p.id) ? 'selected' : ''}>${esc(p.avatar)} ${esc(p.name)} (50/50)</option>`).join('')}
                ${players.length > 2 ? `<option value="all" ${b.partnerId === 'all' ? 'selected' : ''}>🏠 Everyone (Even Split)</option>` : ''}
              </select>
            </div>
          ` : `<span class="muted-xs">Split All splits evenly across all ${players.length} members</span>`}
        </div>
      </div>
    ` : ''}

    <div style="display:flex;flex-direction:column;gap:8px;">
      ${picked.map(c => {
        const isDone = b.completedIds.includes(c.id);
        const doneLabel = b.completedLabels?.[c.id] || '✓ Done!';
        const defaultActorId = b.actorByChore?.[c.id] || (isShared ? (players[0]?.id || 0) : (me?.id || 0));
        return `
          <div class="blitz-chore-card" style="${isDone ? 'opacity:0.6;' : ''}">
            <div class="blitz-chore-top">
              <div style="flex:1;min-width:0;">
                <div style="font-weight:800;font-size:0.92rem;${isDone ? 'text-decoration:line-through;' : ''}">
                  ${esc(c.room_icon)} ${esc(c.title)}
                </div>
                <div class="muted-xs">${esc(c.room_name)} • ${c.health.hp}% HP • +${gbp(c.reward_pence)}</div>
              </div>
              ${isDone ? `<span class="hp-pill healthy">${esc(doneLabel)}</span>` : ''}
            </div>

            ${!isDone ? (
              splitAllMode ? `
                <div class="blitz-chore-actions">
                  <button type="button" class="btn btn-gold btn-sm" style="width:100%;" onclick="completeBlitzChore(${c.id}, true)">
                    🤝 Complete &amp; Split (${esc(splitTargetLabel)})
                  </button>
                </div>
              ` : `
                <div class="blitz-chore-actions">
                  ${canPickActor && players.length > 1 ? `
                    <select class="blitz-who-select" onchange="setBlitzChoreActor(${c.id}, this.value)" aria-label="Who completed ${esc(c.title)}">
                      ${players.map(p => `<option value="${p.id}" ${Number(defaultActorId) === Number(p.id) ? 'selected' : ''}>Done by: ${esc(p.avatar)} ${esc(p.name)}${p.id === me?.id ? ' (You)' : ''}</option>`).join('')}
                    </select>
                  ` : ''}
                  <button type="button" class="btn btn-success btn-sm" onclick="completeBlitzChore(${c.id}, false)">✓ Done</button>
                  ${hasTeam ? `
                    <button type="button" class="btn btn-gold btn-sm" onclick="completeBlitzChore(${c.id}, true)" title="Split this task ${esc(splitTargetLabel)}">🤝 50/50</button>
                  ` : ''}
                </div>
              `
            ) : ''}
          </div>
        `;
      }).join('')}
    </div>
  `);
}

function toggleBlitzTimer() {
  const b = featuresState.blitz;
  if (b.running) {
    clearInterval(b.timerId);
    b.timerId = null;
    b.running = false;
  } else {
    b.running = true;
    b.timerId = setInterval(() => {
      if (b.secondsLeft > 0) {
        b.secondsLeft -= 1;
        const el = document.querySelector('.blitz-timer-display');
        if (el) {
          el.textContent = `${String(Math.floor(b.secondsLeft / 60)).padStart(2, '0')}:${String(b.secondsLeft % 60).padStart(2, '0')}`;
        }
      } else {
        clearInterval(b.timerId);
        b.timerId = null;
        b.running = false;
        toast('⏰ 15-Minute Speed Clean timer finished! Great job!', 'gold');
        renderSpeedCleanModal();
      }
    }, 1000);
  }
  renderSpeedCleanModal();
}

function resetBlitzTimer() {
  const b = featuresState.blitz;
  clearInterval(b.timerId);
  b.timerId = null;
  b.running = false;
  b.secondsLeft = 15 * 60;
  renderSpeedCleanModal();
}

function closeSpeedCleanModal() {
  const b = featuresState.blitz;
  clearInterval(b.timerId);
  b.timerId = null;
  b.running = false;
  b.open = false;
  closeModal();
}

async function completeBlitzChore(choreId, forceSplit = false) {
  const b = featuresState.blitz;
  const me = state.data?.active_user;
  const isShared = me?.role === 'household';
  const players = (state.data?.users || []).filter(u => u.role !== 'household');
  const payload = { note: '15-Min Speed Clean Blitz' };
  let doneBadge = '✓ Done!';

  if (forceSplit && players.length >= 2) {
    if (isShared || b.partnerId === 'all') {
      payload.split_household = true;
      doneBadge = `🤝 Split (${players.length})`;
    } else {
      const partnerId = Number(b.partnerId) || players.find(p => p.id !== me?.id)?.id;
      if (partnerId && partnerId !== me?.id) {
        payload.split_with_user_id = partnerId;
        payload.split_ratios = [50, 50];
        const pObj = players.find(p => p.id === partnerId);
        doneBadge = `🤝 50/50${pObj ? ` w/ ${pObj.avatar}` : ''}`;
      } else {
        payload.split_household = true;
        doneBadge = `🤝 Split (${players.length})`;
      }
    }
  } else {
    const chosenId = Number(b.actorByChore?.[choreId] || (isShared ? players[0]?.id : me?.id));
    if (chosenId && (isShared || (me?.role !== 'child' && chosenId !== me?.id))) {
      payload.completed_by_user_id = chosenId;
    }
    const chosenObj = players.find(p => p.id === chosenId);
    if (chosenObj) doneBadge = `✓ ${chosenObj.avatar} ${chosenObj.name}`;
  }

  try {
    const res = await api(`/api/chores/${choreId}/complete`, {
      method: 'POST',
      body: JSON.stringify(payload),
    });
    if (res.pending_approval) {
      toast(res.message, 'info');
      doneBadge = '🛡️ Pending';
    } else if (res.split && res.split_members) {
      toast(`🤝 Blitz split across ${res.split_members.length} members (+${gbp(res.coins_earned)} each)!`, 'gold');
    } else if (res.split && res.split_with) {
      toast(`🤝 Blitz 50/50 with ${res.split_with.name}! (+${gbp(res.coins_earned)} each)`, 'gold');
    } else {
      const who = res.completed_by && res.completed_by.id !== me?.id ? `${res.completed_by.avatar} ${res.completed_by.name}: ` : '';
      toast(`⚡ ${who}+${gbp(res.coins_earned)} & +${res.xp_earned} XP!`, 'gold');
    }
    if (!b.completedIds.includes(choreId)) b.completedIds.push(choreId);
    if (!b.completedLabels) b.completedLabels = {};
    b.completedLabels[choreId] = doneBadge;
    await refreshAll();
    renderSpeedCleanModal();
  } catch (err) {
    toast(err.message, 'error');
  }
}

// ============================================================================
// 6. OFFLINE PURE-JS QR CODE SVG GENERATOR + QR / NFC QUICK-COMPLETE MODAL
// Standard QR Code Model 2 (Byte Mode, Error Correction Level L, Versions 1-4)
// Zero external APIs or CDNs — works 100% offline on local LAN!
// ============================================================================
const HQ_QR = (() => {
  const GF_EXP = new Uint8Array(512);
  const GF_LOG = new Uint8Array(256);
  let x = 1;
  for (let i = 0; i < 255; i++) {
    GF_EXP[i] = x;
    GF_LOG[x] = i;
    x <<= 1;
    if (x & 0x100) x ^= 0x11d;
  }
  for (let i = 255; i < 512; i++) GF_EXP[i] = GF_EXP[i - 255];

  function gfMul(a, b) {
    return a === 0 || b === 0 ? 0 : GF_EXP[GF_LOG[a] + GF_LOG[b]];
  }
  function rsGenPoly(deg) {
    let poly = [1];
    for (let i = 0; i < deg; i++) {
      const next = new Array(poly.length + 1).fill(0);
      const factor = GF_EXP[i];
      for (let j = 0; j < poly.length; j++) {
        next[j] ^= poly[j];
        next[j + 1] ^= gfMul(poly[j], factor);
      }
      poly = next;
    }
    return poly;
  }
  function rsEncode(data, ecLen) {
    const gen = rsGenPoly(ecLen);
    const out = new Uint8Array(data.length + ecLen);
    out.set(data);
    for (let i = 0; i < data.length; i++) {
      const coef = out[i];
      if (coef !== 0) {
        for (let j = 0; j < gen.length; j++) {
          out[i + j] ^= gfMul(gen[j], coef);
        }
      }
    }
    return out.slice(data.length);
  }

  // Version configs for EC Level L (1 block each for v1-v5)
  const VERSIONS = [
    null,
    { size: 21, dataCw: 19, ecCw: 7, align: [] },
    { size: 25, dataCw: 34, ecCw: 10, align: [6, 18] },
    { size: 29, dataCw: 55, ecCw: 15, align: [6, 22] },
    { size: 33, dataCw: 80, ecCw: 20, align: [6, 26] },
    { size: 37, dataCw: 108, ecCw: 26, align: [6, 30] },
  ];

  function encodeMatrix(text) {
    const bytes = new TextEncoder().encode(text);
    let ver = 1;
    while (ver <= 5 && bytes.length + 3 > VERSIONS[ver].dataCw) ver++;
    if (ver > 5) ver = 5;
    const cfg = VERSIONS[ver];
    const maxBytes = cfg.dataCw - 2;
    const payload = bytes.slice(0, maxBytes);

    // Bit buffer: Mode 0100 (Byte), 8-bit length, payload, terminator, pad
    const bits = [];
    const pushBits = (val, len) => {
      for (let i = len - 1; i >= 0; i--) bits.push((val >> i) & 1);
    };
    pushBits(0b0100, 4);
    pushBits(payload.length, 8);
    for (const b of payload) pushBits(b, 8);
    pushBits(0, Math.min(4, cfg.dataCw * 8 - bits.length));
    while (bits.length % 8 !== 0) bits.push(0);
    const data = new Uint8Array(cfg.dataCw);
    for (let i = 0; i < bits.length; i += 8) {
      let v = 0;
      for (let b = 0; b < 8; b++) v = (v << 1) | bits[i + b];
      data[i / 8] = v;
    }
    let padToggle = true;
    for (let i = bits.length / 8; i < cfg.dataCw; i++) {
      data[i] = padToggle ? 0xec : 0x11;
      padToggle = !padToggle;
    }

    const ec = rsEncode(data, cfg.ecCw);
    const codewords = new Uint8Array(data.length + ec.length);
    codewords.set(data);
    codewords.set(ec, data.length);

    const n = cfg.size;
    const mat = Array.from({ length: n }, () => new Int8Array(n)); // 0 empty, 1 dark, -1 light
    const isFunc = Array.from({ length: n }, () => new Uint8Array(n));

    const setMod = (r, c, dark, fn = false) => {
      if (r < 0 || c < 0 || r >= n || c >= n) return;
      mat[r][c] = dark ? 1 : -1;
      if (fn) isFunc[r][c] = 1;
    };

    const drawFinder = (r0, c0) => {
      for (let r = -1; r <= 7; r++) {
        for (let c = -1; c <= 7; c++) {
          const inBox = r >= 0 && r <= 6 && c >= 0 && c <= 6;
          const dark = inBox && (r === 0 || r === 6 || c === 0 || c === 6 || (r >= 2 && r <= 4 && c >= 2 && c <= 4));
          setMod(r0 + r, c0 + c, dark, true);
        }
      }
    };
    drawFinder(0, 0);
    drawFinder(0, n - 7);
    drawFinder(n - 7, 0);

    for (let i = 8; i < n - 8; i++) {
      setMod(6, i, i % 2 === 0, true);
      setMod(i, 6, i % 2 === 0, true);
    }

    if (cfg.align.length) {
      const ar = cfg.align[1];
      for (let r = -2; r <= 2; r++) {
        for (let c = -2; c <= 2; c++) {
          const dark = Math.max(Math.abs(r), Math.abs(c)) !== 1;
          setMod(ar + r, ar + c, dark, true);
        }
      }
    }

    // Reserve format info & dark module
    for (let i = 0; i < 9; i++) {
      isFunc[8][i] = 1;
      isFunc[i][8] = 1;
    }
    for (let i = n - 8; i < n; i++) {
      isFunc[8][i] = 1;
      isFunc[i][8] = 1;
    }
    setMod(n - 8, 8, true, true);

    // Place data bits with mask 0 ((r + c) % 2 === 0)
    let bitIdx = 0;
    const totalBits = codewords.length * 8;
    let upward = true;
    for (let right = n - 1; right >= 1; right -= 2) {
      if (right === 6) right = 5;
      for (let vert = 0; vert < n; vert++) {
        const r = upward ? n - 1 - vert : vert;
        for (let lr = 0; lr < 2; lr++) {
          const c = right - lr;
          if (isFunc[r][c]) continue;
          let bit = 0;
          if (bitIdx < totalBits) {
            bit = (codewords[bitIdx >> 3] >> (7 - (bitIdx & 7))) & 1;
            bitIdx++;
          }
          if ((r + c) % 2 === 0) bit ^= 1;
          mat[r][c] = bit ? 1 : -1;
        }
      }
      upward = !upward;
    }

    // Format info for EC Level L (01) + Mask 0 (000) -> 15-bit BCH + mask 0x5412 = 0x77c4
    const fmt = 0x77c4;
    for (let i = 0; i <= 5; i++) setMod(8, i, ((fmt >> (14 - i)) & 1) === 1, true);
    setMod(8, 7, ((fmt >> 8) & 1) === 1, true);
    setMod(8, 8, ((fmt >> 7) & 1) === 1, true);
    setMod(7, 8, ((fmt >> 6) & 1) === 1, true);
    for (let i = 9; i < 15; i++) setMod(14 - i, 8, ((fmt >> (14 - i)) & 1) === 1, true);
    for (let i = 0; i < 8; i++) setMod(8, n - 1 - i, ((fmt >> i) & 1) === 1, true);
    for (let i = 8; i < 15; i++) setMod(n - 15 + i, 8, ((fmt >> i) & 1) === 1, true);

    return mat;
  }

  function toSvg(text, pixelSize = 210) {
    const mat = encodeMatrix(text);
    const n = mat.length;
    const quiet = 3;
    const total = n + quiet * 2;
    let paths = '';
    for (let r = 0; r < n; r++) {
      for (let c = 0; c < n; c++) {
        if (mat[r][c] === 1) {
          paths += `<rect x="${c + quiet}" y="${r + quiet}" width="1" height="1" />`;
        }
      }
    }
    return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${total} ${total}" width="${pixelSize}" height="${pixelSize}" shape-rendering="crispEdges" style="background:#ffffff;border-radius:12px;display:block;margin:0 auto;"><g fill="#0f172a">${paths}</g></svg>`;
  }

  return { toSvg };
})();

function openChoreQrModal(choreId) {
  let found = null;
  let room = null;
  for (const r of state.data?.rooms || []) {
    const c = (r.chores || []).find(ch => ch.id === choreId);
    if (c) { found = c; room = r; break; }
  }
  if (!found) return;
  const nfcUrl = `${window.location.origin}/?complete_chore=${found.id}`;
  const qrSvg = HQ_QR.toSvg(nfcUrl, 220);

  openModal(`
    <div class="modal-head">
      <h2>🏷️ QR Code &amp; NFC Quick-Complete</h2>
      <button class="modal-close" onclick="closeModal()">✕</button>
    </div>
    <div id="hq-qr-printable" style="text-align:center;padding:8px 0;">
      <div style="font-size:1.15rem;font-weight:800;margin-bottom:2px;">${esc(room?.icon || '🏠')} ${esc(found.title)}</div>
      <div class="muted-xs" style="margin-bottom:12px;">${esc(room?.name || '')} • Scan QR or write URL to an NFC sticker</div>
      <div style="padding:10px;background:#ffffff;border-radius:16px;display:inline-block;box-shadow:0 12px 28px rgba(0,0,0,0.35);">
        ${qrSvg}
      </div>
      <div style="margin-top:12px;">
        <input id="hq-nfc-url-input" readonly value="${esc(nfcUrl)}" style="text-align:center;font-family:monospace;font-size:0.78rem;" onclick="this.select()" />
      </div>
      <div style="display:flex;justify-content:center;gap:8px;flex-wrap:wrap;margin-top:12px;">
        <button class="btn btn-primary btn-sm" onclick="copyChoreNfcUrl()">📋 Copy NFC Link</button>
        <button class="btn btn-gold btn-sm" onclick="printChoreQrLabel('${esc(room?.icon || '🏠')}', '${esc(found.title).replace(/'/g, "\\'")}', '${esc(room?.name || '').replace(/'/g, "\\'")}', '${esc(nfcUrl)}')">🖨️ Print Sticker</button>
      </div>
    </div>
  `);
}

function copyChoreNfcUrl() {
  const inp = document.getElementById('hq-nfc-url-input');
  if (!inp) return;
  navigator.clipboard?.writeText(inp.value).then(() => toast('📋 NFC / QR link copied!', 'gold')).catch(() => {
    inp.select();
    document.execCommand('copy');
    toast('📋 NFC / QR link copied!', 'gold');
  });
}

function printChoreQrLabel(icon, title, roomName, url) {
  const svg = HQ_QR.toSvg(url, 240);
  const w = window.open('', '_blank', 'width=420,height=520');
  if (!w) return toast('Allow popups to print QR stickers!', 'error');
  w.document.write(`
    <!doctype html><html><head><title>HouseQuest QR — ${title}</title>
    <style>body{font-family:system-ui,sans-serif;display:grid;place-items:center;min-height:100vh;margin:0;}
    .sticker{border:3px dashed #0f172a;border-radius:18px;padding:20px 26px;text-align:center;}
    h1{font-size:20px;margin:0 0 4px;}p{margin:0 0 12px;color:#475569;font-size:13px;}
    .foot{margin-top:10px;font-size:11px;color:#64748b;}</style></head>
    <body><div class="sticker"><h1>${icon} ${title}</h1><p>${roomName} • HouseQuest</p>${svg}<div class="foot">Scan to mark chore complete</div></div>
    <script>window.onload=()=>{window.print();};</script></body></html>
  `);
  w.document.close();
}

function checkQrDeepLinkOnBoot() {
  if (featuresState.qrDeepLinkHandled) return;
  const params = new URLSearchParams(window.location.search);
  const cid = Number(params.get('complete_chore') || 0);
  if (!cid || !state.data?.rooms) return;
  featuresState.qrDeepLinkHandled = true;
  // Clean URL bar without reloading
  try {
    const cleanUrl = window.location.pathname + window.location.hash;
    window.history.replaceState({}, '', cleanUrl);
  } catch {}
  state.tab = 'quests';
  renderCurrentTab();
  setTimeout(() => {
    if (typeof completeChore === 'function') completeChore(cid);
  }, 150);
}

// ============================================================================
// 7. NATIVE PWA WEB PUSH SUBSCRIPTION HELPERS
// ============================================================================
function urlBase64ToUint8Array(base64String) {
  const padding = '='.repeat((4 - (base64String.length % 4)) % 4);
  const base64 = (base64String + padding).replace(/-/g, '+').replace(/_/g, '/');
  const raw = atob(base64);
  const out = new Uint8Array(raw.length);
  for (let i = 0; i < raw.length; i++) out[i] = raw.charCodeAt(i);
  return out;
}

function openNotificationsModal() {
  const u = activeUser();
  if (!u || isHouseholdAccount()) {
    return toast('Sign into your personal account to manage push notifications!', 'info');
  }
  const d = state.data || {};
  const cnt = Number(d.push_devices_count || 0);
  const prefs = d.push_prefs || {
    task_due_soon: true,
    task_completed: true,
    pact_risk: true,
    trade_offer: true,
    reward_redeem: true,
    big_pull: true,
  };
  const packsOn = typeof isPackArenaEnabled === 'function' ? isPackArenaEnabled() : true;
  const casinoOn = typeof isCasinoEnabled === 'function' ? isCasinoEnabled() : true;
  const isHttpsOrLocal = window.location.protocol === 'https:' || window.location.hostname === 'localhost' || window.location.hostname === '127.0.0.1';
  const pushSupported = ('serviceWorker' in navigator) && ('PushManager' in window);
  const permState = typeof Notification !== 'undefined' ? Notification.permission : 'default';

  const bigLabel = packsOn && casinoOn
    ? '✨ Big Pack Pulls &amp; Casino Wins'
    : packsOn
    ? '✨ Big Pack Pulls'
    : casinoOn
    ? '✨ Big Casino Wins'
    : '';

  openModal(`
    <div class="modal-head">
      <h2>🔔 Phone &amp; Browser Push Alerts</h2>
      <button class="modal-close" onclick="closeModal()">✕</button>
    </div>

    <div style="padding:14px;border-radius:13px;background:var(--surface-inset);border:1px solid ${cnt > 0 ? 'rgba(34,197,94,0.45)' : 'var(--border-strong)'};margin-bottom:14px;">
      <div style="display:flex;justify-content:space-between;align-items:center;gap:10px;flex-wrap:wrap;margin-bottom:8px;">
        <div>
          <div style="font-weight:800;font-size:0.95rem;">📱 Native Phone / Browser Push (No App Needed)</div>
          <div class="muted-xs" style="margin-top:2px;">
            ${cnt > 0
              ? `✅ Active on <strong>${cnt}</strong> device${cnt === 1 ? '' : 's'} for <strong>${esc(u.name)}</strong>.`
              : 'Not enabled on your account yet — turn it on below to get instant chore &amp; household alerts!'}
          </div>
        </div>
      </div>

      ${!isHttpsOrLocal ? `
        <div style="padding:8px 10px;border-radius:9px;background:rgba(245,158,11,0.14);border:1px solid rgba(245,158,11,0.4);font-size:0.8rem;margin-bottom:10px;">
          ⚠️ Browser push notifications require <strong>HTTPS</strong>. Open HouseQuest via your HTTPS address to enable push on this device.
        </div>
      ` : !pushSupported ? `
        <div style="padding:8px 10px;border-radius:9px;background:rgba(56,189,248,0.12);border:1px solid rgba(56,189,248,0.35);font-size:0.8rem;margin-bottom:10px;">
          ℹ️ <strong>On iPhone / iPad:</strong> Tap the Safari <strong>Share</strong> button → <strong>Add to Home Screen</strong>, then open the installed HouseQuest icon to enable push alerts!
        </div>
      ` : permState === 'denied' ? `
        <div style="padding:8px 10px;border-radius:9px;background:rgba(239,68,68,0.14);border:1px solid rgba(239,68,68,0.4);font-size:0.8rem;margin-bottom:10px;">
          🚫 Notifications are currently blocked for this site in your browser settings — allow notifications and tap Enable again.
        </div>
      ` : ''}

      <div style="display:flex;gap:8px;flex-wrap:wrap;margin-top:6px;">
        <button type="button" class="btn btn-primary btn-sm" onclick="enableNativeWebPush(true)">🔔 ${cnt > 0 ? 'Enable on This Device' : 'Enable Push Notifications'}</button>
        ${cnt > 0 ? `<button type="button" class="btn btn-gold btn-sm" onclick="sendTestNativePush()">📨 Send Test Push</button>` : ''}
        ${cnt > 0 ? `<button type="button" class="btn btn-danger btn-sm" onclick="disableNativeWebPush(true)">🔕 Disable</button>` : ''}
      </div>
      <div class="muted-xs" style="margin-top:8px;line-height:1.45;">
        Works natively on Chrome, Edge, Firefox, Android phones, and iPhone/iPad (Add to Home Screen).
      </div>
    </div>

    <form onsubmit="saveMyPushPrefs(event)">
      <div style="font-weight:800;font-size:0.9rem;margin-bottom:8px;">🎛️ Choose Which Push Alerts You Receive</div>
      <div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(210px,1fr));gap:8px;margin-bottom:14px;">
        <label style="display:flex;align-items:center;gap:8px;font-size:0.84rem;padding:8px 10px;border-radius:10px;background:var(--surface-inset);cursor:pointer;">
          <input type="checkbox" name="task_due_soon" value="1" ${prefs.task_due_soon !== false ? 'checked' : ''} style="width:auto;" />
          <span>⏰ Tasks Due Soon / Critical</span>
        </label>
        <label style="display:flex;align-items:center;gap:8px;font-size:0.84rem;padding:8px 10px;border-radius:10px;background:var(--surface-inset);cursor:pointer;">
          <input type="checkbox" name="task_completed" value="1" ${prefs.task_completed !== false ? 'checked' : ''} style="width:auto;" />
          <span>✅ Chores &amp; Quests Completed</span>
        </label>
        <label style="display:flex;align-items:center;gap:8px;font-size:0.84rem;padding:8px 10px;border-radius:10px;background:var(--surface-inset);cursor:pointer;">
          <input type="checkbox" name="pact_risk" value="1" ${prefs.pact_risk !== false ? 'checked' : ''} style="width:auto;" />
          <span>🚨 Monthly Co-Op Pact Risk</span>
        </label>
        <label style="display:flex;align-items:center;gap:8px;font-size:0.84rem;padding:8px 10px;border-radius:10px;background:var(--surface-inset);cursor:pointer;">
          <input type="checkbox" name="reward_redeem" value="1" ${prefs.reward_redeem !== false ? 'checked' : ''} style="width:auto;" />
          <span>🎁 Rewards &amp; Approvals</span>
        </label>
        ${packsOn ? `
        <label style="display:flex;align-items:center;gap:8px;font-size:0.84rem;padding:8px 10px;border-radius:10px;background:var(--surface-inset);cursor:pointer;">
          <input type="checkbox" name="trade_offer" value="1" ${prefs.trade_offer !== false ? 'checked' : ''} style="width:auto;" />
          <span>🔄 Card Trade &amp; Gift Offers</span>
        </label>
        ` : ''}
        ${bigLabel ? `
        <label style="display:flex;align-items:center;gap:8px;font-size:0.84rem;padding:8px 10px;border-radius:10px;background:var(--surface-inset);cursor:pointer;">
          <input type="checkbox" name="big_pull" value="1" ${prefs.big_pull !== false ? 'checked' : ''} style="width:auto;" />
          <span>${bigLabel}</span>
        </label>
        ` : ''}
      </div>

      <div style="display:flex;justify-content:space-between;align-items:center;gap:8px;flex-wrap:wrap;padding-top:10px;border-top:1px solid var(--border);">
        ${isAdmin() ? `
          <button type="button" class="btn btn-xs" onclick="closeModal(); state.adminSubTab='alerts'; switchTab('admin');">⚙️ Household Webhooks &amp; Telegram</button>
        ` : `<span class="muted-xs">Saved to your personal account.</span>`}
        <button type="submit" class="btn btn-gold btn-sm">💾 Save Preferences</button>
      </div>
    </form>
  `);
}

async function saveMyPushPrefs(e) {
  e.preventDefault();
  const fd = new FormData(e.target);
  try {
    const res = await api('/api/push/prefs', {
      method: 'PATCH',
      body: JSON.stringify({
        task_due_soon: fd.get('task_due_soon') === '1',
        task_completed: fd.get('task_completed') === '1',
        pact_risk: fd.get('pact_risk') === '1',
        reward_redeem: fd.get('reward_redeem') === '1',
        trade_offer: fd.get('trade_offer') === '1',
        big_pull: fd.get('big_pull') === '1',
      }),
    });
    if (state.data) state.data.push_prefs = res.push_prefs;
    toast('🔔 Notification preferences saved!', 'gold');
    closeModal();
  } catch (err) {
    toast(err.message, 'error');
  }
}

async function enableNativeWebPush(reopenNotifModal = false) {
  if (!('serviceWorker' in navigator) || !('PushManager' in window)) {
    return toast('Native Web Push requires HTTPS (or localhost) and a modern browser / installed PWA.', 'error');
  }
  try {
    const perm = await Notification.requestPermission();
    if (perm !== 'granted') {
      return toast('Notification permission was blocked — allow notifications in your browser settings.', 'error');
    }
    await navigator.serviceWorker.register('/sw.js').catch(() => {});
    const reg = await navigator.serviceWorker.ready;
    const { public_key } = await api('/api/push/vapid-public-key');
    let sub = await reg.pushManager.getSubscription();
    if (!sub) {
      sub = await reg.pushManager.subscribe({
        userVisibleOnly: true,
        applicationServerKey: urlBase64ToUint8Array(public_key),
      });
    }
    await api('/api/push/subscribe', {
      method: 'POST',
      body: JSON.stringify({ subscription: sub.toJSON() }),
    });
    toast('📱 Phone / Browser Push Notifications enabled for this device!', 'gold');
    await refreshAll();
    if (reopenNotifModal) openNotificationsModal();
  } catch (err) {
    toast(`Push setup failed: ${err.message}`, 'error');
  }
}

async function disableNativeWebPush(reopenNotifModal = false) {
  try {
    let endpoint = '';
    if ('serviceWorker' in navigator) {
      const reg = await navigator.serviceWorker.ready;
      const sub = await reg.pushManager.getSubscription();
      if (sub) {
        endpoint = sub.endpoint;
        await sub.unsubscribe();
      }
    }
    await api('/api/push/subscribe', {
      method: 'DELETE',
      body: JSON.stringify({ endpoint }),
    });
    toast('Native push notifications disabled for this device.', 'info');
    await refreshAll();
    if (reopenNotifModal) openNotificationsModal();
  } catch (err) {
    toast(err.message, 'error');
  }
}

async function sendTestNativePush() {
  try {
    await api('/api/push/test', { method: 'POST', body: '{}' });
    toast('📱 Test push notification sent to your device!', 'gold');
  } catch (err) {
    toast(err.message, 'error');
  }
}

// ============================================================================
// 8. MULTI-HOUSEHOLD PICKER & SERVER ADMIN HOUSEHOLD MANAGEMENT
// ============================================================================
async function selectLoginHousehold(slug) {
  try {
    await api('/api/households/select', {
      method: 'POST',
      body: JSON.stringify({ slug }),
    });
    state.selectedLoginUsername = '';
    state.authMode = 'login';
    await showAuthScreen();
  } catch (err) {
    toast(err.message, 'error');
  }
}

function renderAdminHouseholdsTab() {
  if (!state.data?.is_server_admin) {
    return `<div class="card" style="padding:28px;text-align:center;">Server Admin only (available from the primary household).</div>`;
  }
  const households = state.data?.households || [];
  const origin = window.location.origin;

  return `
    <div class="two-col">
      <div class="card">
        <h2 style="font-size:1.15rem;font-weight:800;margin-bottom:6px;">➕ Create New Household</h2>
        <p class="muted-xs" style="line-height:1.5;margin-bottom:14px;">
          Spin up a completely isolated household on this same server — separate SQLite database, separate logins, rooms, chores, vaults, Pulldex, Mascot, Quest Trail, webhooks &amp; Home Assistant key. Automatically inherits your synced Pokémon card catalog!
        </p>
        <form onsubmit="submitCreateHousehold(event)">
          <div class="form-row">
            <div class="form-group">
              <label>Household Name *</label>
              <input name="name" required maxlength="48" placeholder="e.g. Smith Family HQ" oninput="autoFillHouseholdSlug(this.value)" />
            </div>
            <div class="form-group">
              <label>Emoji Icon</label>
              ${renderEmojiPickerField('icon', '🏡', 'rooms')}
            </div>
          </div>
          <div class="form-group">
            <label>URL Slug * <span class="muted-xs">(lowercase letters, numbers &amp; hyphens)</span></label>
            <input id="new-hh-slug" name="slug" required maxlength="32" pattern="[a-z0-9][a-z0-9\\-]*" placeholder="e.g. smith-family" />
          </div>
          <div style="border-top:1px solid var(--border);margin:12px 0 10px;padding-top:10px;font-weight:800;font-size:0.86rem;">
            👑 Starter Household Admin Account
          </div>
          <div class="form-row">
            <div class="form-group">
              <label>Admin Username</label>
              <input name="admin_username" value="admin" maxlength="28" required />
            </div>
            <div class="form-group">
              <label>Admin Display Name</label>
              <input name="admin_name" value="Admin" maxlength="32" required />
            </div>
          </div>
          <div class="form-group">
            <label>Starter Password (min 4 chars)</label>
            <input name="admin_password" type="text" value="housequest" minlength="4" required />
            <div class="muted-xs" style="margin-top:3px;">If left as <code>housequest</code>, the new household admin will be prompted to change it on first login.</div>
          </div>
          <label style="display:flex;align-items:center;gap:8px;font-size:0.84rem;font-weight:700;margin:8px 0 8px;cursor:pointer;">
            <input type="checkbox" name="pack_arena_enabled" value="1" checked style="width:auto;" />
            🎴 Enable Pack Arena &amp; Pokémon Card Vault
          </label>
          <label style="display:flex;align-items:center;gap:8px;font-size:0.84rem;font-weight:700;margin:0 0 14px;cursor:pointer;">
            <input type="checkbox" name="casino_enabled" value="1" checked style="width:auto;" />
            🎰 Enable Casino (7 Games)
          </label>
          <button type="submit" class="btn btn-primary">🏘️ Create Household</button>
        </form>
      </div>

      <div class="card">
        <h2 style="font-size:1.15rem;font-weight:800;margin-bottom:6px;">🏘️ Households on This Server (${households.length})</h2>
        <p class="muted-xs" style="line-height:1.5;margin-bottom:14px;">
          Family members can pick their household on the login screen or bookmark their direct link below.
        </p>

        <div style="display:flex;flex-direction:column;gap:10px;">
          ${households.map(h => {
            const directUrl = h.is_default ? `${origin}/?h=default` : `${origin}/?h=${encodeURIComponent(h.slug)}`;
            return `
              <div style="padding:12px 14px;border-radius:13px;background:var(--surface-inset);border:1px solid ${h.is_default ? 'rgba(245,158,11,0.45)' : 'var(--border-strong)'};">
                <div style="display:flex;justify-content:space-between;align-items:flex-start;gap:10px;flex-wrap:wrap;">
                  <div>
                    <div style="font-weight:800;font-size:1rem;display:flex;align-items:center;gap:6px;flex-wrap:wrap;">
                      <span>${esc(h.icon || '🏠')}</span>
                      <span>${esc(h.name)}</span>
                      ${h.is_default ? `<span class="badge-pill" style="background:var(--chip-gold-bg);color:var(--text-gold);">PRIMARY</span>` : `<span class="zone-tag mono">${esc(h.slug)}</span>`}
                    </div>
                    <div class="muted-xs" style="margin-top:3px;">
                      👥 ${h.member_count ?? 0} members • 🏠 ${h.room_count ?? 0} rooms • 🧹 ${h.chore_count ?? 0} chores
                    </div>
                    <div class="muted-xs mono" style="margin-top:4px;word-break:break-all;opacity:0.85;">${esc(directUrl)}</div>
                  </div>
                  <div style="display:flex;gap:6px;flex-wrap:wrap;">
                    <button type="button" class="btn btn-gold btn-xs" onclick="copyHouseholdDirectLink('${esc(directUrl)}')">📋 Copy Link</button>
                    <button type="button" class="btn btn-xs" onclick="openEditServerHouseholdModal('${esc(h.slug)}')">✏️ Edit</button>
                    ${!h.is_default ? `<button type="button" class="btn btn-xs" onclick="switchToHouseholdLogin('${esc(h.slug)}')" title="Sign out and switch to this household's login screen">🔀 Switch</button>` : ''}
                    ${!h.is_default ? `<button type="button" class="btn btn-danger btn-xs" onclick="deleteServerHousehold('${esc(h.slug)}', '${esc(h.name).replace(/'/g, "\\'")}')">🗑️</button>` : ''}
                  </div>
                </div>
              </div>
            `;
          }).join('')}
        </div>
      </div>
    </div>
  `;
}

function autoFillHouseholdSlug(nameVal) {
  const slugEl = document.getElementById('new-hh-slug');
  if (!slugEl || slugEl.dataset.touched === '1') return;
  slugEl.value = String(nameVal || '')
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 32);
}

async function submitCreateHousehold(e) {
  e.preventDefault();
  const fd = new FormData(e.target);
  try {
    const res = await api('/api/server-admin/households', {
      method: 'POST',
      body: JSON.stringify({
        name: fd.get('name'),
        slug: fd.get('slug'),
        icon: fd.get('icon'),
        admin_username: fd.get('admin_username'),
        admin_name: fd.get('admin_name'),
        admin_password: fd.get('admin_password'),
        pack_arena_enabled: fd.get('pack_arena_enabled') === '1',
        casino_enabled: fd.get('casino_enabled') === '1',
      }),
    });
    const hh = res.household;
    const cardNote = hh.copied_cards ? ` (${hh.copied_cards.toLocaleString()} Pokémon cards pre-loaded!)` : '';
    toast(`🏘️ Created "${hh.name}"!${cardNote}`, 'gold');
    await refreshAll();
  } catch (err) {
    toast(err.message, 'error');
  }
}

function copyHouseholdDirectLink(url) {
  navigator.clipboard?.writeText(url)
    .then(() => toast('📋 Direct household link copied!', 'gold'))
    .catch(() => toast(url, 'info'));
}

function openEditServerHouseholdModal(slug) {
  const hh = (state.data?.households || []).find(h => h.slug === slug);
  if (!hh) return;
  openModal(`
    <div class="modal-head">
      <h2>✏️ Edit Household</h2>
      <button class="modal-close" onclick="closeModal()">✕</button>
    </div>
    <form onsubmit="submitEditServerHousehold(event, '${esc(hh.slug)}')">
      <div class="form-row">
        <div class="form-group">
          <label>Household Name</label>
          <input name="name" value="${esc(hh.name)}" maxlength="48" required />
        </div>
        <div class="form-group">
          <label>Emoji Icon</label>
          ${renderEmojiPickerField('icon', hh.icon || '🏡', 'rooms')}
        </div>
      </div>
      <div style="display:flex;justify-content:flex-end;gap:8px;margin-top:14px;">
        <button type="button" class="btn" onclick="closeModal()">Cancel</button>
        <button type="submit" class="btn btn-primary">Save Changes</button>
      </div>
    </form>
  `);
}

async function submitEditServerHousehold(e, slug) {
  e.preventDefault();
  const fd = new FormData(e.target);
  try {
    await api(`/api/server-admin/households/${encodeURIComponent(slug)}`, {
      method: 'PATCH',
      body: JSON.stringify({ name: fd.get('name'), icon: fd.get('icon') }),
    });
    closeModal();
    toast('Household updated!', 'gold');
    await refreshAll();
  } catch (err) {
    toast(err.message, 'error');
  }
}

async function switchToHouseholdLogin(slug) {
  try {
    await api('/api/households/select', {
      method: 'POST',
      body: JSON.stringify({ slug }),
    });
    state.selectedLoginUsername = '';
    state.authMode = 'login';
    await showAuthScreen();
  } catch (err) {
    toast(err.message, 'error');
  }
}

async function deleteServerHousehold(slug, name) {
  const typed = prompt(`Permanently delete household "${name}" and ALL of its accounts, chores, vaults & history?\n\nType the slug "${slug}" to confirm:`);
  if (typed !== slug) return;
  try {
    await api(`/api/server-admin/households/${encodeURIComponent(slug)}`, { method: 'DELETE' });
    toast(`Deleted household "${name}".`, 'info');
    await refreshAll();
  } catch (err) {
    toast(err.message, 'error');
  }
}

// ============================================================================
// 9. APP VERSIONING, GITHUB UPDATE CHECKER & IN-APP CHANGELOG MODAL
// ============================================================================
let _versionAutoChecked = false;

function renderAdminVersionPill() {
  const info = state.data?.app_version;
  const ver = info?.version || '1.11.2';
  const upd = info?.update_check;
  const lastSeen = localStorage.getItem('hq_last_seen_version') || '';
  const hasUpdate = upd && upd.status === 'update_available';
  const isNewLocal = Boolean(lastSeen && info?.version && lastSeen !== info.version);

  let badgeText = 'What’s New';
  let badgeCls = 'nav-version-badge is-subtle';
  if (hasUpdate) {
    badgeText = '⬆️ Update Available';
    badgeCls = 'nav-version-badge is-update';
  } else if (isNewLocal) {
    badgeText = 'NEW';
    badgeCls = 'nav-version-badge is-new';
  } else if (upd && upd.status === 'up_to_date') {
    badgeText = '✓ Latest';
    badgeCls = 'nav-version-badge is-new';
  }

  return `
    <button type="button" id="admin-version-pill" class="admin-version-pill ${hasUpdate ? 'has-update' : ''}"
            onclick="openVersionChangelogModal()" title="View installed version, update status &amp; full changelog">
      <span class="mono" style="font-weight:800;">⚡ v${esc(ver)}</span>
      <span class="${badgeCls}">${badgeText}</span>
    </button>
  `;
}

function updateNavVersionPill(explicitInfo = null) {
  const info = explicitInfo || state.data?.app_version;
  if (!info || !isAdmin()) return;

  const existingPill = document.getElementById('admin-version-pill');
  if (existingPill) {
    existingPill.outerHTML = renderAdminVersionPill();
  }

  // Warm the GitHub update check once per page load for Admins
  const upd = info.update_check;
  if (!upd && !_versionAutoChecked) {
    _versionAutoChecked = true;
    api('/api/version')
      .then(v => {
        if (state.data) state.data.app_version = v;
        updateNavVersionPill(v);
      })
      .catch(() => {});
  }
}

function formatChangelogItemHtml(raw) {
  // Bold **...** and inline `...` safely after HTML escaping
  return esc(raw)
    .replace(/\*\*([^*]+)\*\*/g, '<strong>$1</strong>')
    .replace(/`([^`]+)`/g, '<code>$1</code>');
}

async function openVersionChangelogModal(forceCheck = false) {
  openModal(`
    <div class="modal-head">
      <h2>⚡ HouseQuest Version &amp; Changelog</h2>
      <button class="modal-close" onclick="closeModal()">✕</button>
    </div>
    <div style="text-align:center;padding:24px;">Checking version &amp; loading changelog…</div>
  `);

  try {
    const info = await api(`/api/version${forceCheck ? '?force=1' : ''}`);
    if (state.data) state.data.app_version = info;
    try { localStorage.setItem('hq_last_seen_version', info.version); } catch {}
    updateNavVersionPill(info);

    const upd = info.update_check || { status: 'offline' };
    let statusBanner = '';
    if (upd.status === 'update_available') {
      statusBanner = `
        <div class="version-status-card is-update">
          <div style="display:flex;justify-content:space-between;align-items:flex-start;gap:10px;flex-wrap:wrap;">
            <div>
              <div style="font-weight:800;font-size:0.98rem;color:var(--text-gold);">⬆️ Update Available!</div>
              <div class="muted-xs" style="margin-top:3px;">
                Latest on GitHub: <strong class="mono">v${esc(upd.latest_version)}</strong>${upd.latest_sha ? ` (<span class="mono">${esc(upd.latest_sha)}</span>)` : ''}
                ${upd.latest_commit_msg ? `<div style="margin-top:3px;">Latest change: "${esc(upd.latest_commit_msg)}"</div>` : ''}
              </div>
            </div>
            <button type="button" class="btn btn-xs" onclick="openVersionChangelogModal(true)">🔄 Re-check</button>
          </div>
          <div style="margin-top:10px;padding:8px 10px;border-radius:8px;background:var(--bg-card);border:1px solid var(--border);display:flex;justify-content:space-between;align-items:center;gap:8px;flex-wrap:wrap;">
            <code style="font-size:0.78rem;">docker compose pull &amp;&amp; docker compose up -d</code>
            <button type="button" class="btn btn-gold btn-xs" onclick="navigator.clipboard?.writeText('docker compose pull && docker compose up -d').then(()=>toast('📋 Docker update command copied!','gold'))">📋 Copy</button>
          </div>
        </div>
      `;
    } else if (upd.status === 'up_to_date') {
      statusBanner = `
        <div class="version-status-card is-ok">
          <div>
            <div style="font-weight:800;font-size:0.95rem;color:var(--text-green);">✅ You’re running the latest version!</div>
            <div class="muted-xs" style="margin-top:2px;">
              Checked GitHub main${upd.latest_sha ? ` (<span class="mono">${esc(upd.latest_sha)}</span>)` : ''}
            </div>
          </div>
          <button type="button" class="btn btn-xs" onclick="openVersionChangelogModal(true)">🔄 Check Again</button>
        </div>
      `;
    } else {
      statusBanner = `
        <div class="version-status-card">
          <div>
            <div style="font-weight:800;font-size:0.92rem;">📡 Couldn’t reach GitHub right now</div>
            <div class="muted-xs">Running offline or GitHub rate-limited.</div>
          </div>
          <button type="button" class="btn btn-xs" onclick="openVersionChangelogModal(true)">🔄 Retry</button>
        </div>
      `;
    }

    const releasesHtml = (info.changelog || []).map((rel, idx) => `
      <div class="changelog-release ${idx === 0 ? 'is-latest' : ''}">
        <div style="display:flex;justify-content:space-between;align-items:baseline;gap:8px;flex-wrap:wrap;margin-bottom:8px;">
          <div style="display:flex;align-items:center;gap:8px;flex-wrap:wrap;">
            <span class="level-pill mono">v${esc(rel.version)}</span>
            <strong style="font-size:0.96rem;">${esc(rel.title || 'Release')}</strong>
          </div>
          ${rel.date ? `<span class="muted-xs mono">${esc(rel.date)}</span>` : ''}
        </div>
        ${rel.added?.length ? `
          <div class="changelog-group">
            <span class="changelog-tag tag-added">✨ Added</span>
            <ul>${rel.added.map(it => `<li>${formatChangelogItemHtml(it)}</li>`).join('')}</ul>
          </div>
        ` : ''}
        ${rel.changed?.length ? `
          <div class="changelog-group">
            <span class="changelog-tag tag-changed">🔧 Changed</span>
            <ul>${rel.changed.map(it => `<li>${formatChangelogItemHtml(it)}</li>`).join('')}</ul>
          </div>
        ` : ''}
        ${rel.fixed?.length ? `
          <div class="changelog-group">
            <span class="changelog-tag tag-fixed">🐛 Fixed</span>
            <ul>${rel.fixed.map(it => `<li>${formatChangelogItemHtml(it)}</li>`).join('')}</ul>
          </div>
        ` : ''}
      </div>
    `).join('');

    openModal(`
      <div class="modal-head">
        <h2>⚡ HouseQuest Version &amp; Changelog</h2>
        <button class="modal-close" onclick="closeModal()">✕</button>
      </div>

      <div style="display:flex;justify-content:space-between;align-items:center;gap:10px;flex-wrap:wrap;margin-bottom:12px;padding:10px 12px;border-radius:12px;background:var(--surface-inset);border:1px solid var(--border-strong);">
        <div>
          <div class="muted-xs">Installed Version</div>
          <div style="font-size:1.15rem;font-weight:900;" class="mono">
            v${esc(info.version)} ${info.commit_sha ? `<span class="muted-xs" style="font-weight:700;">(${esc(info.commit_sha)})</span>` : ''}
          </div>
          ${info.build_date ? `<div class="muted-xs">Built: ${esc(new Date(info.build_date).toLocaleString())}</div>` : ''}
        </div>
        <a href="${esc(info.repo_url)}" target="_blank" rel="noopener" class="btn btn-sm" style="text-decoration:none;">🔗 View on GitHub</a>
      </div>

      ${statusBanner}

      <div style="margin-top:14px;">
        <h3 style="font-size:0.96rem;font-weight:800;margin-bottom:10px;">📜 What’s New &amp; Release History</h3>
        <div class="changelog-scroll">
          ${releasesHtml || '<div class="muted-xs">No changelog entries found.</div>'}
        </div>
      </div>
    `);
  } catch (err) {
    toast(err.message, 'error');
    closeModal();
  }
}


// ============================================================================
// 9. SEASONAL THEME OVERLAYS (LAYERS ON TOP OF ANY LIGHT/DARK OR POKÉMON THEME)
// ============================================================================
const SEASONAL_THEMES = [
  { id: 'none',      icon: '🚫', name: 'Off',               desc: 'No seasonal overlay' },
  { id: 'auto',      icon: '📅', name: 'Auto (By Season)',  desc: 'Automatically matches the time of year' },
  { id: 'christmas', icon: '❄️', name: 'Christmas Snow',    desc: 'Falling snowflakes & twinkling fairy lights' },
  { id: 'halloween', icon: '🎃', name: 'Halloween',         desc: 'Drifting bats, pumpkin embers & eerie glow' },
  { id: 'spring',    icon: '🌸', name: 'Spring Blossoms',   desc: 'Floating pink sakura petals' },
  { id: 'summer',    icon: '☀️', name: 'Summer Breeze',     desc: 'Warm golden sun motes & fireflies' },
  { id: 'autumn',    icon: '🍂', name: 'Autumn Leaves',     desc: 'Fluttering amber & crimson leaves' },
  { id: 'newyear',   icon: '🎆', name: 'New Year Sparkles', desc: 'Celebratory golden stars & confetti' },
];

const seasonalRuntime = {
  activeEffect: 'none',
  rafId: null,
  particles: [],
  resizeBound: false,
  visBound: false,
};

function getAutoSeasonalId() {
  const now = new Date();
  const m = now.getMonth() + 1; // 1..12
  const d = now.getDate();
  if (m === 12) return 'christmas';
  if (m === 1 && d <= 7) return 'newyear';
  if (m === 1 || m === 2) return 'christmas';
  if (m >= 3 && m <= 5) return 'spring';
  if (m >= 6 && m <= 8) return 'summer';
  if (m === 10) return 'halloween';
  return 'autumn';
}

function getUserSeasonalChoice() {
  const u = typeof activeUser === 'function' ? activeUser() : null;
  if (u && typeof u.seasonal_effect === 'string' && u.seasonal_effect) {
    return u.seasonal_effect;
  }
  try {
    return localStorage.getItem('hq_seasonal') || 'inherit';
  } catch {
    return 'inherit';
  }
}

function resolveEffectiveSeasonal(overrideChoice = null) {
  const hhDefault = state.data?.household_seasonal_effect || state.authInfo?.household_seasonal_effect || 'none';
  const raw = overrideChoice !== null ? overrideChoice : getUserSeasonalChoice();
  const chosen = raw === 'inherit' ? hhDefault : raw;
  if (chosen === 'auto') return getAutoSeasonalId();
  return ['christmas', 'halloween', 'spring', 'summer', 'autumn', 'newyear'].includes(chosen) ? chosen : 'none';
}

function renderSeasonalGarland(effectId) {
  const el = document.getElementById('hq-seasonal-garland');
  if (!el) return;
  if (effectId === 'christmas') {
    const bulbCount = window.innerWidth <= 600 ? 14 : 26;
    const colors = ['#ef4444', '#22c55e', '#facc15', '#38bdf8', '#f472b6'];
    el.innerHTML = Array.from({ length: bulbCount }, (_, i) => {
      const c = colors[i % colors.length];
      return `<span class="xmas-bulb" style="--bc:${c};--bi:${i};"></span>`;
    }).join('');
    el.className = 'seasonal-garland is-christmas';
  } else if (effectId === 'halloween') {
    el.innerHTML = '';
    el.className = 'seasonal-garland is-halloween';
  } else if (effectId === 'newyear') {
    el.innerHTML = '';
    el.className = 'seasonal-garland is-newyear';
  } else {
    el.innerHTML = '';
    el.className = 'seasonal-garland hidden';
  }
}

function createSeasonalParticle(effectId, w, h, randomY = false) {
  const y = randomY ? Math.random() * h : (effectId === 'halloween' || effectId === 'summer' ? h + 16 : -16);
  if (effectId === 'christmas') {
    return {
      x: Math.random() * w,
      y,
      r: 2 + Math.random() * 4.2,
      vy: 0.45 + Math.random() * 1.05,
      vx: (Math.random() - 0.5) * 0.4,
      wobble: Math.random() * Math.PI * 2,
      wobbleSpeed: 0.01 + Math.random() * 0.02,
      crystal: Math.random() < 0.34,
      rot: Math.random() * Math.PI * 2,
      vrot: (Math.random() - 0.5) * 0.02,
      alpha: 0.55 + Math.random() * 0.4,
    };
  }
  if (effectId === 'halloween') {
    const isBat = Math.random() < 0.25;
    return {
      x: Math.random() * w,
      y,
      r: isBat ? 11 + Math.random() * 5 : 2 + Math.random() * 3.5,
      vy: -(0.35 + Math.random() * 0.75),
      vx: (Math.random() - 0.5) * 0.75,
      wobble: Math.random() * Math.PI * 2,
      wobbleSpeed: 0.02 + Math.random() * 0.025,
      isBat,
      color: Math.random() < 0.65 ? '#f97316' : '#a855f7',
      alpha: 0.45 + Math.random() * 0.45,
    };
  }
  if (effectId === 'spring') {
    return {
      x: Math.random() * w,
      y,
      r: 4 + Math.random() * 4.5,
      vy: 0.55 + Math.random() * 0.85,
      vx: 0.25 + Math.random() * 0.55,
      wobble: Math.random() * Math.PI * 2,
      wobbleSpeed: 0.018 + Math.random() * 0.02,
      rot: Math.random() * Math.PI * 2,
      vrot: (Math.random() - 0.5) * 0.04,
      color: Math.random() < 0.65 ? '#fbcfe8' : '#f9a8d4',
      alpha: 0.65 + Math.random() * 0.3,
    };
  }
  if (effectId === 'autumn') {
    const cols = ['#ea580c', '#dc2626', '#d97706', '#f59e0b', '#b45309'];
    return {
      x: Math.random() * w,
      y,
      r: 5 + Math.random() * 5.5,
      vy: 0.65 + Math.random() * 0.95,
      vx: (Math.random() - 0.3) * 0.7,
      wobble: Math.random() * Math.PI * 2,
      wobbleSpeed: 0.02 + Math.random() * 0.02,
      rot: Math.random() * Math.PI * 2,
      vrot: (Math.random() - 0.5) * 0.05,
      color: cols[Math.floor(Math.random() * cols.length)],
      alpha: 0.7 + Math.random() * 0.25,
    };
  }
  if (effectId === 'summer') {
    return {
      x: Math.random() * w,
      y: Math.random() * h,
      r: 2.2 + Math.random() * 3.2,
      vy: -(0.18 + Math.random() * 0.35),
      vx: (Math.random() - 0.5) * 0.45,
      wobble: Math.random() * Math.PI * 2,
      wobbleSpeed: 0.03 + Math.random() * 0.03,
      alpha: 0.3 + Math.random() * 0.55,
    };
  }
  // newyear
  const nyCols = ['#facc15', '#38bdf8', '#f472b6', '#a855f7', '#4ade80'];
  return {
    x: Math.random() * w,
    y,
    r: 3 + Math.random() * 4,
    vy: 0.6 + Math.random() * 1.1,
    vx: (Math.random() - 0.5) * 0.6,
    wobble: Math.random() * Math.PI * 2,
    wobbleSpeed: 0.025 + Math.random() * 0.03,
    rot: Math.random() * Math.PI * 2,
    vrot: (Math.random() - 0.5) * 0.08,
    star: Math.random() < 0.45,
    color: nyCols[Math.floor(Math.random() * nyCols.length)],
    alpha: 0.65 + Math.random() * 0.35,
  };
}

function drawSixPointSnowflake(ctx, r) {
  ctx.beginPath();
  for (let i = 0; i < 6; i++) {
    const a = (i * Math.PI) / 3;
    ctx.moveTo(0, 0);
    ctx.lineTo(Math.cos(a) * r, Math.sin(a) * r);
  }
  ctx.stroke();
}

function startSeasonalCanvasLoop(effectId) {
  const canvas = document.getElementById('hq-seasonal-canvas');
  if (!canvas) return;

  if (seasonalRuntime.rafId) {
    cancelAnimationFrame(seasonalRuntime.rafId);
    seasonalRuntime.rafId = null;
  }

  const reduced = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  if (effectId === 'none' || reduced) {
    canvas.classList.add('hidden');
    return;
  }

  canvas.classList.remove('hidden');
  const ctx = canvas.getContext('2d');
  const resize = () => {
    canvas.width = window.innerWidth;
    canvas.height = window.innerHeight;
    seasonalRuntime.lastWidth = window.innerWidth;
    seasonalRuntime.lastHeight = window.innerHeight;
  };
  resize();

  if (!seasonalRuntime.resizeBound) {
    seasonalRuntime.resizeBound = true;
    window.addEventListener('resize', () => {
      if (seasonalRuntime.activeEffect === 'none') return;
      const w = window.innerWidth;
      const h = window.innerHeight;
      const widthChanged = Math.abs(w - (seasonalRuntime.lastWidth || 0)) >= 2;
      // Ignore height-only resizes while a form input is focused (mobile soft keyboard opening/closing)
      // so Mobile Firefox / iOS Safari never experience DOM/layout reflow or focus loss.
      const ae = document.activeElement;
      const inputFocused = Boolean(
        ae && (ae.tagName === 'INPUT' || ae.tagName === 'TEXTAREA' || ae.tagName === 'SELECT' || ae.isContentEditable)
      );
      if (inputFocused && !widthChanged) return;
      if (seasonalRuntime.resizeTimer) clearTimeout(seasonalRuntime.resizeTimer);
      seasonalRuntime.resizeTimer = setTimeout(() => {
        if (seasonalRuntime.activeEffect === 'none') return;
        const curW = window.innerWidth;
        const curH = window.innerHeight;
        const prevW = seasonalRuntime.lastWidth || 0;
        const didWidthChange = Math.abs(curW - prevW) >= 2;
        if (didWidthChange || Math.abs(curH - (seasonalRuntime.lastHeight || 0)) >= 2) {
          canvas.width = curW;
          canvas.height = curH;
          seasonalRuntime.lastWidth = curW;
          seasonalRuntime.lastHeight = curH;
        }
        if (didWidthChange) {
          renderSeasonalGarland(seasonalRuntime.activeEffect);
        }
      }, 120);
    });
  }

  const isMobile = window.innerWidth <= 640;
  const count = effectId === 'christmas' ? (isMobile ? 34 : 58) : (isMobile ? 22 : 38);
  seasonalRuntime.particles = Array.from({ length: count }, () =>
    createSeasonalParticle(effectId, canvas.width, canvas.height, true)
  );

  const isLightTheme = () => {
    const t = document.documentElement.getAttribute('data-theme') || '';
    return t === 'daylight' || t === 'nordic-mint';
  };

  const tick = () => {
    if (seasonalRuntime.activeEffect !== effectId) return;
    if (document.hidden) {
      seasonalRuntime.rafId = requestAnimationFrame(tick);
      return;
    }

    const w = canvas.width;
    const h = canvas.height;
    ctx.clearRect(0, 0, w, h);
    const light = isLightTheme();

    for (let i = 0; i < seasonalRuntime.particles.length; i++) {
      const p = seasonalRuntime.particles[i];
      p.wobble += p.wobbleSpeed;
      p.x += p.vx + Math.sin(p.wobble) * 0.45;
      p.y += p.vy;
      if (p.rot !== undefined) p.rot += p.vrot || 0;

      // Wrap smoothly
      if (p.vy > 0 && p.y > h + 20) {
        seasonalRuntime.particles[i] = createSeasonalParticle(effectId, w, h, false);
        continue;
      }
      if (p.vy < 0 && p.y < -20) {
        seasonalRuntime.particles[i] = createSeasonalParticle(effectId, w, h, false);
        continue;
      }
      if (p.x > w + 24) p.x = -20;
      if (p.x < -24) p.x = w + 20;

      ctx.save();
      ctx.globalAlpha = p.alpha;
      ctx.translate(p.x, p.y);
      if (p.rot) ctx.rotate(p.rot);

      if (effectId === 'christmas') {
        if (p.crystal) {
          ctx.strokeStyle = light ? '#38bdf8' : '#ffffff';
          ctx.lineWidth = 1.25;
          drawSixPointSnowflake(ctx, p.r * 1.45);
        } else {
          ctx.fillStyle = light ? '#60a5fa' : '#ffffff';
          ctx.shadowColor = light ? 'rgba(59,130,246,0.35)' : 'rgba(186,230,253,0.75)';
          ctx.shadowBlur = 5;
          ctx.beginPath();
          ctx.arc(0, 0, p.r, 0, Math.PI * 2);
          ctx.fill();
        }
      } else if (effectId === 'halloween') {
        if (p.isBat) {
          ctx.font = `${Math.round(p.r)}px sans-serif`;
          ctx.textAlign = 'center';
          ctx.textBaseline = 'middle';
          ctx.fillText('🦇', 0, 0);
        } else {
          ctx.fillStyle = p.color;
          ctx.shadowColor = p.color;
          ctx.shadowBlur = 7;
          ctx.beginPath();
          ctx.arc(0, 0, p.r, 0, Math.PI * 2);
          ctx.fill();
        }
      } else if (effectId === 'spring' || effectId === 'autumn') {
        ctx.fillStyle = p.color;
        ctx.beginPath();
        ctx.ellipse(0, 0, p.r * 1.35, p.r * 0.65, 0, 0, Math.PI * 2);
        ctx.fill();
      } else if (effectId === 'summer') {
        const pulse = 0.4 + 0.6 * (0.5 + 0.5 * Math.sin(p.wobble * 2));
        ctx.globalAlpha = p.alpha * pulse;
        ctx.fillStyle = '#fde047';
        ctx.shadowColor = '#facc15';
        ctx.shadowBlur = 10;
        ctx.beginPath();
        ctx.arc(0, 0, p.r, 0, Math.PI * 2);
        ctx.fill();
      } else if (effectId === 'newyear') {
        ctx.fillStyle = p.color;
        if (p.star) {
          ctx.strokeStyle = p.color;
          ctx.lineWidth = 1.5;
          drawSixPointSnowflake(ctx, p.r * 1.3);
        } else {
          ctx.fillRect(-p.r, -p.r * 0.45, p.r * 2, p.r * 0.9);
        }
      }
      ctx.restore();
    }

    seasonalRuntime.rafId = requestAnimationFrame(tick);
  };

  seasonalRuntime.rafId = requestAnimationFrame(tick);
}

function applySeasonalEffect(overrideChoice = null) {
  const effective = resolveEffectiveSeasonal(overrideChoice);
  seasonalRuntime.activeEffect = effective;
  document.documentElement.setAttribute('data-seasonal', effective);
  renderSeasonalGarland(effective);
  startSeasonalCanvasLoop(effective);
}

async function selectSeasonalEffect(effectId) {
  try { localStorage.setItem('hq_seasonal', effectId); } catch {}
  if (typeof activeUser === 'function' && activeUser()) {
    activeUser().seasonal_effect = effectId;
    try {
      await api('/api/users/seasonal', {
        method: 'POST',
        body: JSON.stringify({ seasonal_effect: effectId }),
      });
    } catch {}
  }
  applySeasonalEffect(effectId);
  if (typeof openThemeModal === 'function') openThemeModal();
  const meta = SEASONAL_THEMES.find(s => s.id === effectId);
  const label = effectId === 'inherit' ? '🏠 Household Default' : (meta ? `${meta.icon} ${meta.name}` : effectId);
  toast(`Seasonal overlay set to ${label}!`, 'gold');
}

async function setHouseholdSeasonalEffect(effectId) {
  try {
    const res = await api('/api/settings', {
      method: 'PATCH',
      body: JSON.stringify({ household_seasonal_effect: effectId }),
    });
    if (state.data) state.data.household_seasonal_effect = res.household_seasonal_effect;
    applySeasonalEffect();
    const meta = SEASONAL_THEMES.find(s => s.id === effectId);
    toast(`Household seasonal overlay set to ${meta ? `${meta.icon} ${meta.name}` : effectId}!`, 'gold');
    renderCurrentTab();
  } catch (err) {
    toast(err.message, 'error');
  }
}

function renderSeasonalPickerSection() {
  const curChoice = getUserSeasonalChoice();
  const hhDefault = state.data?.household_seasonal_effect || 'none';
  const hhMeta = SEASONAL_THEMES.find(s => s.id === hhDefault) || SEASONAL_THEMES[0];
  const opts = [
    { id: 'inherit', icon: '🏠', name: `House (${hhMeta.name})` },
    ...SEASONAL_THEMES,
  ];
  return `
    <div class="theme-section-label">✨ Seasonal Overlays (Layers on Top of Any Theme)</div>
    <div class="seasonal-chip-grid">
      ${opts.map(s => `
        <button type="button" class="seasonal-chip ${curChoice === s.id ? 'active' : ''}"
                onclick="selectSeasonalEffect('${s.id}')" title="${esc(s.desc || '')}">
          <span>${s.icon}</span>
          <span>${esc(s.name)}</span>
          ${curChoice === s.id ? '<span style="margin-left:auto;">✓</span>' : ''}
        </button>
      `).join('')}
    </div>
  `;
}

function renderProfileSeasonalSelectHtml(u) {
  const cur = u?.seasonal_effect || 'inherit';
  const hhDefault = state.data?.household_seasonal_effect || 'none';
  const hhMeta = SEASONAL_THEMES.find(s => s.id === hhDefault) || SEASONAL_THEMES[0];
  return `
    <div class="form-group">
      <label>✨ Seasonal Overlay (On Top of Your Theme)</label>
      <select name="seasonal_effect" onchange="applySeasonalEffect(this.value)">
        <option value="inherit" ${cur === 'inherit' ? 'selected' : ''}>🏠 Follow Household Default (${esc(hhMeta.icon)} ${esc(hhMeta.name)})</option>
        ${SEASONAL_THEMES.map(s => `<option value="${s.id}" ${cur === s.id ? 'selected' : ''}>${s.icon} ${esc(s.name)} — ${esc(s.desc)}</option>`).join('')}
      </select>
    </div>
  `;
}

function renderAdminHouseholdSeasonalCard(d) {
  const cur = d.household_seasonal_effect || 'none';
  return `
    <div style="padding:12px 14px;border-radius:12px;background:var(--surface-inset);border:1px solid var(--border-strong);margin-top:12px;">
      <div style="display:flex;justify-content:space-between;align-items:center;gap:10px;flex-wrap:wrap;">
        <div style="flex:1;min-width:200px;">
          <div style="font-weight:800;font-size:0.92rem;">❄️ Household Seasonal Overlay</div>
          <div class="muted-xs" style="margin-top:2px;line-height:1.45;">
            Layer festive effects (like Christmas Snow &amp; fairy lights) on top of everyone's theme &amp; the Login Screen. Members can also override or disable it in their Theme picker!
          </div>
        </div>
        <select onchange="setHouseholdSeasonalEffect(this.value)" style="max-width:210px;">
          ${SEASONAL_THEMES.map(s => `<option value="${s.id}" ${cur === s.id ? 'selected' : ''}>${s.icon} ${esc(s.name)}</option>`).join('')}
        </select>
      </div>
    </div>
  `;
}
