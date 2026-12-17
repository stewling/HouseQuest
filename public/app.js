'use strict';

// ============================================================================
// HouseQuest Frontend SPA (v2 — Accounts Auth, TidyQuest Import,
// Real-Life Rewards Shop, 22k+ Pokémon Catalog, Admin Pull-Rate & Pack Studio)
// ============================================================================

const state = {
  authMode: 'login', // 'login' | 'register'
  authInfo: null,
  selectedLoginUsername: '',
  tab: 'overview',
  adminSubTab: 'odds', // 'odds' | 'packs' | 'import' | 'accounts'
  data: null,
  adminPacks: [],
  volatility: localStorage.getItem('hq_volatility') || 'normal',
  selectedPackId: null, // Active pack focused in the 3D Pack Selector Carousel
  selectorRotationY: 0,
  showFeaturedCards: false, // Collapsed by default to keep mobile/page ultra-compact!
  showOddsPanel: false,     // Collapsed by default, toggle via compact button!
  packPreview: null,    // { pack, odds, pool_count, sample_cards }
  packPreviewLoading: false,
  vaultScope: 'mine',
  vaultCards: [],
  vaultMeta: { count: 0, total_value_pence: 0, sell_back_rate: 0.85 },
  vaultFilter: { search: '', grade: 'all', band: 'all', sort: 'value_desc' },
  leaderSort: 'net_worth',
  householdVaultUserId: null, // selected player whose vault is showcased on Household page
  householdVaultCards: [],
  householdVaultMeta: { count: 0, total_value_pence: 0 },
  householdVaultSort: 'value_desc',
  logFilterUser: 'all',
  logFilterCat: 'all',
  logItems: null,
  calendarMonth: new Date().toISOString().slice(0, 7),
  calendarData: null,
  calendarSelectedDate: new Date().toISOString().slice(0, 10),
  calendarFilter: 'all', // 'all' | 'chores' | 'rewards' | 'completed'
  shoppingScope: 'shared', // 'shared' | 'private'
  shoppingCategoryFilter: 'all',
  shoppingData: { shared: [], private: [] },
  questsViewOverride: null, // null (auto: Focus on desktop, Accordions on mobile) | 'focus' | 'accordion'
  questsFocusFilter: 'urgent', // 'urgent' | 'all' | 'room:<id>' | 'quests'
  questsCoopExpanded: false,
  questsExpandedRooms: null, // Set of expanded room IDs in Smart Accordions
  questsQuestsOpen: true,
  questsManageMenuOpen: false,
  wheelSpinning: false,
  wheelAngle: 0,
  lastRipContext: null,
  modalLocked: false,
  muted: localStorage.getItem('hq_muted') === '1',
  carousel: null, // { pack, count, items: [...20], selectedIds: [...] }
  ripSession: null, // { pack, count, isFreeReward, pulls: [{...card, decision:'pending'|'sold'|'vaulted'}] }
  editingPackCustomCards: [], // [{id, name, set_name, image_url, base_value_pence}]
};

const BAND_META = [
  { id: 'floor', label: 'Floor', color: '#94a3b8' },
  { id: 'sub', label: 'Sub-Break', color: '#38bdf8' },
  { id: 'breakeven', label: 'Break-Even', color: '#22c55e' },
  { id: 'hit', label: 'Big Hit', color: '#a855f7' },
  { id: 'chase', label: 'Chase', color: '#f59e0b' },
  { id: 'grail', label: 'GRAIL', color: '#ec4899' },
];

const THEMES = [
  // General Themes
  {
    id: 'vault-dark',
    group: 'general',
    mode: 'Dark',
    icon: '🌑',
    name: 'Vault Obsidian',
    desc: 'Default sleek obsidian navy with violet & gold accents.',
    bg: 'linear-gradient(135deg, #172038, #080c14)',
    dots: ['#f59e0b', '#a855f7', '#ec4899'],
  },
  {
    id: 'daylight',
    group: 'general',
    mode: 'Light',
    icon: '☀️',
    name: 'Clean Daylight',
    desc: 'Crisp bright light mode with high-contrast slate typography.',
    bg: 'linear-gradient(135deg, #e0e7ff, #ffffff)',
    dots: ['#0f172a', '#6d28d9', '#d97706'],
  },
  {
    id: 'nordic-mint',
    group: 'general',
    mode: 'Light',
    icon: '🌿',
    name: 'Cozy Mint',
    desc: 'Soft sage & warm white home-planner palette for daytime use.',
    bg: 'linear-gradient(135deg, #d1fae5, #fcfefd)',
    dots: ['#047857', '#0e7490', '#c27803'],
  },
  {
    id: 'midnight-dracula',
    group: 'general',
    mode: 'Dark',
    icon: '🧛',
    name: 'Midnight Dracula',
    desc: 'Gentle twilight indigo with lavender, cyan & mint highlights.',
    bg: 'linear-gradient(135deg, #2b2447, #151421)',
    dots: ['#bd93f9', '#ff79c6', '#50fa7b'],
  },
  // Pokémon Themes
  {
    id: 'charizard-flame',
    group: 'pokemon',
    mode: 'Dark',
    icon: '🔥',
    name: 'Charizard Inferno',
    desc: 'Volcanic ember charcoal with blazing fire-orange & molten gold.',
    bg: 'linear-gradient(135deg, #431407, #120908)',
    dots: ['#ea580c', '#dc2626', '#fde047'],
  },
  {
    id: 'pikachu-volt',
    group: 'pokemon',
    mode: 'Light',
    icon: '⚡',
    name: 'Pikachu Volt',
    desc: 'Bright electric cream-yellow with bold lightning gold & crimson cheeks.',
    bg: 'linear-gradient(135deg, #fef08a, #fffbeb)',
    dots: ['#ca8a04', '#dc2626', '#1c1917'],
  },
  {
    id: 'umbreon-moon',
    group: 'pokemon',
    mode: 'Dark',
    icon: '🌙',
    name: 'Umbreon Moonlit',
    desc: 'Midnight black obsidian accented with glowing moonlit gold rings & cyan.',
    bg: 'linear-gradient(135deg, #1e293b, #050810)',
    dots: ['#facc15', '#38bdf8', '#0ea5e9'],
  },
  {
    id: 'gengar-phantom',
    group: 'pokemon',
    mode: 'Dark',
    icon: '👻',
    name: 'Gengar Shadow',
    desc: 'Haunted royal plum with eerie phantom magenta & spectral glow.',
    bg: 'linear-gradient(135deg, #3b0764, #0c0716)',
    dots: ['#9333ea', '#e879f9', '#fb7185'],
  },
];

function getCurrentThemeId() {
  const cur = document.documentElement.getAttribute('data-theme') || localStorage.getItem('hq_theme') || 'vault-dark';
  return THEMES.some(t => t.id === cur) ? cur : 'vault-dark';
}

function applyTheme(themeId) {
  const valid = THEMES.find(t => t.id === themeId) ? themeId : 'vault-dark';
  document.documentElement.setAttribute('data-theme', valid);
  try { localStorage.setItem('hq_theme', valid); } catch {}
  const meta = THEMES.find(t => t.id === valid);
  const icoEl = document.getElementById('theme-trigger-icon');
  if (icoEl && meta) icoEl.textContent = meta.icon;
}

async function selectTheme(themeId) {
  applyTheme(themeId);
  const meta = THEMES.find(t => t.id === themeId);
  if (activeUser()) {
    activeUser().theme = themeId;
    try {
      await api('/api/users/theme', {
        method: 'POST',
        body: JSON.stringify({ theme: themeId }),
      });
    } catch {
      // keep local preference even if offline
    }
  }
  openThemeModal();
  if (meta) toast(`Theme switched to ${meta.icon} ${meta.name}!`);
}

function openThemeModal() {
  const curId = getCurrentThemeId();
  const renderCard = (t) => `
    <button type="button" class="theme-swatch-card ${curId === t.id ? 'active' : ''}" onclick="selectTheme('${t.id}')">
      <div class="theme-preview-bar" style="background:${t.bg};">
        <span style="font-size:1.35rem;">${t.icon}</span>
        <div class="theme-preview-dots">
          ${t.dots.map(c => `<span class="theme-preview-dot" style="background:${c};"></span>`).join('')}
        </div>
      </div>
      <div style="display:flex;justify-content:space-between;align-items:center;gap:6px;">
        <strong style="font-size:0.9rem;">${esc(t.name)}</strong>
        <span class="theme-mode-pill">${t.mode}${curId === t.id ? ' ✓' : ''}</span>
      </div>
      <div class="muted-xs" style="line-height:1.38;">${esc(t.desc)}</div>
    </button>`;

  const generalThemes = THEMES.filter(t => t.group === 'general');
  const pkmThemes = THEMES.filter(t => t.group === 'pokemon');
  const seasonalHtml = typeof renderSeasonalPickerSection === 'function' ? renderSeasonalPickerSection() : '';

  openModal(`
    <div style="display:flex;justify-content:space-between;align-items:center;gap:10px;margin-bottom:4px;">
      <h2 style="font-family:'Space Grotesk',sans-serif;">🎨 Choose Theme</h2>
      <button class="btn btn-xs" onclick="closeModal()">✕ Close</button>
    </div>
    <p class="muted-xs">Saved automatically to your account profile across devices.</p>

    ${seasonalHtml}

    <div class="theme-section-label">General Themes (Light &amp; Dark)</div>
    <div class="theme-grid">${generalThemes.map(renderCard).join('')}</div>

    <div class="theme-section-label">Pokémon Themes</div>
    <div class="theme-grid">${pkmThemes.map(renderCard).join('')}</div>

    <div style="margin-top:16px;padding-top:12px;border-top:1px solid var(--border);display:flex;justify-content:space-between;align-items:center;gap:10px;flex-wrap:wrap;">
      <div class="muted-xs">Want to customize the Booster Pack artwork too?</div>
      <button type="button" class="btn btn-gold btn-xs" onclick="openPackStyleModal()">🎴 Theme Packs (Default + ${PACK_STYLES.length - 1})</button>
    </div>
  `, { wide: true });
}

const PACK_STYLES = [
  {
    id: 'classic',
    icon: '⚡',
    name: 'Poké-Split Classic',
    brand: 'TCG • BOOSTER',
    desc: 'Crisp two-tone Pokéball color-block split with bold skewed nameplate.',
  },
  {
    id: 'holo-prism',
    icon: '🔷',
    name: 'Cyber-Hex Neon',
    brand: 'CYBER • HEX',
    desc: 'Sharp honeycomb hex lattice, laser grid & glowing hexagonal emblem.',
  },
  {
    id: 'vintage-wotc',
    icon: '📼',
    name: '1999 Comic Halftone',
    brand: '1999 • BASE SET',
    desc: 'Retro Ben-Day comic dots, radial sunburst, 1ST ED. stamp & brass crimps.',
  },
  {
    id: 'crown-luxury',
    icon: '👑',
    name: 'Art Deco Royal Vault',
    brand: 'CROWN • DECO',
    desc: 'Matte obsidian with Gatsby golden Art Deco fan lattice & diamond crest.',
  },
  {
    id: 'cyber-pokeball',
    icon: '🌌',
    name: 'Starfield Starmap',
    brand: 'ASTRAL • MAP',
    desc: 'Clean midnight cosmos with orbital rings, constellations & lunar halo.',
  },
  {
    id: 'jp-highclass',
    icon: '🇯🇵',
    name: 'Japanese Manga Pop',
    brand: 'S-CLASS • JP',
    desc: 'High-contrast manga speedlines, crisp white collector plate & chrome crimps.',
  },
  {
    id: 'pop-arcade',
    icon: '🕹️',
    name: '8-Bit Pop Arcade',
    brand: 'LEVEL UP!',
    desc: 'Bold checkerboard pattern, chunky black comic borders & electric yellow crimps.',
  },
  {
    id: 'tribal-flame',
    icon: '🔥',
    name: 'Tribal Elemental',
    brand: 'TOTEM • SEAL',
    desc: 'Geometric chevron-diamond weave, compass totem ring & copper-gold crimps.',
  },
];

let _boosterSvgSeq = 0;

function renderBoosterArtSvg(styleId) {
  const pid = `bp_${++_boosterSvgSeq}`;
  if (styleId === 'holo-prism') {
    return `<svg class="booster-art-svg" viewBox="0 0 200 276" preserveAspectRatio="none" aria-hidden="true">
      <defs>
        <pattern id="${pid}" width="24" height="28" patternUnits="userSpaceOnUse">
          <polygon points="12,1 23,7.5 23,20.5 12,27 1,20.5 1,7.5" fill="none" stroke="#38bdf8" stroke-width="0.9" opacity="0.38"/>
        </pattern>
      </defs>
      <rect width="200" height="276" fill="url(#${pid})"/>
      <g stroke="#e879f9" stroke-width="1.5" opacity="0.55" fill="none">
        <polyline points="0,58 38,58 58,78 142,78 162,58 200,58"/>
        <polyline points="0,214 42,214 62,194 138,194 158,214 200,214"/>
      </g>
    </svg>`;
  }
  if (styleId === 'vintage-wotc') {
    return `<svg class="booster-art-svg" viewBox="0 0 200 276" preserveAspectRatio="none" aria-hidden="true">
      <g opacity="0.24" fill="#fef08a">
        <polygon points="100,122 0,15 36,0"/><polygon points="100,122 72,0 112,0"/>
        <polygon points="100,122 146,0 182,0"/><polygon points="100,122 200,28 200,66"/>
        <polygon points="100,122 200,112 200,150"/><polygon points="100,122 200,204 166,256"/>
        <polygon points="100,122 34,256 0,204"/><polygon points="100,122 0,150 0,112"/>
      </g>
      <circle cx="163" cy="70" r="18" fill="#dc2626" stroke="#fde047" stroke-width="2.2"/>
      <text x="163" y="68" text-anchor="middle" fill="#fef08a" font-size="8.5" font-weight="900" font-family="sans-serif">1ST</text>
      <text x="163" y="78" text-anchor="middle" fill="#ffffff" font-size="7.5" font-weight="800" font-family="sans-serif">ED.</text>
    </svg>`;
  }
  if (styleId === 'crown-luxury') {
    return `<svg class="booster-art-svg" viewBox="0 0 200 276" preserveAspectRatio="none" aria-hidden="true">
      <defs>
        <pattern id="${pid}" width="32" height="32" patternUnits="userSpaceOnUse">
          <path d="M0,32 A16,16 0 0,1 32,32 M4,32 A12,12 0 0,1 28,32 M8,32 A8,8 0 0,1 24,32 M16,0 L16,16" fill="none" stroke="#facc15" stroke-width="0.9" opacity="0.34"/>
        </pattern>
      </defs>
      <rect width="200" height="276" fill="url(#${pid})"/>
      <g stroke="#facc15" stroke-width="1.6" fill="none" opacity="0.65">
        <path d="M18,46 L36,46 L36,34 L46,34 M182,46 L164,46 L164,34 L154,34"/>
        <path d="M18,230 L36,230 L36,242 L46,242 M182,230 L164,230 L164,242 L154,242"/>
      </g>
    </svg>`;
  }
  if (styleId === 'cyber-pokeball') {
    return `<svg class="booster-art-svg" viewBox="0 0 200 276" preserveAspectRatio="none" aria-hidden="true">
      <g fill="none" stroke="#a5b4fc" opacity="0.36">
        <circle cx="100" cy="120" r="68" stroke-width="1.2"/>
        <circle cx="100" cy="120" r="52" stroke-width="1" stroke-dasharray="3 4"/>
        <ellipse cx="100" cy="120" rx="86" ry="26" transform="rotate(-24 100 120)" stroke-width="1.2"/>
        <line x1="100" y1="30" x2="100" y2="210" stroke-width="0.7" opacity="0.5"/>
        <line x1="14" y1="120" x2="186" y2="120" stroke-width="0.7" opacity="0.5"/>
      </g>
      <path d="M158 56 A15 15 0 1 0 172 78 A11 11 0 1 1 158 56 Z" fill="#fde047" opacity="0.88"/>
      <g fill="#ffffff" opacity="0.82">
        <circle cx="30" cy="54" r="2"/><circle cx="52" cy="76" r="1.4"/><circle cx="174" cy="108" r="1.8"/>
        <circle cx="28" cy="168" r="1.6"/><circle cx="166" cy="190" r="2"/><circle cx="64" cy="210" r="1.4"/>
      </g>
    </svg>`;
  }
  if (styleId === 'jp-highclass') {
    return `<svg class="booster-art-svg" viewBox="0 0 200 276" preserveAspectRatio="none" aria-hidden="true">
      <g stroke="#ffffff" stroke-width="1.4" opacity="0.36">
        <line x1="100" y1="120" x2="0" y2="0"/><line x1="100" y1="120" x2="36" y2="0"/>
        <line x1="100" y1="120" x2="72" y2="0"/><line x1="100" y1="120" x2="128" y2="0"/>
        <line x1="100" y1="120" x2="164" y2="0"/><line x1="100" y1="120" x2="200" y2="0"/>
        <line x1="100" y1="120" x2="200" y2="55"/><line x1="100" y1="120" x2="200" y2="120"/>
        <line x1="100" y1="120" x2="200" y2="185"/><line x1="100" y1="120" x2="200" y2="276"/>
        <line x1="100" y1="120" x2="140" y2="276"/><line x1="100" y1="120" x2="60" y2="276"/>
        <line x1="100" y1="120" x2="0" y2="276"/><line x1="100" y1="120" x2="0" y2="185"/>
        <line x1="100" y1="120" x2="0" y2="120"/><line x1="100" y1="120" x2="0" y2="55"/>
      </g>
      <polygon points="0,156 200,82 200,114 0,188" fill="#ffffff" opacity="0.22"/>
      <g fill="#ffffff" opacity="0.9">
        <path d="M32 62 L35 70 L43 73 L35 76 L32 84 L29 76 L21 73 L29 70 Z"/>
        <path d="M168 176 L171 184 L179 187 L171 190 L168 198 L165 190 L157 187 L165 184 Z" fill="#fde047"/>
      </g>
    </svg>`;
  }
  if (styleId === 'pop-arcade') {
    return `<svg class="booster-art-svg" viewBox="0 0 200 276" preserveAspectRatio="none" aria-hidden="true">
      <g fill="#fde047" opacity="0.85">
        <rect x="14" y="34" width="16" height="4"/><rect x="14" y="34" width="4" height="16"/>
        <rect x="170" y="34" width="16" height="4"/><rect x="182" y="34" width="4" height="16"/>
        <rect x="14" y="238" width="16" height="4"/><rect x="14" y="226" width="4" height="16"/>
        <rect x="170" y="238" width="16" height="4"/><rect x="182" y="226" width="4" height="16"/>
      </g>
      <rect x="0" y="112" width="200" height="18" fill="#090d16" opacity="0.52"/>
    </svg>`;
  }
  if (styleId === 'tribal-flame') {
    return `<svg class="booster-art-svg" viewBox="0 0 200 276" preserveAspectRatio="none" aria-hidden="true">
      <defs>
        <pattern id="${pid}" width="28" height="24" patternUnits="userSpaceOnUse">
          <polyline points="0,12 14,2 28,12" fill="none" stroke="#fed7aa" stroke-width="1.3" opacity="0.32"/>
          <polyline points="0,24 14,14 28,24" fill="none" stroke="#090d16" stroke-width="1.5" opacity="0.32"/>
        </pattern>
      </defs>
      <rect width="200" height="276" fill="url(#${pid})"/>
      <g fill="none" stroke="#fb923c" opacity="0.62">
        <circle cx="100" cy="118" r="54" stroke-width="2" stroke-dasharray="8 4"/>
        <polygon points="100,52 108,66 92,66" fill="#fb923c"/>
        <polygon points="100,184 108,170 92,170" fill="#fb923c"/>
        <polygon points="34,118 48,110 48,126" fill="#fb923c"/>
        <polygon points="166,118 152,110 152,126" fill="#fb923c"/>
      </g>
    </svg>`;
  }
  // Default 'classic': Poké-Split Classic (crisp clean two-tone color-block split — zero wavy noise!)
  return `<svg class="booster-art-svg" viewBox="0 0 200 276" preserveAspectRatio="none" aria-hidden="true">
    <polygon points="0,136 200,104 200,276 0,276" fill="#0b1120" opacity="0.72"/>
    <polygon points="0,126 200,94 200,114 0,146" fill="#0b1120"/>
    <polygon points="0,128 200,96 200,101 0,133" fill="#ffffff" opacity="0.75"/>
    <circle cx="100" cy="118" r="46" fill="none" stroke="#ffffff" stroke-width="3" opacity="0.35"/>
  </svg>`;
}

function getCurrentPackStyleId() {
  const cur = state.packStyle || localStorage.getItem('hq_pack_style') || 'classic';
  return PACK_STYLES.some(s => s.id === cur) ? cur : 'classic';
}

function getPackStyleMeta(styleId) {
  return PACK_STYLES.find(s => s.id === styleId) || PACK_STYLES[0];
}

function applyPackStyle(styleId) {
  const valid = PACK_STYLES.some(s => s.id === styleId) ? styleId : 'classic';
  state.packStyle = valid;
  try { localStorage.setItem('hq_pack_style', valid); } catch {}
}

async function selectPackStyle(styleId) {
  applyPackStyle(styleId);
  const meta = getPackStyleMeta(styleId);
  if (activeUser()) {
    activeUser().pack_style = styleId;
    try {
      await api('/api/users/pack-style', {
        method: 'POST',
        body: JSON.stringify({ pack_style: styleId }),
      });
    } catch {}
  }
  if (state.tab === 'packs') renderCurrentTab();
  openPackStyleModal();
  toast(`Booster Pack style set to ${meta.icon} ${meta.name}!`, 'gold');
}

function openPackStyleModal() {
  const curId = getCurrentPackStyleId();
  const samplePack = (state.data?.packs || []).find(p => p.id === state.selectedPackId) ||
    (state.data?.packs || [])[0] || {
      name: 'Champion Gold',
      price_pence: 10000,
      icon: '👑',
      gradient: 'linear-gradient(135deg, #78350f 0%, #d97706 50%, #fde047 100%)',
    };

  openModal(`
    <div style="display:flex;justify-content:space-between;align-items:center;gap:10px;margin-bottom:4px;">
      <h2 style="font-family:'Space Grotesk',sans-serif;">🎴 Booster Theme Packs</h2>
      <button class="btn btn-xs" onclick="closeModal()">✕ Close</button>
    </div>
    <p class="muted-xs"><strong>⚡ Poké-Split Classic</strong> is the default pack style, plus <strong>${PACK_STYLES.length - 1} selectable theme packs</strong> applied across the Pack Arena, 20-Pack Mystery Ring, and Foil Tear-Open stage.</p>

    <div class="pack-style-grid">
      ${PACK_STYLES.map(st => `
        <button type="button" class="pack-style-card ${curId === st.id ? 'active' : ''}" onclick="selectPackStyle('${st.id}')">
          <div class="pack-style-preview-wrap">
            ${renderBoosterPackVisual(samplePack, { compact: true, styleOverride: st.id })}
          </div>
          <div style="display:flex;align-items:center;justify-content:center;gap:5px;flex-wrap:wrap;">
            <span style="font-weight:800;font-size:0.86rem;">${st.icon} ${esc(st.name)}${curId === st.id ? ' ✓' : ''}</span>
            <span class="theme-mode-pill">${st.id === 'classic' ? 'Default' : 'Theme Pack'}</span>
          </div>
          <div class="muted-xs" style="line-height:1.35;">${esc(st.desc)}</div>
        </button>
      `).join('')}
    </div>
  `, { wide: true });
}

function esc(str) {
  return String(str ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function gbp(pence) {
  const n = Number(pence) || 0;
  const neg = n < 0 ? '-' : '';
  return `${neg}£${(Math.abs(n) / 100).toLocaleString('en-GB', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })}`;
}

function cardFallbackDataUri(name, setName) {
  const safeName = String(name || 'Pokémon Card').slice(0, 22);
  const safeSet = String(setName || 'HouseQuest').slice(0, 24);
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 300 412">
    <defs>
      <linearGradient id="g" x1="0" y1="0" x2="1" y2="1">
        <stop offset="0%" stop-color="#1e1b4b"/>
        <stop offset="50%" stop-color="#4c1d95"/>
        <stop offset="100%" stop-color="#0f172a"/>
      </linearGradient>
    </defs>
    <rect width="300" height="412" rx="18" fill="url(#g)"/>
    <rect x="14" y="14" width="272" height="384" rx="12" fill="none" stroke="#f59e0b" stroke-width="4"/>
    <circle cx="150" cy="175" r="56" fill="rgba(255,255,255,0.08)" stroke="#fde047" stroke-width="3"/>
    <text x="150" y="190" font-size="48" text-anchor="middle" fill="#fde047">⚡</text>
    <text x="150" y="278" font-family="sans-serif" font-weight="bold" font-size="18" text-anchor="middle" fill="#fff">${safeName.replace(/&/g,'&amp;').replace(/</g,'&lt;')}</text>
    <text x="150" y="306" font-family="sans-serif" font-size="13" text-anchor="middle" fill="#cbd5e1">${safeSet.replace(/&/g,'&amp;').replace(/</g,'&lt;')}</text>
  </svg>`;
  return `data:image/svg+xml;charset=UTF-8,${encodeURIComponent(svg).replace(/'/g, '%27')}`;
}

async function api(url, opts = {}) {
  const res = await fetch(url, {
    credentials: 'same-origin',
    headers: { 'Content-Type': 'application/json', ...(opts.headers || {}) },
    ...opts,
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    const err = new Error(data.error || `Request failed (${res.status})`);
    err.status = res.status;
    err.code = data.code;
    throw err;
  }
  return data;
}

function toast(msg, kind = 'success') {
  const root = document.getElementById('toast-root');
  const el = document.createElement('div');
  el.className = `toast ${kind}`;
  el.textContent = msg;
  root.appendChild(el);
  setTimeout(() => {
    el.style.opacity = '0';
    el.style.transform = 'translateY(8px)';
    el.style.transition = 'all 0.25s ease';
    setTimeout(() => el.remove(), 260);
  }, 3600);
}

function pulseCoins() {
  const el = document.querySelector('.hud-coins');
  if (!el) return;
  el.classList.remove('pulse');
  void el.offsetWidth;
  el.classList.add('pulse');
}

function celebrateUnlockedAchievements(list) {
  if (!Array.isArray(list) || !list.length) return;
  for (const a of list) {
    toast(`🏅 Badge Unlocked: ${a.icon} ${a.name} (+${gbp(a.reward_pence)} bonus!)`, 'gold');
  }
}

function renderEquippedBadge(userObj) {
  const b = userObj?.equipped_badge_info;
  if (!b) return '';
  return `<span class="badge-inline" title="Equipped Badge: ${esc(b.name)}">${esc(b.icon)} ${esc(b.name)}</span>`;
}
function activeUser() {
  return state.data?.active_user || null;
}

function isAdmin() {
  return Boolean(activeUser()?.is_admin);
}

function isHouseholdAccount() {
  const u = activeUser();
  return Boolean(u && (u.is_household || u.role === 'household'));
}

function realPlayers() {
  return (state.data?.users || []).filter(u => u.role !== 'household');
}

function getDefaultSharedPlayerId() {
  const players = realPlayers();
  if (!players.length) return null;
  if (state.sharedSelectedPlayerId && players.some(p => Number(p.id) === Number(state.sharedSelectedPlayerId))) {
    return Number(state.sharedSelectedPlayerId);
  }
  return players[0].id;
}

// ============================================================================
// AUTH SCREEN (TIDYQUEST-STYLE SEPARATE ACCOUNTS)
// ============================================================================
async function showAuthScreen() {
  document.getElementById('app').classList.add('hidden');
  const authEl = document.getElementById('auth-screen');
  authEl.classList.remove('hidden');

  try {
    state.authInfo = await api('/api/auth/avatars');
    if (typeof applySeasonalEffect === 'function') applySeasonalEffect(state.authInfo.household_seasonal_effect || 'none');
    if (!state.authInfo.has_users) {
      state.authMode = 'register';
    } else if (!state.selectedLoginUsername && state.authInfo.users.length) {
      state.selectedLoginUsername = state.authInfo.users[0].username;
    }
  } catch (err) {
    authEl.innerHTML = `<div class="auth-card"><p>Server error: ${esc(err.message)}</p></div>`;
    return;
  }
  renderAuthScreen();
}

function renderAuthScreen() {
  const info = state.authInfo;
  const authEl = document.getElementById('auth-screen');
  if (!info) return;

  const avatarGrid = info.users.length
    ? `<div class="auth-avatar-grid">
         ${info.users
           .map(
             u => `
           <button type="button"
                   class="auth-avatar-btn ${state.selectedLoginUsername === u.username ? 'selected' : ''}"
                   data-username="${esc(u.username)}"
                   aria-pressed="${state.selectedLoginUsername === u.username ? 'true' : 'false'}"
                   onclick="selectLoginAvatar(this.dataset.username)">
             <div class="avatar-circle" style="background:${esc(u.color)}33;border:2px solid ${esc(u.color)}">${esc(u.avatar)}</div>
             <div style="font-weight:800;font-size:0.86rem;">${esc(u.name)}</div>
             <div class="muted-xs">@${esc(u.username)} ${u.role === 'admin' ? '👑' : u.role === 'household' ? '🏠' : ''}</div>
           </button>`
           )
           .join('')}
       </div>`
    : '';

  const starterHint = info.has_default_passwords
    ? `<div style="margin-bottom:14px;padding:10px 12px;border-radius:10px;background:var(--chip-gold-bg);border:1px solid rgba(245,158,11,0.35);font-size:0.8rem;color:var(--text-gold);">
         Starter password for default accounts: <strong class="mono">housequest</strong> — you can change it right after signing in!
       </div>`
    : '';

  const formHtml =
    state.authMode === 'login'
      ? `
        ${avatarGrid}
        ${starterHint}
        <form id="login-form" method="post" action="/api/auth/login" onsubmit="submitLogin(event)">
          <div class="form-group">
            <label for="login-username">Username</label>
            <input id="login-username" name="username" type="text"
                   value="${esc(state.selectedLoginUsername)}"
                   placeholder="e.g. admin" required
                   autocomplete="username" autocapitalize="none" autocorrect="off" spellcheck="false"
                   enterkeyhint="next"
                   oninput="clearAuthError()"
                   onkeydown="onLoginUsernameKeydown(event)" />
          </div>
          <div class="form-group">
            <label for="login-password">Password</label>
            <div class="password-input-wrap">
              <input id="login-password" name="password" type="password"
                     placeholder="Enter your password" required
                     autocomplete="current-password" autocapitalize="none" autocorrect="off" spellcheck="false"
                     enterkeyhint="go"
                     oninput="clearAuthError()" />
              <button type="button" class="password-toggle-btn"
                      aria-label="Show password" title="Show password"
                      onmousedown="event.preventDefault()"
                      onclick="togglePasswordVisibility('login-password', this)">👁️</button>
            </div>
          </div>
          <div id="auth-error-banner" class="auth-error-banner hidden" role="alert"></div>
          <button id="auth-submit-btn" type="submit" class="btn btn-gold" style="width:100%;padding:12px;">Sign In</button>
        </form>
      `
      : `
        <form id="register-form" method="post" action="/api/auth/register" onsubmit="submitRegister(event)">
          <div class="form-row">
            <div class="form-group">
              <label for="reg-username">Username</label>
              <input id="reg-username" name="username" type="text"
                     placeholder="e.g. alex" required
                     autocomplete="username" autocapitalize="none" autocorrect="off" spellcheck="false"
                     enterkeyhint="next" oninput="clearAuthError()" />
            </div>
            <div class="form-group">
              <label for="reg-name">Display Name</label>
              <input id="reg-name" name="name" type="text"
                     placeholder="e.g. Alex" required
                     autocomplete="name" enterkeyhint="next" oninput="clearAuthError()" />
            </div>
          </div>
          <div class="form-group">
            <label for="reg-password">Password (min 4 chars)</label>
            <div class="password-input-wrap">
              <input id="reg-password" name="password" type="password" minlength="4" required
                     autocomplete="new-password" autocapitalize="none" autocorrect="off" spellcheck="false"
                     enterkeyhint="done" oninput="clearAuthError()" />
              <button type="button" class="password-toggle-btn"
                      aria-label="Show password" title="Show password"
                      onmousedown="event.preventDefault()"
                      onclick="togglePasswordVisibility('reg-password', this)">👁️</button>
            </div>
          </div>
          <div class="form-row">
            <div class="form-group">
              <label>Avatar Emoji</label>
              ${renderEmojiPickerField('avatar', '🦊', 'avatars')}
            </div>
            <div class="form-group">
              <label for="reg-color">Accent Color</label>
              <input id="reg-color" name="color" type="color" value="#38bdf8" style="height:42px;padding:4px;" />
            </div>
          </div>
          <div id="auth-error-banner" class="auth-error-banner hidden" role="alert"></div>
          <button id="auth-submit-btn" type="submit" class="btn btn-primary" style="width:100%;padding:12px;">
            ${info.has_users ? 'Create Household Account' : 'Create Admin Account'}
          </button>
        </form>
      `;

  const households = info.households || [];
  const householdPickerHtml = households.length > 1
    ? `<div class="hh-picker-wrap">
         <div class="muted-xs" style="font-weight:700;margin-bottom:6px;text-align:center;">🏘️ Choose Your Household</div>
         ${
           households.length <= 6
             ? `<div class="hh-picker-grid">
                  ${households.map(h => `
                    <button type="button"
                            class="hh-picker-btn ${h.slug === (info.household_slug || 'default') ? 'active' : ''}"
                            data-slug="${esc(h.slug)}"
                            onclick="selectLoginHousehold(this.dataset.slug)">
                      <span>${esc(h.icon || '🏠')}</span>
                      <span>${esc(h.name)}</span>
                    </button>
                  `).join('')}
                </div>`
             : `<select aria-label="Choose Your Household" onchange="selectLoginHousehold(this.value)" style="width:100%;">
                  ${households.map(h => `<option value="${esc(h.slug)}" ${h.slug === (info.household_slug || 'default') ? 'selected' : ''}>${esc(h.icon || '🏠')} ${esc(h.name)}</option>`).join('')}
                </select>`
         }
       </div>`
    : '';

  authEl.innerHTML = `
    <div class="auth-card">
      <div style="display:flex;justify-content:flex-end;margin-bottom:6px;">
        <button type="button" class="btn btn-xs" onclick="openThemeModal()">🎨 Theme</button>
      </div>
      ${householdPickerHtml}
      <div class="auth-header">
        <div class="brand-logo" style="margin:0 auto 10px;width:52px;height:52px;font-size:1.65rem;">${esc(info.household_icon || '⚡')}</div>
        <h1 style="font-family:'Space Grotesk',sans-serif;font-size:1.65rem;">${esc(info.household_name)}</h1>
      </div>

      ${
        info.has_users && info.registration_enabled
          ? `<div style="display:grid;grid-template-columns:1fr 1fr;gap:8px;margin-bottom:18px;">
               <button type="button" class="btn ${state.authMode === 'login' ? 'btn-primary' : ''}" onclick="setAuthMode('login')">Sign In</button>
               <button type="button" class="btn ${state.authMode === 'register' ? 'btn-primary' : ''}" onclick="setAuthMode('register')">Create Account</button>
             </div>`
          : ''
      }

      ${formHtml}
    </div>
  `;
}

function showAuthError(msg) {
  const banner = document.getElementById('auth-error-banner');
  if (banner) {
    banner.textContent = msg;
    banner.classList.remove('hidden');
  }
}

function clearAuthError() {
  const banner = document.getElementById('auth-error-banner');
  if (banner) {
    banner.textContent = '';
    banner.classList.add('hidden');
  }
}

function togglePasswordVisibility(inputId, btn) {
  const inp = document.getElementById(inputId);
  if (!inp) return;
  const revealing = inp.type === 'password';
  inp.type = revealing ? 'text' : 'password';
  if (btn) {
    btn.textContent = revealing ? '🙈' : '👁️';
    btn.setAttribute('aria-label', revealing ? 'Hide password' : 'Show password');
    btn.setAttribute('title', revealing ? 'Hide password' : 'Show password');
  }
}

function onLoginUsernameKeydown(e) {
  if (e.key === 'Enter') {
    const pw = document.getElementById('login-password');
    if (pw && !pw.value) {
      e.preventDefault();
      pw.focus();
    }
  }
}

function selectLoginAvatar(username) {
  state.selectedLoginUsername = username;
  clearAuthError();
  // Update selection & username input in-place without rebuilding DOM (prevents Mobile Firefox scroll jump & keyboard drop)
  document.querySelectorAll('#auth-screen .auth-avatar-btn').forEach(btn => {
    const isSel = btn.dataset.username === username;
    btn.classList.toggle('selected', isSel);
    btn.setAttribute('aria-pressed', isSel ? 'true' : 'false');
  });
  const userInp = document.getElementById('login-username');
  if (userInp) userInp.value = username;

  // On desktop (fine pointer), focus password cleanly without scroll jump; on touch devices let the user tap naturally.
  const isDesktopPointer = window.matchMedia && window.matchMedia('(hover: hover) and (pointer: fine)').matches;
  if (isDesktopPointer) {
    const pw = document.getElementById('login-password');
    if (pw) {
      try { pw.focus({ preventScroll: true }); } catch { pw.focus(); }
    }
  }
}

function setAuthMode(mode) {
  state.authMode = mode;
  renderAuthScreen();
}

async function submitLogin(e) {
  e.preventDefault();
  clearAuthError();
  const fd = new FormData(e.target);
  const username = String(fd.get('username') || '').trim();
  const password = String(fd.get('password') || '');
  if (!username || !password) {
    showAuthError('Please enter both your username and password.');
    return;
  }
  const btn = document.getElementById('auth-submit-btn');
  const origText = btn ? btn.textContent : 'Sign In';
  if (btn) {
    btn.disabled = true;
    btn.textContent = 'Signing in...';
  }
  try {
    await api('/api/auth/login', {
      method: 'POST',
      body: JSON.stringify({ username, password }),
    });
    document.getElementById('auth-screen').classList.add('hidden');
    document.getElementById('app').classList.remove('hidden');
    await refreshAll(false);
    toast(`Welcome back, ${activeUser().avatar} ${activeUser().name}!`, 'gold');
  } catch (err) {
    showAuthError(err.message);
    toast(err.message, 'error');
  } finally {
    if (btn && document.body.contains(btn)) {
      btn.disabled = false;
      btn.textContent = origText;
    }
  }
}

async function submitRegister(e) {
  e.preventDefault();
  clearAuthError();
  const fd = new FormData(e.target);
  const btn = document.getElementById('auth-submit-btn');
  const origText = btn ? btn.textContent : 'Create Account';
  if (btn) {
    btn.disabled = true;
    btn.textContent = 'Creating account...';
  }
  try {
    await api('/api/auth/register', {
      method: 'POST',
      body: JSON.stringify({
        username: String(fd.get('username') || '').trim(),
        name: String(fd.get('name') || '').trim(),
        password: String(fd.get('password') || ''),
        avatar: fd.get('avatar'),
        color: fd.get('color'),
      }),
    });
    document.getElementById('auth-screen').classList.add('hidden');
    document.getElementById('app').classList.remove('hidden');
    await refreshAll(false);
    toast(`Account created! Welcome, ${activeUser().name}!`, 'gold');
  } catch (err) {
    showAuthError(err.message);
    toast(err.message, 'error');
  } finally {
    if (btn && document.body.contains(btn)) {
      btn.disabled = false;
      btn.textContent = origText;
    }
  }
}

async function logout() {
  try {
    await api('/api/auth/logout', { method: 'POST' });
  } catch {}
  state.data = null;
  state.tab = 'quests';
  state.modalLocked = false;
  state.ripSession = null;
  closeMobileNav();
  closeModal();
  await showAuthScreen();
}

// ============================================================================
// DATA SYNC & HUD
// ============================================================================
async function refreshAll(preserveScroll = true) {
  const scrollY = window.scrollY;
  try {
    const data = await api('/api/bootstrap');
    state.data = data;
    if (data.active_user?.theme) {
      applyTheme(data.active_user.theme);
    } else {
      applyTheme(getCurrentThemeId());
    }
    if (data.active_user?.pack_style) {
      applyPackStyle(data.active_user.pack_style);
    } else {
      applyPackStyle(getCurrentPackStyleId());
    }
    if (typeof applyKidModeClass === 'function') applyKidModeClass();
    if (typeof applySeasonalEffect === 'function') applySeasonalEffect();
    document.getElementById('auth-screen').classList.add('hidden');
    document.getElementById('app').classList.remove('hidden');
  } catch (err) {
    if (err.status === 401) {
      await showAuthScreen();
      return;
    }
    throw err;
  }

  renderHud();
  if (state.tab === 'overview' && typeof fetchOverview === 'function') {
    await fetchOverview();
  } else if (state.tab === 'calendar') {
    await fetchCalendar(state.calendarMonth);
  } else if (state.tab === 'shopping') {
    await Promise.all([fetchShopping(), fetchShoppingStaples()]);
  } else if (state.tab === 'meals') {
    await fetchMeals(state.mealsWeekStart);
  } else if (state.tab === 'notes' && typeof fetchNotes === 'function') {
    await fetchNotes();
  } else if (state.tab === 'homehub' && typeof fetchHubSubTab === 'function') {
    await fetchHubSubTab(hubState.subTab);
  } else if (state.tab === 'casino' && typeof fetchCasinoState === 'function') {
    await fetchCasinoState();
  } else if (state.tab === 'vault') {
    if (state.vaultSubTab === 'pulldex') await fetchPulldex(state.pulldexSetId);
    else if (state.vaultSubTab === 'trades') await fetchTrades();
    else await fetchVault();
  } else if (state.tab === 'household') {
    if (typeof featuresState !== 'undefined' && featuresState.householdSubTab === 'insights') {
      await loadHouseholdInsights();
    } else if (typeof featuresState !== 'undefined' && featuresState.householdSubTab === 'approvals') {
      await loadApprovalsQueue();
    } else {
      await Promise.all([
        fetchHouseholdPlayerVault(state.householdVaultUserId),
        fetchFilteredActivityLog(),
      ]);
    }
  } else if (state.tab === 'admin' && isAdmin()) {
    await fetchAdminPacks();
  }
  renderCurrentTab();
  if (typeof checkQrDeepLinkOnBoot === 'function') checkQrDeepLinkOnBoot();
  if (preserveScroll) window.scrollTo(0, scrollY);
}

async function fetchCalendar(monthKey = state.calendarMonth) {
  const m = monthKey || new Date().toISOString().slice(0, 7);
  state.calendarMonth = m;
  const res = await api(`/api/calendar?month=${encodeURIComponent(m)}`);
  state.calendarData = res;
  if (!state.calendarSelectedDate || !state.calendarSelectedDate.startsWith(`${res.month_key}-`)) {
    state.calendarSelectedDate = res.today.startsWith(`${res.month_key}-`) ? res.today : `${res.month_key}-01`;
  }
}

function formatFriendlyDate(isoDate) {
  if (!isoDate) return 'Unscheduled';
  const d = new Date(`${String(isoDate).slice(0, 10)}T00:00:00Z`);
  if (Number.isNaN(d.getTime())) return String(isoDate);
  return d.toLocaleDateString('en-GB', { weekday: 'short', day: 'numeric', month: 'short', timeZone: 'UTC' });
}

function formatLongDate(isoDate) {
  if (!isoDate) return '';
  const d = new Date(`${String(isoDate).slice(0, 10)}T00:00:00Z`);
  if (Number.isNaN(d.getTime())) return String(isoDate);
  return d.toLocaleDateString('en-GB', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' });
}

function isoDateOffset(daysOffset = 0) {
  const d = new Date(Date.now() + daysOffset * 86400000);
  return d.toISOString().slice(0, 10);
}

// ============================================================================
// REUSABLE EMOJI PICKER POPUP & INTERACTIVE MINI CALENDAR DATE PICKER
// ============================================================================
const EMOJI_CATEGORIES = [
  {
    id: 'rewards',
    label: '🎁 Rewards',
    emojis: [
      '🎁', '🍕', '🛋️', '🎬', '😴', '☕', '🎮', '🍔',
      '🍰', '🍣', '🍦', '🍺', '🍷', '🛍️', '💆', '🎟️',
      '🎵', '📚', '🧁', '🍫', '🍿', '🛀', '💐', '💎',
    ],
  },
  {
    id: 'rooms',
    label: '🏠 Home',
    emojis: [
      '🏠', '🍳', '🛋️', '🚿', '🛏️', '🧺', '🧹', '🧽',
      '🌿', '🪴', '💻', '🚗', '🐾', '🍽️', '🗑️', '🪣',
      '🪟', '🛠️', '📦', '🧸', '🚪', '🧴', '🧼', '🕯️',
    ],
  },
  {
    id: 'holidays',
    label: '✈️ Travel',
    emojis: [
      '✈️', '🏖️', '🏕️', '🏔️', '🚗', '🎄', '🚢', '🗺️',
      '🌴', '🎿', '🎡', '🏡', '🚂', '⛱️', '🧳', '🌅',
      '🏝️', '⛵', '🎢', '🗼', '🗽', '🌞', '🌊', '🌅',
    ],
  },
  {
    id: 'avatars',
    label: '🐾 Avatars',
    emojis: [
      '⚡', '🦊', '🦉', '🐱', '🐶', '🐼', '🦁', '🐉',
      '🦄', '🐸', '🐧', '🐙', '🦋', '🐝', '🐢', '🦖',
      '👾', '🤖', '🧙', '🦸', '👑', '🔥', '🌙', '👻',
    ],
  },
  {
    id: 'badges',
    label: '🏆 Badges',
    emojis: [
      '🏆', '⭐', '🌟', '🏅', '🎖️', '👑', '💎', '🔥',
      '⚡', '💧', '🍀', '🎯', '🚀', '🛡️', '🎴', '🃏',
      '💰', '🪙', '🎉', '✨', '🤝', '🚨', '📋', '🔗',
    ],
  },
];

let _pickerSeq = 0;

function closeAllPickers(exceptId = '') {
  document.querySelectorAll('.picker-popover').forEach(el => {
    if (el.id !== exceptId) el.classList.add('hidden');
  });
  document.querySelectorAll('.picker-trigger.open').forEach(btn => {
    if (btn.dataset.popoverId !== exceptId) btn.classList.remove('open');
  });
}

function renderEmojiPickerField(name, currentValue = '🎁', defaultCategory = 'rewards') {
  const uid = `ep_${++_pickerSeq}`;
  const val = currentValue || '🎁';
  const cat = EMOJI_CATEGORIES.find(c => c.id === defaultCategory) || EMOJI_CATEGORIES[0];
  return `
    <div class="picker-field" data-picker-root="${uid}">
      <input type="hidden" id="${uid}_input" name="${esc(name)}" value="${esc(val)}" />
      <button type="button" class="picker-trigger" id="${uid}_btn" data-popover-id="${uid}_pop"
              onclick="toggleEmojiPicker('${uid}', '${cat.id}')">
        <span class="picker-trigger-left">
          <span id="${uid}_preview" style="font-size:1.25rem;line-height:1;">${esc(val)}</span>
          <span class="muted-xs">Pick Emoji</span>
        </span>
        <span class="picker-caret">▾</span>
      </button>
      <div class="picker-popover hidden" id="${uid}_pop" data-active-cat="${cat.id}"></div>
    </div>`;
}

function renderEmojiPopoverContent(uid, catId) {
  const pop = document.getElementById(`${uid}_pop`);
  const inp = document.getElementById(`${uid}_input`);
  if (!pop || !inp) return;
  const curVal = inp.value;
  const cat = EMOJI_CATEGORIES.find(c => c.id === catId) || EMOJI_CATEGORIES[0];
  pop.dataset.activeCat = cat.id;

  pop.innerHTML = `
    <div class="emoji-cat-tabs">
      ${EMOJI_CATEGORIES.map(
        c => `<button type="button" class="emoji-cat-tab ${c.id === cat.id ? 'active' : ''}"
                      onclick="renderEmojiPopoverContent('${uid}', '${c.id}')">${c.label}</button>`
      ).join('')}
    </div>
    <div class="emoji-grid">
      ${cat.emojis
        .map(
          em => `<button type="button" class="emoji-opt-btn ${curVal === em ? 'selected' : ''}"
                         onclick="pickEmojiOption('${uid}', '${em}')">${em}</button>`
        )
        .join('')}
    </div>`;
}

function toggleEmojiPicker(uid, defaultCat = 'rewards') {
  const pop = document.getElementById(`${uid}_pop`);
  const btn = document.getElementById(`${uid}_btn`);
  if (!pop || !btn) return;
  const wasHidden = pop.classList.contains('hidden');
  closeAllPickers(wasHidden ? `${uid}_pop` : '');
  if (wasHidden) {
    renderEmojiPopoverContent(uid, pop.dataset.activeCat || defaultCat);
    pop.classList.remove('hidden');
    btn.classList.add('open');
  } else {
    pop.classList.add('hidden');
    btn.classList.remove('open');
  }
}

function pickEmojiOption(uid, emoji) {
  const inp = document.getElementById(`${uid}_input`);
  const prev = document.getElementById(`${uid}_preview`);
  if (inp) inp.value = emoji;
  if (prev) prev.textContent = emoji;
  closeAllPickers();
}

// === INTERACTIVE MINI CALENDAR DATE PICKER ===
function renderDatePickerField({
  name,
  id = '',
  value = '',
  min = '',
  required = false,
  placeholder = 'Pick a date...',
  onChange = '',
} = {}) {
  const uid = id || `dp_${++_pickerSeq}`;
  const displayLabel = value ? formatFriendlyDate(value) : placeholder;
  const viewMonth = (value || min || isoDateOffset(0)).slice(0, 7);
  return `
    <div class="picker-field" id="${uid}_wrap" data-picker-root="${uid}">
      <input type="hidden" id="${uid}" name="${esc(name)}" value="${esc(value)}"
             data-min="${esc(min)}" data-required="${required ? '1' : '0'}"
             data-placeholder="${esc(placeholder)}" data-onchange="${esc(onChange)}" />
      <button type="button" class="picker-trigger" id="${uid}_btn" data-popover-id="${uid}_pop"
              onclick="toggleDatePicker('${uid}')">
        <span class="picker-trigger-left">
          <span>📅</span>
          <span id="${uid}_label" class="${value ? '' : 'muted'}">${esc(displayLabel)}</span>
        </span>
        <span class="picker-caret">▾</span>
      </button>
      <div class="picker-popover hidden" id="${uid}_pop" data-view-month="${esc(viewMonth)}"></div>
    </div>`;
}

function renderMiniCalendarContent(uid, monthKey) {
  const pop = document.getElementById(`${uid}_pop`);
  const inp = document.getElementById(uid);
  if (!pop || !inp) return;

  const today = isoDateOffset(0);
  const selected = inp.value || '';
  const minDate = inp.dataset.min || '';
  const isReq = inp.dataset.required === '1';

  const safeMonth = /^\d{4}-\d{2}$/.test(monthKey) ? monthKey : (selected || minDate || today).slice(0, 7);
  pop.dataset.viewMonth = safeMonth;

  const [y, m] = safeMonth.split('-').map(Number);
  const firstDay = new Date(Date.UTC(y, m - 1, 1));
  const nextMonth = new Date(Date.UTC(y, m, 1));
  const daysInMonth = Math.round((nextMonth.getTime() - firstDay.getTime()) / 86400000);
  const startOffset = (firstDay.getUTCDay() + 6) % 7; // Mon = 0
  const label = firstDay.toLocaleString('en-GB', { month: 'long', year: 'numeric', timeZone: 'UTC' });

  const wds = ['Mo', 'Tu', 'We', 'Th', 'Fr', 'Sa', 'Su'];
  let cells = '';
  for (let i = 0; i < startOffset; i++) cells += `<div></div>`;
  for (let day = 1; day <= daysInMonth; day++) {
    const ds = `${safeMonth}-${String(day).padStart(2, '0')}`;
    const isDisabled = Boolean(minDate && ds < minDate);
    const isToday = ds === today;
    const isSelected = ds === selected;
    cells += `
      <button type="button"
              class="mini-cal-day ${isToday ? 'is-today' : ''} ${isSelected ? 'is-selected' : ''}"
              ${isDisabled ? 'disabled' : `onclick="pickMiniCalDate('${uid}', '${ds}')"`}>
        ${day}
      </button>`;
  }

  const canPickToday = !minDate || today >= minDate;
  pop.innerHTML = `
    <div class="mini-cal-head">
      <button type="button" class="btn btn-xs" onclick="shiftMiniCalMonth('${uid}', -1)">‹</button>
      <span class="mini-cal-title">${esc(label)}</span>
      <button type="button" class="btn btn-xs" onclick="shiftMiniCalMonth('${uid}', 1)">›</button>
    </div>
    <div class="mini-cal-weekdays">
      ${wds.map(w => `<div class="mini-cal-wd">${w}</div>`).join('')}
    </div>
    <div class="mini-cal-grid">${cells}</div>
    <div class="mini-cal-footer">
      ${canPickToday ? `<button type="button" class="btn btn-xs" onclick="pickMiniCalDate('${uid}', '${today}')">Today</button>` : '<span></span>'}
      ${!isReq ? `<button type="button" class="btn btn-xs" onclick="pickMiniCalDate('${uid}', '')">Clear</button>` : `<button type="button" class="btn btn-xs" onclick="closeAllPickers()">Close</button>`}
    </div>`;
}

function toggleDatePicker(uid, forceOpen = false) {
  const pop = document.getElementById(`${uid}_pop`);
  const btn = document.getElementById(`${uid}_btn`);
  const inp = document.getElementById(uid);
  if (!pop || !btn || !inp) return;
  const shouldOpen = forceOpen || pop.classList.contains('hidden');
  closeAllPickers(shouldOpen ? `${uid}_pop` : '');
  if (shouldOpen) {
    const targetMonth = (inp.value || inp.dataset.min || isoDateOffset(0)).slice(0, 7);
    renderMiniCalendarContent(uid, targetMonth);
    pop.classList.remove('hidden');
    btn.classList.add('open');
  } else {
    pop.classList.add('hidden');
    btn.classList.remove('open');
  }
}

function shiftMiniCalMonth(uid, delta) {
  const pop = document.getElementById(`${uid}_pop`);
  if (!pop) return;
  const [y, m] = (pop.dataset.viewMonth || isoDateOffset(0).slice(0, 7)).split('-').map(Number);
  const d = new Date(Date.UTC(y, (m - 1) + delta, 1));
  const nextKey = `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, '0')}`;
  renderMiniCalendarContent(uid, nextKey);
}

function setDatePickerValue(uid, isoDate) {
  const inp = document.getElementById(uid);
  const lbl = document.getElementById(`${uid}_label`);
  if (!inp) return;
  inp.value = isoDate || '';
  if (lbl) {
    if (isoDate) {
      lbl.textContent = formatFriendlyDate(isoDate);
      lbl.classList.remove('muted');
    } else {
      lbl.textContent = inp.dataset.placeholder || 'Pick a date...';
      lbl.classList.add('muted');
    }
  }
}

function setDatePickerMin(uid, minIso) {
  const inp = document.getElementById(uid);
  if (!inp) return;
  inp.dataset.min = minIso || '';
  if (minIso && inp.value && inp.value < minIso) {
    setDatePickerValue(uid, minIso);
  }
}

function pickMiniCalDate(uid, isoDate) {
  setDatePickerValue(uid, isoDate);
  closeAllPickers();
  const inp = document.getElementById(uid);
  const cb = inp?.dataset?.onchange;
  if (cb && typeof window[cb] === 'function') {
    window[cb](isoDate);
  }
}

async function fetchVault() {
  const res = await api(`/api/vault?scope=${state.vaultScope}`);
  state.vaultCards = res.cards || [];
  state.vaultMeta = {
    count: res.count || 0,
    total_value_pence: res.total_value_pence || 0,
    sell_back_rate: res.sell_back_rate || 0.85,
  };
}

async function fetchAdminPacks() {
  const res = await api('/api/admin/packs');
  state.adminPacks = res.packs || [];
}

async function fetchHouseholdPlayerVault(userId = null) {
  const users = state.data?.users || [];
  if (!users.length) return;
  // Default to another player first (so you immediately see someone else's pulls!), or yourself if solo
  const me = activeUser();
  let targetId = userId;
  if (!targetId || !users.some(u => u.id === targetId)) {
    const other = users.find(u => u.id !== me?.id);
    targetId = other ? other.id : users[0].id;
  }
  state.householdVaultUserId = targetId;
  const res = await api(`/api/vault?scope=user&userId=${targetId}`);
  state.householdVaultCards = res.cards || [];
  state.householdVaultMeta = {
    count: res.count || 0,
    total_value_pence: res.total_value_pence || 0,
  };
}

async function fetchFilteredActivityLog() {
  const q = new URLSearchParams();
  if (state.logFilterUser !== 'all') q.set('userId', state.logFilterUser);
  if (state.logFilterCat !== 'all') q.set('category', state.logFilterCat);
  q.set('limit', '120');
  const res = await api(`/api/activity?${q.toString()}`);
  state.logItems = res.activity || [];
}

function isPackArenaEnabled() {
  return state.data?.pack_arena_enabled !== false;
}

async function togglePackArena(enabled) {
  try {
    await api('/api/settings', {
      method: 'PATCH',
      body: JSON.stringify({ pack_arena_enabled: Boolean(enabled) }),
    });
    if (!enabled && (state.tab === 'packs' || state.tab === 'vault')) {
      state.tab = 'quests';
    }
    if (!enabled && (state.adminSubTab === 'odds' || state.adminSubTab === 'packs')) {
      state.adminSubTab = 'accounts';
    }
    toast(
      enabled
        ? '🎴 Pack Arena & Card Vault enabled for this household!'
        : '🧹 Switched to Chores-Only Mode (Pack Arena & Card Vault hidden).',
      'gold'
    );
    await refreshAll();
  } catch (err) {
    toast(err.message, 'error');
  }
}

function renderHud() {
  const d = state.data;
  const u = activeUser();
  if (!d || !u) return;

  const shared = isHouseholdAccount();
  const packsOn = isPackArenaEnabled();
  const casinoOn = typeof isCasinoEnabled === 'function' ? isCasinoEnabled() : true;
  document.getElementById('household-subtitle').textContent = d.household_name;
  document.getElementById('account-avatar').textContent = u.avatar;
  const badgePrefix = u.equipped_badge_info ? `${u.equipped_badge_info.icon} ` : '';
  document.getElementById('account-name').textContent = `${badgePrefix}${u.name}`;
  const roleTag = document.getElementById('account-role-tag');
  if (u.is_admin) {
    roleTag.textContent = 'ADMIN';
    roleTag.classList.remove('hidden');
  } else if (shared) {
    roleTag.textContent = 'HOUSEHOLD';
    roleTag.classList.remove('hidden');
  } else {
    roleTag.classList.add('hidden');
  }
  document.getElementById('nav-admin-btn').classList.toggle('hidden', !u.is_admin);
  const adminSec = document.getElementById('nav-sec-admin');
  if (adminSec) adminSec.classList.toggle('hidden', !u.is_admin);
  const qaPetItem = document.getElementById('qa-pet-item');
  if (qaPetItem) qaPetItem.classList.toggle('hidden', d.pet_care_enabled === false);
  if (typeof applySavedSidebarState === 'function') applySavedSidebarState();

  document.querySelectorAll('.nav-btn[data-tab="packs"], .nav-btn[data-tab="vault"]').forEach(btn => {
    btn.classList.toggle('hidden', !packsOn);
  });
  document.querySelectorAll('.nav-btn[data-tab="casino"]').forEach(btn => {
    btn.classList.toggle('hidden', !casinoOn || shared);
  });
  const gamesSec = document.getElementById('nav-sec-games');
  if (gamesSec) gamesSec.classList.toggle('hidden', !packsOn && (!casinoOn || shared) && shared);
  if (!packsOn && (state.tab === 'packs' || state.tab === 'vault')) {
    state.tab = 'quests';
  }
  if ((!casinoOn || shared) && state.tab === 'casino') {
    state.tab = 'quests';
  }

  const coinsHud = document.querySelector('.hud-coins');
  const streakHud = document.querySelector('.hud-streak');
  const levelHud = document.querySelector('.hud-level');
  if (coinsHud) coinsHud.classList.toggle('hidden', shared);
  if (streakHud) streakHud.classList.toggle('hidden', shared);
  if (levelHud) levelHud.classList.toggle('hidden', shared);
  const pushTriggerBtn = document.getElementById('push-trigger-btn');
  if (pushTriggerBtn) pushTriggerBtn.classList.toggle('hidden', shared);
  const pushActiveDot = document.getElementById('push-active-dot');
  if (pushActiveDot) pushActiveDot.classList.toggle('hidden', !(Number(d.push_devices_count || 0) > 0));

  document.getElementById('hud-coins-val').textContent = gbp(u.coins_pence);
  const streakIcon = u.active_holiday ? ' ✈️' : u.day_off_active_today ? ' 🛡️' : '';
  document.getElementById('hud-streak-val').textContent = `${u.effective_streak}d${streakIcon}`;

  const perks = u.perks;
  const curBase = perks.current_level_xp;
  const nextReq = perks.next_level_xp;
  const pct = Math.max(0, Math.min(100, Math.round(((u.xp - curBase) / Math.max(1, nextReq - curBase)) * 100)));
  document.getElementById('hud-level-badge').textContent = `Lv ${u.level}`;
  document.getElementById('hud-xp-text').textContent = `${u.xp} / ${nextReq} XP`;
  document.getElementById('hud-xp-fill').style.width = `${pct}%`;

  const shopListBadge = document.getElementById('nav-shopping-badge');
  if (shopListBadge) {
    const sCnt = Number(d.shopping_shared_count || 0) + Number(d.shopping_private_count || 0);
    if (sCnt > 0) {
      shopListBadge.textContent = sCnt;
      shopListBadge.classList.remove('hidden');
    } else {
      shopListBadge.classList.add('hidden');
    }
  }

  const notesBadge = document.getElementById('nav-notes-badge');
  if (notesBadge) {
    const nCnt = Number(d.notes_shared_count || 0) + Number(d.notes_private_count || 0);
    if (nCnt > 0) {
      notesBadge.textContent = nCnt;
      notesBadge.classList.remove('hidden');
    } else {
      notesBadge.classList.add('hidden');
    }
  }

  const vaultBadge = document.getElementById('nav-vault-badge');
  if (!shared && u.vault_stats.card_count > 0) {
    vaultBadge.textContent = u.vault_stats.card_count;
    vaultBadge.classList.remove('hidden');
  } else {
    vaultBadge.classList.add('hidden');
  }

  const pendingRedemptions = (d.redemptions || []).filter(r => r.status === 'pending').length;
  const shopBadge = document.getElementById('nav-shop-badge');
  if (pendingRedemptions > 0 && u.is_admin) {
    shopBadge.textContent = pendingRedemptions;
    shopBadge.classList.remove('hidden');
  } else {
    shopBadge.classList.add('hidden');
  }

  const rewardDot = document.getElementById('nav-reward-dot');
  const hasDailyReady = !shared && (u.can_spin_today || u.can_claim_free_pack_today);
  rewardDot.classList.toggle('hidden', !hasDailyReady);

  // Keep mobile side-drawer user card & notification dot in sync
  const menuDot = document.getElementById('mobile-menu-dot');
  if (menuDot) menuDot.classList.toggle('hidden', !(hasDailyReady || (pendingRedemptions > 0 && u.is_admin)));
  const dName = document.getElementById('drawer-user-name');
  if (dName) dName.textContent = shared ? `${u.avatar} ${u.name} • Shared Login` : `${u.avatar} ${u.name} • 🔥 ${u.effective_streak}d`;
  const dLvl = document.getElementById('drawer-level-badge');
  if (dLvl) dLvl.textContent = shared ? 'HOUSEHOLD' : `Lv ${u.level}`;
  const dXpFill = document.getElementById('drawer-xp-fill');
  if (dXpFill) dXpFill.style.width = `${pct}%`;
  const dXpText = document.getElementById('drawer-xp-text');
  if (dXpText) dXpText.textContent = `${u.xp} / ${nextReq} XP`;
  if (typeof updateNavVersionPill === 'function') updateNavVersionPill();
  document.querySelectorAll('.nav-btn').forEach(b => {
    b.classList.toggle('active', b.dataset.tab === state.tab);
  });
}

function toggleMobileNav() {
  const rail = document.getElementById('nav-rail');
  const backdrop = document.getElementById('nav-backdrop');
  if (!rail || !backdrop) return;
  const open = rail.classList.toggle('open');
  backdrop.classList.toggle('hidden', !open);
}

function closeMobileNav() {
  const rail = document.getElementById('nav-rail');
  const backdrop = document.getElementById('nav-backdrop');
  if (rail) rail.classList.remove('open');
  if (backdrop) backdrop.classList.add('hidden');
}

async function switchTab(tab) {
  if (tab === 'admin' && !isAdmin()) return;
  closeMobileNav();
  if (state.tab === 'packs' && tab !== 'packs') cleanupSelectorDrag();
  if (state.tab === 'casino' && tab !== 'casino' && typeof stopCasinoAnimations === 'function') {
    stopCasinoAnimations();
  }
  state.tab = tab;
  document.querySelectorAll('.nav-btn').forEach(b => {
    b.classList.toggle('active', b.dataset.tab === tab);
  });
  document.querySelectorAll('#mobile-bottom-dock .dock-btn').forEach(b => {
    b.classList.toggle('active', b.dataset.dock === tab);
  });
  if (tab === 'overview' && typeof fetchOverview === 'function') await fetchOverview();
  if (tab === 'calendar') await fetchCalendar(state.calendarMonth);
  if (tab === 'shopping') await Promise.all([fetchShopping(), fetchShoppingStaples()]);
  if (tab === 'meals') {
    await fetchMeals(state.mealsWeekStart);
    if (typeof hubState !== 'undefined' && hubState.mealsSubTab === 'pantry' && typeof fetchPantry === 'function') await fetchPantry();
  }
  if (tab === 'notes' && typeof fetchNotes === 'function') await fetchNotes();
  if (tab === 'homehub' && typeof fetchHubSubTab === 'function') await fetchHubSubTab(hubState.subTab);
  if (tab === 'casino' && typeof fetchCasinoState === 'function') await fetchCasinoState();
  if (tab === 'packs') {
    const packs = state.data?.packs || [];
    if (!state.selectedPackId && packs.length) state.selectedPackId = packs[0].id;
    if (state.selectedPackId) await fetchPackPreview(state.selectedPackId);
  }
  if (tab === 'vault') {
    if (state.vaultSubTab === 'pulldex') await fetchPulldex(state.pulldexSetId);
    else if (state.vaultSubTab === 'trades') await fetchTrades();
    else await fetchVault();
  }
  if (tab === 'household') {
    await Promise.all([
      fetchHouseholdPlayerVault(state.householdVaultUserId),
      fetchFilteredActivityLog(),
    ]);
  }
  if (tab === 'admin' && isAdmin()) await fetchAdminPacks();
  renderCurrentTab();
  window.scrollTo({ top: 0, behavior: 'smooth' });
}

function renderSharedPersonalTabNotice(featureName) {
  return `
    <div class="promo-banner" style="margin-bottom:16px;border-color:rgba(56,189,248,0.45);background:linear-gradient(135deg,rgba(14,165,233,0.14),rgba(139,92,246,0.12));">
      <div>
        <div style="font-weight:800;">🏠 Shared Household Login Active</div>
        <div class="muted-xs">Sign into your personal account to ${esc(featureName)} with your own coins &amp; Vault!</div>
      </div>
      <button class="btn btn-primary btn-sm" onclick="logout()">Switch to Personal Account</button>
    </div>`;
}

function renderCurrentTab() {
  const main = document.getElementById('main-content');
  if (!state.data) return;
  const shared = isHouseholdAccount();
  if (state.tab === 'overview') main.innerHTML = typeof renderOverviewView === 'function' ? renderOverviewView() : renderQuestsView();
  else if (state.tab === 'quests') main.innerHTML = renderQuestsView();
  else if (state.tab === 'calendar') main.innerHTML = renderCalendarView();
  else if (state.tab === 'shopping') main.innerHTML = renderShoppingView();
  else if (state.tab === 'meals') main.innerHTML = renderMealsView();
  else if (state.tab === 'notes') main.innerHTML = typeof renderNotesView === 'function' ? renderNotesView() : '';
  else if (state.tab === 'homehub') main.innerHTML = typeof renderHomeHubView === 'function' ? renderHomeHubView() : '';
  else if (state.tab === 'packs') main.innerHTML = (shared ? renderSharedPersonalTabNotice('open Pokémon packs') : '') + renderPacksView();
  else if (state.tab === 'casino') main.innerHTML = (shared ? renderSharedPersonalTabNotice('play the Casino') : '') + (typeof renderCasinoView === 'function' ? renderCasinoView() : '');
  else if (state.tab === 'shop') main.innerHTML = (shared ? renderSharedPersonalTabNotice('redeem real-life rewards') : '') + renderShopView();
  else if (state.tab === 'vault') main.innerHTML = (shared ? renderSharedPersonalTabNotice('manage your personal Card Vault') : '') + renderVaultView();
  else if (state.tab === 'rewards') main.innerHTML = (shared ? renderSharedPersonalTabNotice('spin your Daily Wheel & claim free packs') : '') + renderRewardsView();
  else if (state.tab === 'household') main.innerHTML = renderHouseholdView();
  else if (state.tab === 'admin' && isAdmin()) main.innerHTML = renderAdminView();
}

// ============================================================================
// TAB 1: QUESTS & CHORES (DESKTOP: FOCUS QUEUE | MOBILE: SMART ACCORDIONS)
// ============================================================================
function getActiveQuestsLayoutMode() {
  if (state.questsViewOverride === 'focus' || state.questsViewOverride === 'accordion') {
    return state.questsViewOverride;
  }
  return window.innerWidth <= 768 ? 'accordion' : 'focus';
}

function setQuestsLayoutMode(mode) {
  state.questsViewOverride = mode;
  state.questsManageMenuOpen = false;
  renderCurrentTab();
}

function setQuestsFocusFilter(filterKey) {
  state.questsFocusFilter = filterKey;
  state.questsManageMenuOpen = false;
  renderCurrentTab();
}

function toggleQuestsCoopDrawer() {
  state.questsCoopExpanded = !state.questsCoopExpanded;
  renderCurrentTab();
}

function toggleQuestsManageMenu(e) {
  if (e) e.stopPropagation();
  state.questsManageMenuOpen = !state.questsManageMenuOpen;
  renderCurrentTab();
}

function ensureQuestsExpandedRooms(rooms) {
  if (state.questsExpandedRooms instanceof Set) return state.questsExpandedRooms;
  const set = new Set();
  for (const r of rooms || []) {
    const hasDue = (r.chores || []).some(c => (c.health?.hp ?? 100) <= 50);
    if (hasDue) set.add(Number(r.id));
  }
  if (set.size === 0 && rooms && rooms.length) {
    set.add(Number(rooms[0].id));
  }
  state.questsExpandedRooms = set;
  return set;
}

function toggleRoomAccordion(roomId) {
  const set = ensureQuestsExpandedRooms(state.data?.rooms || []);
  const id = Number(roomId);
  if (set.has(id)) set.delete(id);
  else set.add(id);
  renderCurrentTab();
}

function setAllRoomAccordions(expand) {
  const rooms = state.data?.rooms || [];
  if (expand) {
    state.questsExpandedRooms = new Set(rooms.map(r => Number(r.id)));
  } else {
    state.questsExpandedRooms = new Set();
  }
  renderCurrentTab();
}

function toggleQuestsAccordionSection() {
  state.questsQuestsOpen = !state.questsQuestsOpen;
  renderCurrentTab();
}

// Re-render automatically if crossing the 768px desktop/mobile threshold on Quests tab
let _lastQuestsMobileFlag = window.innerWidth <= 768;
window.addEventListener('resize', () => {
  const nowMobile = window.innerWidth <= 768;
  if (nowMobile !== _lastQuestsMobileFlag) {
    _lastQuestsMobileFlag = nowMobile;
    if (state.tab === 'quests' && !state.questsViewOverride && state.data) {
      renderCurrentTab();
    }
  }
});

document.addEventListener('click', () => {
  if (state.questsManageMenuOpen) {
    state.questsManageMenuOpen = false;
    if (state.tab === 'quests') renderCurrentTab();
  }
});

function renderQuestsView() {
  const d = state.data;
  const u = activeUser();
  const rooms = d.rooms || [];
  const allChores = [];
  for (const r of rooms) {
    for (const ch of (r.chores || [])) {
      allChores.push({ ...ch, _room: r });
    }
  }
  const totalChores = allChores.length;
  const criticalChores = allChores.filter(c => (c.health?.hp ?? 100) <= 25).length;
  const dueSoonChores = allChores.filter(c => (c.health?.hp ?? 100) <= 50).sort((a, b) => (a.health?.hp ?? 100) - (b.health?.hp ?? 100));
  const avgHouseHp = rooms.length
    ? Math.round(rooms.reduce((s, r) => s + r.avg_hp, 0) / rooms.length)
    : 100;

  const sharedMode = isHouseholdAccount();
  const playersList = realPlayers();
  const hasOtherPlayers = sharedMode ? playersList.length >= 2 : playersList.some(usr => usr.id !== u.id);
  const layoutMode = getActiveQuestsLayoutMode();

  // Only show truly critical/blocking banners at top (Holiday, Day Off, Shared Mode, Password);
  // Daily Wheel & Free Pack live cleanly inside the compact status strip!
  const activeHol = d.active_household_holiday || u.active_holiday;
  let banners = '';
  if (sharedMode || activeHol || u.day_off_active_today || u.must_change_password) {
    banners = `<div class="banner-strip">`;
    if (sharedMode) {
      banners += `
        <div class="promo-banner" style="border-color:rgba(56,189,248,0.45);background:linear-gradient(135deg,rgba(14,165,233,0.14),rgba(139,92,246,0.12));">
          <div>
            <div style="font-weight:800;">🏠 Shared Household Mode</div>
            <div class="muted-xs">Tap <strong>✓ Done</strong> on any task to assign who completed it, or <strong>🤝 Split All</strong> to auto-split evenly across the whole household!</div>
          </div>
          <button class="btn btn-sm" onclick="logout()">Switch Account</button>
        </div>`;
    }
    if (activeHol) {
      const isWholeHouse = activeHol.scope === 'household';
      banners += `
        <div class="holiday-banner">
          <div>
            <div style="font-weight:800;">${esc(activeHol.icon || '✈️')} Holiday Mode Active: ${esc(activeHol.title)}</div>
            <div class="muted-xs" style="margin-top:2px;">
              ${
                isWholeHouse
                  ? `Whole household paused until <strong>${esc(formatFriendlyDate(activeHol.end_date))}</strong> — chore HP decay, recurring resets, streaks &amp; Monthly Co-Op Goals are frozen!`
                  : `Personal away mode active until <strong>${esc(formatFriendlyDate(activeHol.end_date))}</strong> — your ${u.effective_streak}d chore streak is protected!`
              }
            </div>
          </div>
          <div style="display:flex;gap:6px;flex-wrap:wrap;">
            <button class="btn btn-sm" onclick="endHolidayEarly(${activeHol.id})">🏠 Welcome Back (End Early)</button>
            <button class="btn btn-xs" onclick="switchTab('calendar')">📅 Calendar</button>
          </div>
        </div>`;
    } else if (u.day_off_active_today) {
      banners += `
        <div class="dayoff-shield-banner">
          <div>
            <div style="font-weight:800;">🛡️ Day Off Pass Active Today!</div>
            <div class="muted-xs">Relax! Your ${u.effective_streak}d chore streak and active Monthly Co-Op Goals are protected today.</div>
          </div>
          <button class="btn btn-sm" onclick="switchTab('calendar')">📅 Calendar</button>
        </div>`;
    }
    if (u.must_change_password) {
      banners += `
        <div class="promo-banner" style="border-color:rgba(239,68,68,0.5);background:rgba(239,68,68,0.12);">
          <div>
            <div style="font-weight:800;">🔐 Change Your Starter Password</div>
            <div class="muted-xs">You're signed in with a temporary password — set your own personal password now.</div>
          </div>
          <button class="btn btn-sm" onclick="openAccountModal()">Update Password</button>
        </div>`;
    }
    banners += `</div>`;
  }

  // Status bar metrics (keeping the user's colored HP & Critical bars, made sleek & single-strip!)
  const cleanStatus = avgHouseHp <= 35 ? 'critical' : avgHouseHp <= 65 ? 'warning' : 'healthy';
  const cleanColor = cleanStatus === 'critical' ? 'var(--text-red)' : cleanStatus === 'warning' ? 'var(--text-gold)' : 'var(--text-green)';
  const cleanBarWidth = avgHouseHp > 0 ? Math.max(6, Math.min(100, avgHouseHp)) : 0;

  const criticalPct = totalChores > 0 ? Math.round((criticalChores / totalChores) * 100) : 0;
  const critStatus = criticalChores === 0 || criticalPct <= 15 ? 'healthy' : criticalPct <= 40 ? 'warning' : 'critical';
  const critColor = critStatus === 'critical' ? 'var(--text-red)' : critStatus === 'warning' ? 'var(--text-gold)' : 'var(--text-green)';
  const critBarWidth = criticalChores === 0 ? 10 : Math.min(100, Math.max(18, criticalPct));

  // Monthly Co-Op Goals summary pill + collapsible drawer
  const mg = d.monthly_goals;
  const mgGoals = mg?.goals || [];
  const mgClaimable = mgGoals.filter(g => g.can_claim).length;
  const mgAtRisk = mgGoals.filter(g => g.status === 'active' && g.at_risk_warning).length;
  const mgBroken = mgGoals.filter(g => g.status === 'failed').length;
  const showCoopDrawer = state.questsCoopExpanded || mgClaimable > 0;

  const coopPillLabel = mgClaimable > 0
    ? `🎁 ${mgClaimable} Co-Op Reward Ready!`
    : mgAtRisk > 0
    ? `🤝 Co-Op Goals (${mgGoals.length}) • ⚠ ${mgAtRisk} at risk`
    : mgBroken > 0
    ? `🤝 Co-Op Goals (${mgGoals.length}) • ${mgBroken} broken`
    : `🤝 Co-Op Goals (${mgGoals.length})`;

  // Compact perk chips (replaces 2 giant banners!)
  const perkChips = [];
  const mascot = d.mascot;
  const trail = d.quest_trail;
  if (mascot && trail) {
    const rollReady = !sharedMode && trail.can_roll_now;
    const lapNum = Number(trail.current_lap || 1);
    perkChips.push(
      `<button class="btn ${rollReady ? 'btn-gold' : ''} btn-xs" onclick="switchTab('rewards')" title="${esc(mascot.name)} (${esc(mascot.stage_name)}) • ${esc(trail.theme_name)} • Step ${trail.current_space} (Lap ${lapNum})">${esc(mascot.stage_icon)} ${rollReady ? `🎲 Roll (${trail.rolls_banked})` : `Step ${trail.current_space}`}</button>`
    );
  }
  if (Number(d.pending_approvals_count || 0) > 0) {
    perkChips.push(
      `<button class="btn btn-gold btn-xs" onclick="featuresState.householdSubTab='approvals';switchTab('household')" title="View Strict Mode Chore Approvals">🛡️ ${d.pending_approvals_count} Pending</button>`
    );
  }
  perkChips.push(`<button class="btn btn-xs" onclick="openSpeedCleanModal()" title="Launch a 15-Minute Speed Clean Blitz of your most urgent chores">⏱️ 15m Blitz</button>`);
  if (!sharedMode && u.can_spin_today) {
    perkChips.push(`<button class="btn btn-gold btn-xs" onclick="switchTab('rewards')" title="Spin your Daily Prize Wheel">🎡 Spin Ready</button>`);
  }
  if (!sharedMode && u.can_claim_free_pack_today) {
    perkChips.push(`<button class="btn btn-primary btn-xs" onclick="switchTab('rewards')" title="Claim your daily free Pokémon pack">🎁 Free Pack</button>`);
  }

  // Manage / Add dropdown (replaces 4 separate buttons!)
  const manageMenuHtml = isAdmin()
    ? `
      <div class="q-manage-wrap" onclick="event.stopPropagation()">
        <button type="button" class="btn btn-primary btn-sm" onclick="toggleQuestsManageMenu(event)">+ Add / Manage ▾</button>
        ${
          state.questsManageMenuOpen
            ? `<div class="q-manage-menu">
                 <button type="button" onclick="state.questsManageMenuOpen=false; openAddChoreModal()">🧹 + Add Chore</button>
                 <button type="button" onclick="state.questsManageMenuOpen=false; openAddTodoModal()">📋 + Add To-Do / Quest</button>
                 <button type="button" onclick="state.questsManageMenuOpen=false; openAddRoomModal()">🏠 + Add Room</button>
                 <button type="button" onclick="state.questsManageMenuOpen=false; openHolidayModal()">✈️ Holiday / Away Mode</button>
               </div>`
            : ''
        }
      </div>`
    : `<button class="btn btn-sm" onclick="openHolidayModal()">✈️ Holiday</button>`;

  const statusStripHtml = `
    <div class="q-status-strip">
      <div class="q-status-top">
        <div class="q-status-metrics">
          <div class="q-mini-stat">
            <div class="q-mini-stat-row">
              <span class="muted-xs">🏠 Cleanliness</span>
              <strong class="mono" style="color:${cleanColor};">${avgHouseHp}%</strong>
            </div>
            <div class="hp-bar-track" style="height:6px;width:110px;">
              <div class="hp-bar-fill fill-${cleanStatus}" style="width:${cleanBarWidth}%"></div>
            </div>
          </div>

          <div class="q-mini-stat">
            <div class="q-mini-stat-row">
              <span class="muted-xs">🔴 Critical</span>
              <strong class="mono" style="color:${critColor};">${criticalChores}/${totalChores}</strong>
            </div>
            <div class="hp-bar-track" style="height:6px;width:96px;">
              <div class="hp-bar-fill fill-${critStatus}" style="width:${critBarWidth}%"></div>
            </div>
          </div>

          ${
            sharedMode
              ? `<span class="q-stat-pill">👥 <strong>${playersList.length}</strong> players</span>`
              : `<span class="q-stat-pill">🔥 <strong>${u.streak_multiplier}x</strong> <span class="muted-xs">(${u.effective_streak}d${u.streak_protected ? ' 🛡️' : ''})</span></span>`
          }

          ${
            mgGoals.length
              ? `<button type="button" class="btn btn-xs ${mgClaimable > 0 ? 'btn-gold' : ''}" onclick="toggleQuestsCoopDrawer()">
                   ${coopPillLabel} ${showCoopDrawer ? '▴' : '▾'}
                 </button>`
              : ''
          }
        </div>

        <div class="q-status-actions">
          ${perkChips.join('')}
          <div class="q-mode-toggle" title="Auto-switches to Focus Queue on desktop and Smart Accordions on mobile">
            <button type="button" class="${layoutMode === 'focus' ? 'active' : ''}" onclick="setQuestsLayoutMode('focus')" title="Focus Queue View">🎯</button>
            <button type="button" class="${layoutMode === 'accordion' ? 'active' : ''}" onclick="setQuestsLayoutMode('accordion')" title="Smart Room Accordions">🗂️</button>
          </div>
          ${manageMenuHtml}
        </div>
      </div>

      ${showCoopDrawer && mgGoals.length ? `<div class="q-coop-drawer">${renderMonthlyGoalsSection(false, { compact: true })}</div>` : ''}
    </div>
  `;

  // Reusable clean chore row renderer (airy, spacious, zero nested clutter!)
  const spotlight = d.spotlight || null;
  const renderCleanChoreRow = (ch, room, showRoomTag = false) => {
    const h = ch.health || { hp: 100, paused: false, rescue_bonus: false };
    const statusClass = h.hp <= 25 ? 'critical' : h.hp <= 60 ? 'warning' : 'healthy';
    const hpColor = statusClass === 'critical' ? 'var(--text-red)' : statusClass === 'warning' ? 'var(--text-gold)' : 'var(--text-green)';
    const isSpotlight = Boolean(spotlight && !spotlight.claimed && Number(spotlight.chore_id) === Number(ch.id));
    const schedLabel = h.schedule_label || formatIntervalLabel(ch.interval_hours);
    return `
      <div class="q-task-row status-${statusClass}">
        <div class="q-task-main">
          <div class="q-task-kicker">
            ${showRoomTag ? `<span class="q-room-chip">${esc(room.icon)} ${esc(room.name)}</span>` : ''}
            ${showRoomTag && room.zone ? `<span class="zone-tag">${esc(room.zone)}</span>` : ''}
            <span class="muted-xs">${esc(schedLabel)}</span>
            ${isSpotlight ? `<span class="spotlight-chip">🎯 Spotlight +25p</span>` : ''}
            ${Number(ch.require_approval) === 1 ? `<span class="zone-tag">🛡️ Approval</span>` : ''}
            ${h.paused ? `<span class="holiday-pill">✈️ Paused</span>` : ''}
            ${!h.paused && h.rescue_bonus ? `<span class="rescue-chip">🛡️ +15% Rescue</span>` : ''}
            ${ch.assigned_to_name ? `<span class="muted-xs">• 👤 ${esc(ch.assigned_to_name)}</span>` : ''}
            ${ch.completed_by_name ? `<span class="muted-xs">• Last: ${esc(ch.completed_by_name)}</span>` : ''}
          </div>
          <div class="q-task-title">${esc(ch.title)}</div>
          ${ch.description ? `<div class="q-task-desc">${esc(ch.description)}</div>` : ''}
          <div class="q-task-hp-row">
            <div class="hp-bar-track" style="height:7px;flex:1;max-width:260px;">
              <div class="hp-bar-fill fill-${statusClass}" style="width:${h.hp}%"></div>
            </div>
            <span class="mono" style="font-size:0.74rem;font-weight:800;color:${hpColor};">${h.hp}%</span>
          </div>
        </div>
        <div class="q-task-actions">
          <div class="q-task-rewards">
            <span class="reward-chip mono">+${gbp(ch.reward_pence)}</span>
            <span class="xp-chip mono">+${ch.xp_reward} XP</span>
          </div>
          <div style="display:flex;gap:6px;align-items:center;">
            <button class="btn btn-green btn-sm" onclick="completeChore(${ch.id})">✓ Done</button>
            ${
              hasOtherPlayers
                ? `<button class="btn btn-xs" title="${sharedMode ? 'Auto-split evenly across the household' : 'Split 50/50 with partner'}" onclick="openSplitChoreModal(${ch.id})">${sharedMode ? '🤝 Split All' : '🤝'}</button>`
                : ''
            }
            ${
              isAdmin()
                ? `<button class="btn btn-xs" title="Edit chore" onclick="openEditChoreModal(${ch.id})">✏️</button>`
                : ''
            }
          </div>
        </div>
      </div>`;
  };

  // Reusable clean To-Do / Recurring Quest row renderer
  const pendingTodos = (d.todos || []).filter(t => !t.completed_at);
  const completedTodos = (d.todos || []).filter(t => Boolean(t.completed_at));
  const renderCleanTodoRow = (td) => {
    const isDone = Boolean(td.completed_at);
    return `
      <div class="q-task-row ${isDone ? 'is-done' : ''}">
        <div class="q-task-main">
          <div class="q-task-kicker">
            <span class="tag-pill tag-${td.category}">${esc(formatQuestCategoryLabel(td.category))}</span>
            ${td.due_date ? `<span class="muted-xs">📅 ${esc(td.due_date)}</span>` : ''}
          </div>
          <div class="q-task-title" style="${isDone ? 'text-decoration:line-through;' : ''}">${esc(td.title)}</div>
          ${td.notes ? `<div class="q-task-desc">${esc(td.notes)}</div>` : ''}
        </div>
        <div class="q-task-actions">
          <div class="q-task-rewards">
            <span class="reward-chip mono">+${gbp(td.reward_pence)}</span>
            <span class="xp-chip mono">+${td.xp_reward} XP</span>
          </div>
          <div style="display:flex;gap:6px;align-items:center;">
            ${
              isDone
                ? `<span class="muted-xs">✓ ${esc(td.completed_by_name || 'Done')}</span>`
                : `<button class="btn btn-primary btn-sm" onclick="completeTodo(${td.id})">Complete</button>`
            }
            ${
              isAdmin()
                ? `<button class="btn btn-xs" onclick="openEditTodoModal(${td.id})" title="Edit quest">✏️</button>
                   <button class="btn btn-xs" onclick="deleteTodo(${td.id})" title="Delete quest">✕</button>`
                : ''
            }
          </div>
        </div>
      </div>`;
  };

  let bodyContent = '';

  if (layoutMode === 'focus') {
    // ================= DESKTOP DEFAULT: 🎯 FOCUS QUEUE =================
    const curFilter = state.questsFocusFilter || 'urgent';
    const focusPills = [
      { key: 'urgent', label: `🔥 Due Soon (${dueSoonChores.length})`, urgent: dueSoonChores.length > 0 },
      { key: 'all', label: `🏠 All Chores (${totalChores})` },
      ...rooms.map(r => ({
        key: `room:${r.id}`,
        label: `${r.icon} ${r.name} ${r.avg_hp}%`,
        roomId: r.id,
        status: r.avg_hp <= 25 ? 'critical' : r.avg_hp <= 60 ? 'warning' : 'healthy',
      })),
      { key: 'quests', label: `📋 Quests (${pendingTodos.length})` },
    ];

    let queueHtml = '';
    if (curFilter === 'quests') {
      const sortedTodos = [...pendingTodos, ...completedTodos];
      queueHtml = sortedTodos.length
        ? `<div class="q-focus-list">${sortedTodos.map(renderCleanTodoRow).join('')}</div>`
        : `<div class="card muted" style="text-align:center;padding:34px;">No quests or to-dos right now!</div>`;
    } else if (curFilter.startsWith('room:')) {
      const rid = Number(curFilter.slice(5));
      const room = rooms.find(r => Number(r.id) === rid);
      if (room) {
        const roomStatus = room.avg_hp <= 25 ? 'critical' : room.avg_hp <= 60 ? 'warning' : 'healthy';
        const roomHead = `
          <div class="q-focus-room-bar">
            <div style="display:flex;align-items:center;gap:10px;">
              <span style="font-size:1.45rem;">${esc(room.icon)}</span>
              <div>
                <div style="font-family:'Space Grotesk',sans-serif;font-weight:800;font-size:1.08rem;">${esc(room.name)} ${room.zone ? `<span class="zone-tag" style="vertical-align:middle;margin-left:4px;">${esc(room.zone)}</span>` : ''}</div>
                <div class="muted-xs">${room.chores.length} task${room.chores.length === 1 ? '' : 's'} • Room Health: <strong class="mono">${room.avg_hp}% HP</strong></div>
              </div>
            </div>
            <div style="display:flex;align-items:center;gap:8px;flex-wrap:wrap;">
              <div class="hp-bar-track" style="height:8px;width:130px;">
                <div class="hp-bar-fill fill-${roomStatus}" style="width:${Math.max(4, room.avg_hp)}%"></div>
              </div>
              ${
                isAdmin()
                  ? `<button class="btn btn-xs" onclick="openEditRoomModal(${room.id})">✏️ Edit Room</button>
                     <button class="btn btn-xs" onclick="openAddChoreModal(${room.id})">+ Add Chore</button>`
                  : ''
              }
            </div>
          </div>`;
        const sorted = [...(room.chores || [])].sort((a, b) => (a.health?.hp ?? 100) - (b.health?.hp ?? 100));
        queueHtml = `
          ${roomHead}
          ${
            sorted.length
              ? `<div class="q-focus-list">${sorted.map(ch => renderCleanChoreRow(ch, room, false)).join('')}</div>`
              : `<div class="card muted" style="text-align:center;padding:30px;">No chores in ${esc(room.name)} yet.</div>`
          }`;
      }
    } else if (curFilter === 'all') {
      const sorted = [...allChores].sort((a, b) => (a.health?.hp ?? 100) - (b.health?.hp ?? 100));
      queueHtml = sorted.length
        ? `<div class="q-focus-list">${sorted.map(ch => renderCleanChoreRow(ch, ch._room, true)).join('')}</div>`
        : `<div class="card muted" style="text-align:center;padding:34px;">No chores added yet.</div>`;
    } else {
      // 'urgent' — Due Soon (<= 50% HP) + Pending Quests quick teaser if spotless
      if (dueSoonChores.length) {
        queueHtml = `<div class="q-focus-list">${dueSoonChores.map(ch => renderCleanChoreRow(ch, ch._room, true)).join('')}</div>`;
      } else {
        queueHtml = `
          <div class="card" style="text-align:center;padding:36px 20px;">
            <div style="font-size:2.2rem;margin-bottom:6px;">✨</div>
            <div style="font-family:'Space Grotesk',sans-serif;font-weight:800;font-size:1.12rem;">House is Sparkling Clean!</div>
            <p class="muted-xs" style="margin:6px auto 14px;max-width:380px;">No chores are below 50% HP right now. Pick any room above to tidy early, or check your recurring quests.</p>
            <div style="display:flex;gap:8px;justify-content:center;flex-wrap:wrap;">
              <button class="btn btn-primary btn-sm" onclick="setQuestsFocusFilter('all')">🏠 View All Chores (${totalChores})</button>
              ${pendingTodos.length ? `<button class="btn btn-sm" onclick="setQuestsFocusFilter('quests')">📋 View Pending Quests (${pendingTodos.length})</button>` : ''}
            </div>
          </div>`;
      }
    }

    bodyContent = `
      <div class="q-focus-pills">
        ${focusPills
          .map(
            p => `
          <button type="button"
                  class="q-pill ${curFilter === p.key ? 'active' : ''}"
                  onclick="setQuestsFocusFilter('${esc(p.key)}')">
            ${p.status ? `<span class="q-pill-dot is-${p.status}"></span>` : ''}
            <span>${esc(p.label)}</span>
          </button>`
          )
          .join('')}
      </div>
      ${queueHtml}
    `;
  } else {
    // ================= MOBILE DEFAULT: 🗂️ SMART ROOM ACCORDIONS =================
    const expanded = ensureQuestsExpandedRooms(rooms);
    const accordionsHtml = rooms
      .map(room => {
        const isOpen = expanded.has(Number(room.id));
        const roomStatus = room.avg_hp <= 25 ? 'critical' : room.avg_hp <= 60 ? 'warning' : 'healthy';
        const hpClass = `hp-${roomStatus}`;
        const urgentCnt = (room.chores || []).filter(c => (c.health?.hp ?? 100) <= 25).length;
        const dueCnt = (room.chores || []).filter(c => (c.health?.hp ?? 100) <= 50).length;
        const sortedChores = [...(room.chores || [])].sort((a, b) => (a.health?.hp ?? 100) - (b.health?.hp ?? 100));

        return `
          <section class="q-acc-card room-${roomStatus} ${isOpen ? 'is-open' : ''}">
            <div class="q-acc-head" onclick="toggleRoomAccordion(${room.id})">
              <div class="q-acc-left">
                <div class="room-icon" style="width:36px;height:36px;font-size:1.2rem;">${esc(room.icon)}</div>
                <div style="min-width:0;">
                  <div class="q-acc-title">${esc(room.name)}</div>
                  <div class="muted-xs">
                    ${
                      urgentCnt > 0
                        ? `<span style="color:var(--text-red);font-weight:800;">🔴 ${urgentCnt} urgent</span> • ${room.chores.length} tasks`
                        : dueCnt > 0
                        ? `<span style="color:var(--text-gold);font-weight:700;">🟠 ${dueCnt} due soon</span> • ${room.chores.length} tasks`
                        : `${room.chores.length} task${room.chores.length === 1 ? '' : 's'} • looking good`
                    }
                  </div>
                </div>
              </div>
              <div class="q-acc-right">
                <span class="room-hp-pill ${hpClass} mono">${room.avg_hp}%</span>
                <span class="q-acc-caret">${isOpen ? '▴' : '▾'}</span>
              </div>
            </div>
            <div class="q-acc-hp-strip">
              <div class="hp-bar-track" style="height:5px;border-radius:0;">
                <div class="hp-bar-fill fill-${roomStatus}" style="width:${Math.max(4, room.avg_hp)}%;border-radius:0;"></div>
              </div>
            </div>
            ${
              isOpen
                ? `<div class="q-acc-body">
                     ${
                       isAdmin()
                         ? `<div class="q-acc-admin-bar">
                              <button class="btn btn-xs" onclick="event.stopPropagation(); openEditRoomModal(${room.id})">✏️ Edit Room</button>
                              <button class="btn btn-xs" onclick="event.stopPropagation(); openAddChoreModal(${room.id})">+ Add Chore</button>
                            </div>`
                         : ''
                     }
                     ${
                       sortedChores.length
                         ? `<div class="q-acc-list">${sortedChores.map(ch => renderCleanChoreRow(ch, room, false)).join('')}</div>`
                         : `<div class="muted-xs" style="padding:14px;text-align:center;">No chores in this room yet.</div>`
                     }
                   </div>`
                : ''
            }
          </section>`;
      })
      .join('');

    const questsOpen = Boolean(state.questsQuestsOpen);
    const sortedTodos = [...pendingTodos, ...completedTodos];
    const questsAccordionHtml = `
      <section class="q-acc-card ${questsOpen ? 'is-open' : ''}" style="margin-top:12px;">
        <div class="q-acc-head" onclick="toggleQuestsAccordionSection()">
          <div class="q-acc-left">
            <div class="room-icon" style="width:36px;height:36px;font-size:1.15rem;">📋</div>
            <div>
              <div class="q-acc-title">To-Dos &amp; Recurring Quests</div>
              <div class="muted-xs">${pendingTodos.length} pending${completedTodos.length ? ` • ${completedTodos.length} done` : ''}</div>
            </div>
          </div>
          <div class="q-acc-right">
            <span class="q-acc-caret">${questsOpen ? '▴' : '▾'}</span>
          </div>
        </div>
        ${
          questsOpen
            ? `<div class="q-acc-body">
                 ${isAdmin() ? `<div class="q-acc-admin-bar"><button class="btn btn-xs" onclick="event.stopPropagation(); openAddTodoModal()">+ New Quest</button></div>` : ''}
                 ${
                   sortedTodos.length
                     ? `<div class="q-acc-list">${sortedTodos.map(renderCleanTodoRow).join('')}</div>`
                     : `<div class="muted-xs" style="padding:14px;text-align:center;">No quests or to-dos yet.</div>`
                 }
               </div>`
            : ''
        }
      </section>`;

    bodyContent = `
      <div style="display:flex;justify-content:space-between;align-items:center;gap:8px;margin-bottom:10px;">
        <span class="muted-xs" style="font-weight:700;">Rooms with urgent chores expand automatically</span>
        <div style="display:flex;gap:6px;">
          <button class="btn btn-xs" onclick="setAllRoomAccordions(true)">Expand All</button>
          <button class="btn btn-xs" onclick="setAllRoomAccordions(false)">Collapse All</button>
        </div>
      </div>
      <div class="q-acc-stack">${accordionsHtml}</div>
      ${questsAccordionHtml}
    `;
  }

  return `
    ${banners}
    ${statusStripHtml}
    ${bodyContent}
  `;
}

// ============================================================================
// TAB 1B: MONTHLY CALENDAR (CHORE DUE / EXPIRE, SCHEDULED REWARDS & PASSES)
// ============================================================================
async function shiftCalendarMonth(delta) {
  const [y, m] = (state.calendarMonth || new Date().toISOString().slice(0, 7)).split('-').map(Number);
  const d = new Date(Date.UTC(y, (m - 1) + delta, 1));
  const nextKey = `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, '0')}`;
  await fetchCalendar(nextKey);
  renderCurrentTab();
}

async function goToCalendarToday() {
  const today = isoDateOffset(0);
  state.calendarSelectedDate = today;
  await fetchCalendar(today.slice(0, 7));
  renderCurrentTab();
}

async function selectCalendarDay(dateStr) {
  state.calendarSelectedDate = dateStr;
  const targetMonth = String(dateStr || '').slice(0, 7);
  if (targetMonth && targetMonth !== state.calendarMonth) {
    await fetchCalendar(targetMonth);
  }
  renderCurrentTab();
  const agenda = document.getElementById('cal-day-agenda');
  if (agenda && window.innerWidth <= 720) {
    agenda.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
  }
}

function setCalendarFilter(filter) {
  state.calendarFilter = filter;
  renderCurrentTab();
}

function setCalendarViewMode(mode) {
  state.calendarViewMode = mode === 'week' ? 'week' : 'month';
  try { localStorage.setItem('hq_cal_view', state.calendarViewMode); } catch {}
  renderCurrentTab();
}

function toggleCalendarHideDaily(checked) {
  state.calendarHideDaily = Boolean(checked);
  try { localStorage.setItem('hq_cal_hide_daily', state.calendarHideDaily ? '1' : '0'); } catch {}
  renderCurrentTab();
}

async function shiftCalendarWeek(deltaDays) {
  const cur = state.calendarSelectedDate || state.calendarData?.today || isoDateOffset(0);
  const dt = new Date(`${cur}T00:00:00Z`);
  dt.setUTCDate(dt.getUTCDate() + deltaDays);
  const nextIso = dt.toISOString().slice(0, 10);
  state.calendarSelectedDate = nextIso;
  const nextMonth = nextIso.slice(0, 7);
  if (nextMonth !== state.calendarMonth) {
    await fetchCalendar(nextMonth);
  }
  renderCurrentTab();
}

function buildCalendarDayChipsAndDots(ev, f, hideDaily) {
  const showChores = f === 'all' || f === 'chores';
  const showRewards = f === 'all' || f === 'rewards';
  const showCompleted = f === 'all' || f === 'completed';

  const hols = ev.holidays || [];
  const dayOffs = (ev.rewards || []).filter(r => r.protects_streak);
  const otherRewards = (ev.rewards || []).filter(r => !r.protects_streak);

  const chips = [];
  const dots = [];

  // 1. Holidays & Day-Off Passes first
  if (showRewards) {
    for (const h of hols) {
      const who = h.scope === 'household' ? 'Paused' : (h.user_name || 'Away');
      chips.push(`<div class="cal-chip is-holiday" title="${esc(h.icon)} ${esc(h.title)} (${esc(h.start_date)} → ${esc(h.end_date)})">${esc(h.icon || '✈️')} ${esc(h.title)} (${esc(who)})</div>`);
    }
    for (const r of dayOffs) {
      chips.push(`<div class="cal-chip is-dayoff" title="${esc(r.user_name)}: ${esc(r.reward_title)} (Streak & Goal Shield)">🛡️ ${esc(r.user_name)}: Day Off</div>`);
    }
    if (hols.length) dots.push(`<span class="cal-dot cal-dot-holiday" title="Holiday / Away"></span>`);
    if (dayOffs.length) dots.push(`<span class="cal-dot cal-dot-dayoff" title="Day Off Pass"></span>`);
  }

  // 2. Family Events, Bins, Birthdays, Bills, Maintenance & Pet Meds prioritized ABOVE chores!
  if (typeof appendCalendarHubChipsAndDots === 'function') {
    appendCalendarHubChipsAndDots(ev, chips, dots, f);
  }

  // 3. Other Scheduled Rewards
  if (showRewards) {
    for (const r of otherRewards) {
      chips.push(`<div class="cal-chip is-reward" title="${esc(r.user_name)}: ${esc(r.reward_title)}">${esc(r.reward_icon)} ${esc(r.reward_title)}</div>`);
    }
    if (otherRewards.length) dots.push(`<span class="cal-dot cal-dot-reward" title="Scheduled Reward"></span>`);
  }

  // 4. Chores & Quests (optionally hiding repetitive projected daily chores!)
  if (showChores) {
    const expFiltered = (ev.expiring || []).filter(c => !(hideDaily && c.is_projected && Number(c.interval_hours || 24) <= 24));
    for (const c of expFiltered) {
      if (c.kind === 'overdue') {
        chips.push(`<div class="cal-chip is-overdue" title="OVERDUE (0% HP): ${esc(c.title)} (${esc(c.room_name)})">🔴 ${esc(c.title)}</div>`);
      } else if (c.kind === 'expires' || c.kind === 'expired') {
        chips.push(`<div class="cal-chip is-expires" title="Expires (0% HP): ${esc(c.title)} (${esc(c.room_name)})">⏰ ${esc(c.title)}</div>`);
      } else {
        chips.push(`<div class="cal-chip is-projected" title="Projected Cycle: ${esc(c.title)} (${esc(c.room_name)})">↻ ${esc(c.title)}</div>`);
      }
    }
    for (const c of (ev.due_soon || [])) {
      if (hideDaily && Number(c.interval_hours || 24) <= 24) continue;
      chips.push(`<div class="cal-chip is-due" title="Due Soon (25% HP): ${esc(c.title)} (${esc(c.room_name)})">🟠 ${esc(c.title)}</div>`);
    }
    for (const t of (ev.todos || [])) {
      chips.push(`<div class="cal-chip is-todo" title="Quest: ${esc(t.title)}">📋 ${esc(t.title)}</div>`);
    }
    if (expFiltered.some(c => !c.is_projected)) dots.push(`<span class="cal-dot cal-dot-overdue" title="Chore Expires / Overdue"></span>`);
    if ((ev.due_soon || []).length || expFiltered.some(c => c.is_projected) || (ev.todos || []).length) dots.push(`<span class="cal-dot cal-dot-due" title="Due Soon / Projected"></span>`);
  }

  // 5. Completed & Co-Op Goals
  if (showCompleted && (ev.completed || []).length > 0) {
    chips.push(`<div class="cal-chip is-done">✓ ${ev.completed.length} done</div>`);
    dots.push(`<span class="cal-dot cal-dot-done" title="Completed"></span>`);
  }
  if (f === 'all' && (ev.goals || []).length > 0) {
    chips.push(`<div class="cal-chip is-goal">🤝 Goals Due</div>`);
  }

  return { chips, dots, hasHoliday: hols.length > 0, hasDayOff: dayOffs.length > 0 };
}

function renderCalendarView() {
  const cal = state.calendarData;
  if (!cal) {
    return `<div class="loading-screen"><div class="spinner"></div><p>Loading Monthly Calendar...</p></div>`;
  }

  if (state.calendarViewMode === undefined) {
    try { state.calendarViewMode = localStorage.getItem('hq_cal_view') || 'month'; } catch { state.calendarViewMode = 'month'; }
  }
  if (state.calendarHideDaily === undefined) {
    try { state.calendarHideDaily = localStorage.getItem('hq_cal_hide_daily') !== '0'; } catch { state.calendarHideDaily = true; }
  }

  const f = state.calendarFilter || 'all';
  const viewMode = state.calendarViewMode === 'week' ? 'week' : 'month';
  const hideDaily = Boolean(state.calendarHideDaily);

  const weekdays = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];
  const selDate = state.calendarSelectedDate || cal.today;
  const cells = [];

  for (let i = 0; i < cal.first_weekday; i++) {
    cells.push(`<div class="cal-cell is-empty"></div>`);
  }

  for (let day = 1; day <= cal.days_in_month; day++) {
    const ds = `${cal.month_key}-${String(day).padStart(2, '0')}`;
    const ev = cal.events_by_date[ds] || { expiring: [], due_soon: [], completed: [], todos: [], rewards: [], holidays: [], goals: [] };
    const isToday = ds === cal.today;
    const isSelected = ds === selDate;
    const { chips, dots, hasHoliday, hasDayOff } = buildCalendarDayChipsAndDots(ev, f, hideDaily);

    const visibleChips = chips.slice(0, 3);
    const extraCount = chips.length - visibleChips.length;

    cells.push(`
      <button type="button"
              class="cal-cell ${isToday ? 'is-today' : ''} ${isSelected ? 'is-selected' : ''} ${hasHoliday ? 'has-holiday' : hasDayOff ? 'has-dayoff' : ''}"
              onclick="selectCalendarDay('${ds}')">
        <div class="cal-cell-top">
          <span class="cal-day-num">${day}</span>
          ${hasHoliday ? `<span style="font-size:0.72rem;" title="Holiday / Paused">✈️</span>` : hasDayOff ? `<span style="font-size:0.72rem;" title="Day Off Protected">🛡️</span>` : ''}
        </div>
        <div class="cal-chip-list">
          ${visibleChips.join('')}
          ${extraCount > 0 ? `<div class="muted-xs" style="font-size:0.64rem;font-weight:700;padding-left:2px;">+${extraCount} more</div>` : ''}
        </div>
        <div class="cal-dots-mobile">${dots.join('')}</div>
      </button>`);
  }

  // Build Week View 7-day columns centered on the Mon–Sun week of selDate
  let weekGridHtml = '';
  let weekLabel = cal.month_label;
  if (viewMode === 'week') {
    const baseDt = new Date(`${selDate}T00:00:00Z`);
    const monOffset = (baseDt.getUTCDay() + 6) % 7;
    const weekStartDt = new Date(Date.UTC(baseDt.getUTCFullYear(), baseDt.getUTCMonth(), baseDt.getUTCDate() - monOffset));
    const weekCols = [];
    let firstLbl = '';
    let lastLbl = '';
    for (let i = 0; i < 7; i++) {
      const dObj = new Date(weekStartDt.getTime() + i * 86400000);
      const ds = dObj.toISOString().slice(0, 10);
      const dayLbl = dObj.toLocaleDateString('en-GB', { weekday: 'short', day: 'numeric', month: 'short', timeZone: 'UTC' });
      if (i === 0) firstLbl = dayLbl;
      if (i === 6) lastLbl = dayLbl;
      const inLoadedMonth = ds.startsWith(`${cal.month_key}-`);
      const ev = cal.events_by_date[ds] || { expiring: [], due_soon: [], completed: [], todos: [], rewards: [], holidays: [], goals: [] };
      const { chips, hasHoliday } = buildCalendarDayChipsAndDots(ev, f, hideDaily);
      const isToday = ds === cal.today;
      const isSelected = ds === selDate;
      weekCols.push(`
        <div class="cal-week-col ${isToday ? 'is-today' : ''} ${isSelected ? 'is-selected' : ''} ${hasHoliday ? 'has-holiday' : ''}"
             onclick="selectCalendarDay('${ds}')">
          <div class="cal-week-col-head">
            <strong>${esc(dayLbl)}</strong>
            ${isToday ? `<span class="tag-pill tag-daily" style="font-size:0.62rem;">Today</span>` : ''}
          </div>
          <div class="cal-week-col-body">
            ${!inLoadedMonth
              ? `<div class="muted-xs" style="padding:8px 0;">Tap to view ${esc(ds.slice(0, 7))}</div>`
              : chips.length
              ? chips.join('')
              : `<div class="muted-xs" style="padding:8px 0;">Clear day ✨</div>`}
          </div>
        </div>
      `);
    }
    weekLabel = `${firstLbl} – ${lastLbl}`;
    weekGridHtml = `<div class="cal-week-grid">${weekCols.join('')}</div>`;
  }

  // Selected day agenda panel
  const selEv = cal.events_by_date[selDate] || { expiring: [], due_soon: [], completed: [], todos: [], rewards: [], holidays: [], goals: [] };
  const isSelTodayOrPast = selDate <= cal.today;

  const agendaBlocks = [];
  if (typeof renderCalendarHubAgendaBlocks === 'function') {
    agendaBlocks.push(...renderCalendarHubAgendaBlocks(selEv));
  }

  // Holidays on selected date
  if (selEv.holidays && selEv.holidays.length) {
    agendaBlocks.push(`
      <div style="margin-bottom:14px;">
        <div class="theme-section-label" style="margin-top:0;">✈️ Holiday / Away Mode</div>
        <div class="cal-agenda-list">
          ${selEv.holidays
            .map(h => {
              const isActiveNow = h.start_date <= cal.today && h.end_date >= cal.today;
              const canManage = isAdmin() || h.created_by === activeUser()?.id || h.user_id === activeUser()?.id;
              return `
              <div class="cal-agenda-row" style="border-color:rgba(56,189,248,0.5);">
                <div>
                  <div style="font-weight:800;">
                    ${esc(h.icon || '✈️')} ${esc(h.title)}
                    <span class="holiday-pill">${h.scope === 'household' ? '🏠 Whole House Paused' : `👤 ${esc(h.user_name || 'Personal')} Away`}</span>
                  </div>
                  <div class="muted-xs" style="margin-top:2px;">
                    ${esc(formatFriendlyDate(h.start_date))} → ${esc(formatFriendlyDate(h.end_date))}
                    ${h.scope === 'household' ? ' • Chores, streaks &amp; Monthly Goals frozen till return' : ' • Personal chore streak protected'}
                  </div>
                </div>
                ${
                  canManage
                    ? `<div style="display:flex;gap:6px;">
                         ${isActiveNow ? `<button class="btn btn-xs" onclick="endHolidayEarly(${h.id})">🏠 End Early</button>` : ''}
                         <button class="btn btn-danger btn-xs" onclick="deleteHoliday(${h.id})">✕ Remove</button>
                       </div>`
                    : ''
                }
              </div>`;
            })
            .join('')}
        </div>
      </div>`);
  }

  // Rewards & Day Off Passes on selected date
  if (selEv.rewards.length) {
    agendaBlocks.push(`
      <div style="margin-bottom:14px;">
        <div class="theme-section-label" style="margin-top:0;">🎁 Scheduled Rewards &amp; Day Off Passes</div>
        <div class="cal-agenda-list">
          ${selEv.rewards
            .map(r => `
              <div class="cal-agenda-row" style="${r.protects_streak ? 'border-color:rgba(34,197,94,0.45);' : ''}">
                <div>
                  <div style="font-weight:800;">
                    ${esc(r.reward_icon)} ${esc(r.reward_title)}
                    ${r.protects_streak ? `<span class="shield-pill">🛡️ Streak &amp; Goal Shield</span>` : ''}
                    <span class="status-badge status-${r.status}">${esc(r.status)}</span>
                  </div>
                  <div class="muted-xs" style="margin-top:2px;">
                    ${esc(r.user_avatar)} ${esc(r.user_name)}${r.note ? ` • "${esc(r.note)}"` : ''}
                  </div>
                </div>
                ${
                  r.status === 'pending' && (r.user_id === activeUser()?.id || isAdmin())
                    ? `<button class="btn btn-xs" onclick="openScheduleRedemptionModal(${r.id})">📅 Reschedule</button>`
                    : ''
                }
              </div>`)
            .join('')}
        </div>
      </div>`);
  }

  // Expiring / Overdue / Projected Chores on selected date
  if (selEv.expiring.length) {
    agendaBlocks.push(`
      <div style="margin-bottom:14px;">
        <div class="theme-section-label" style="margin-top:0;">⏰ Chores Expiring / Due (0% HP)</div>
        <div class="cal-agenda-list">
          ${selEv.expiring
            .map(c => {
              const badge =
                c.kind === 'overdue'
                  ? `<span class="status-badge" style="background:var(--chip-red-bg);color:var(--text-red);">OVERDUE (${c.hp}% HP)</span>`
                  : c.kind === 'projected'
                  ? `<span class="status-badge status-refunded">Projected Cycle</span>`
                  : `<span class="status-badge" style="background:var(--chip-red-bg);color:var(--text-red);">Expires (0% HP)</span>`;
              return `
                <div class="cal-agenda-row">
                  <div>
                    <div style="font-weight:800;">${esc(c.room_icon)} ${esc(c.title)} ${badge}</div>
                    <div class="muted-xs" style="margin-top:2px;">
                      ${esc(c.room_name)} • ${formatIntervalLabel(c.interval_hours)} • <span class="mono">${gbp(c.reward_pence)}</span>
                    </div>
                  </div>
                  ${
                    !c.is_projected && isSelTodayOrPast
                      ? `<div style="display:flex;gap:5px;">
                           <button class="btn btn-green btn-xs" onclick="completeChore(${c.chore_id})">✓ Complete</button>
                           ${(state.data?.users || []).length > 1 ? `<button class="btn btn-xs" onclick="openSplitChoreModal(${c.chore_id})">🤝 Split</button>` : ''}
                         </div>`
                      : ''
                  }
                </div>`;
            })
            .join('')}
        </div>
      </div>`);
  }

  // Due Soon (25% HP Warning)
  if (selEv.due_soon.length) {
    agendaBlocks.push(`
      <div style="margin-bottom:14px;">
        <div class="theme-section-label" style="margin-top:0;">🟠 Entering Critical Zone (≤25% HP — Rescue Bonus!)</div>
        <div class="cal-agenda-list">
          ${selEv.due_soon
            .map(c => `
              <div class="cal-agenda-row">
                <div>
                  <div style="font-weight:800;">${esc(c.room_icon)} ${esc(c.title)} <span class="status-badge status-pending">Due Soon</span></div>
                  <div class="muted-xs" style="margin-top:2px;">${esc(c.room_name)} • Current HP: ${c.hp}% • <span class="mono">${gbp(c.reward_pence)}</span></div>
                </div>
                <div style="display:flex;gap:5px;">
                  <button class="btn btn-xs" onclick="completeChore(${c.chore_id})">✓ Do Early</button>
                  ${(state.data?.users || []).length > 1 ? `<button class="btn btn-xs" onclick="openSplitChoreModal(${c.chore_id})">🤝 Split</button>` : ''}
                </div>
              </div>`)
            .join('')}
        </div>
      </div>`);
  }

  // Todos / Quests
  if (selEv.todos.length) {
    agendaBlocks.push(`
      <div style="margin-bottom:14px;">
        <div class="theme-section-label" style="margin-top:0;">📋 Active To-Dos &amp; Quests</div>
        <div class="cal-agenda-list">
          ${selEv.todos
            .map(t => `
              <div class="cal-agenda-row">
                <div>
                  <div style="font-weight:800;">${esc(t.title)} <span class="tag-pill tag-${t.category}">${t.category.replace('_', ' ')}</span></div>
                  <div class="muted-xs" style="margin-top:2px;">Reward: <span class="mono">${gbp(t.reward_pence)}</span>${t.assigned_name ? ` • Assigned to ${esc(t.assigned_name)}` : ''}</div>
                </div>
                <button class="btn btn-primary btn-xs" onclick="completeTodo(${t.id})">✓ Complete</button>
              </div>`)
            .join('')}
        </div>
      </div>`);
  }

  // Completed tasks on selected date
  if (selEv.completed.length) {
    agendaBlocks.push(`
      <div style="margin-bottom:14px;">
        <div class="theme-section-label" style="margin-top:0;">✅ Completed on This Day (${selEv.completed.length})</div>
        <div class="cal-agenda-list">
          ${selEv.completed
            .map(l => `
              <div class="cal-agenda-row">
                <div style="font-size:0.86rem;">
                  <div><span>${esc(l.user_avatar || '✅')}</span> ${esc(l.summary)}</div>
                  ${l.note ? `<div class="activity-note">📝 ${esc(l.note)}</div>` : ''}
                </div>
                ${l.delta_pence ? `<span class="reward-chip mono">+${gbp(l.delta_pence)}</span>` : ''}
              </div>`)
            .join('')}
        </div>
      </div>`);
  }

  // Monthly Co-Op Goal deadline
  if (selEv.goals.length) {
    agendaBlocks.push(`
      <div>
        <div class="theme-section-label" style="margin-top:0;">🤝 Monthly Co-Op Goals Month-End Deadline</div>
        <div class="cal-agenda-list">
          ${selEv.goals
            .map(g => `
              <div class="cal-agenda-row">
                <div>
                  <strong>${esc(g.icon)} ${esc(g.title)}</strong>
                  <span class="status-badge ${g.status === 'completed' ? 'status-fulfilled' : g.status === 'failed' ? '' : 'status-pending'}" style="${g.status === 'failed' ? 'background:var(--chip-red-bg);color:var(--text-red);' : ''}">${esc(g.status)}</span>
                </div>
                <span class="mono muted-xs">${g.progress} / ${g.target}</span>
              </div>`)
            .join('')}
        </div>
      </div>`);
  }

  const agendaHtml = agendaBlocks.length
    ? agendaBlocks.join('')
    : `<div class="muted-xs" style="text-align:center;padding:22px;">No tasks expiring, completed, or rewards scheduled for this date.</div>`;

  const allHolidays = (cal.holidays || []).filter(h => h.end_date >= cal.today);
  const holidaysListHtml = allHolidays.length
    ? allHolidays
        .map(h => {
          const isActiveNow = h.start_date <= cal.today && h.end_date >= cal.today;
          const canManage = isAdmin() || h.created_by === activeUser()?.id || h.user_id === activeUser()?.id;
          return `
            <div class="cal-agenda-row" style="${isActiveNow ? 'border-color:rgba(56,189,248,0.55);' : ''}">
              <div>
                <div style="font-weight:800;">
                  ${esc(h.icon || '✈️')} ${esc(h.title)}
                  ${isActiveNow ? `<span class="status-badge status-fulfilled">ACTIVE NOW</span>` : ''}
                  <span class="holiday-pill">${h.scope === 'household' ? '🏠 Whole House Paused' : `👤 ${esc(h.user_name || 'Personal')} Away`}</span>
                </div>
                <div class="muted-xs" style="margin-top:2px;">
                  ${esc(formatFriendlyDate(h.start_date))} → ${esc(formatFriendlyDate(h.end_date))}
                </div>
              </div>
              ${
                canManage
                  ? `<div style="display:flex;gap:6px;">
                       ${isActiveNow ? `<button class="btn btn-xs" onclick="endHolidayEarly(${h.id})">🏠 End Early</button>` : ''}
                       <button class="btn btn-danger btn-xs" onclick="deleteHoliday(${h.id})">✕ Cancel</button>
                     </div>`
                  : ''
              }
            </div>`;
        })
        .join('')
    : `<div class="muted-xs" style="text-align:center;padding:14px;">No upcoming holidays scheduled. Going away? Add your dates to pause chores, streaks &amp; goals!</div>`;

  return `
    <div class="section-head">
      <div>
        <h1 class="section-title">📅 Monthly Chore &amp; Rewards Calendar</h1>
        <p class="section-sub">See when chores are due or expire, plan holidays (pauses everything till you return), and track scheduled Rewards &amp; Day Off Passes.</p>
      </div>
      <div style="display:flex;gap:8px;flex-wrap:wrap;">
        <button class="btn btn-primary btn-sm" onclick="openFamilyEventModal('${esc(selDate)}')">📅 + Add Event</button>
        <button class="btn btn-sm" onclick="openHolidayModal('${esc(selDate)}')">✈️ Set Holiday / Away</button>
        <button class="btn btn-gold btn-sm" onclick="switchTab('shop')">🎁 Schedule Reward</button>
        ${isAdmin() ? `<button class="btn btn-sm" onclick="openAddTodoModal()">+ Add Quest</button>` : ''}
      </div>
    </div>

    <div class="stats-row">
      <div class="stat-tile">
        <div class="stat-tile-label">Overdue Now</div>
        <div class="stat-tile-val mono" style="color:${cal.summary.overdue_count > 0 ? 'var(--text-red)' : 'var(--text-green)'}">${cal.summary.overdue_count}</div>
      </div>
      <div class="stat-tile">
        <div class="stat-tile-label">Expiring Next 7 Days</div>
        <div class="stat-tile-val mono" style="color:var(--text-gold)">${cal.summary.due_this_week}</div>
      </div>
      <div class="stat-tile">
        <div class="stat-tile-label">Holiday / Day Off Days</div>
        <div class="stat-tile-val mono" style="color:var(--text-blue)">${cal.summary.holiday_days_count || 0} ✈️ <span class="muted-xs">/ ${cal.summary.day_off_count} 🛡️</span></div>
      </div>
      <div class="stat-tile">
        <div class="stat-tile-label">Scheduled Rewards</div>
        <div class="stat-tile-val mono" style="color:var(--text-pink)">${cal.summary.scheduled_rewards_count}</div>
      </div>
    </div>

    <div class="cal-card">
      <div class="cal-toolbar">
        <div class="cal-month-nav">
          <button class="btn btn-xs" onclick="${viewMode === 'week' ? 'shiftCalendarWeek(-7)' : 'shiftCalendarMonth(-1)'}">‹ Prev</button>
          <div class="cal-month-label">${esc(viewMode === 'week' ? weekLabel : cal.month_label)}</div>
          <button class="btn btn-xs" onclick="${viewMode === 'week' ? 'shiftCalendarWeek(7)' : 'shiftCalendarMonth(1)'}">Next ›</button>
          <button class="btn btn-xs btn-primary" onclick="goToCalendarToday()">Today</button>
          <div class="cal-view-switch" role="group" aria-label="Calendar view mode">
            <button type="button" class="btn btn-xs ${viewMode === 'month' ? 'btn-gold' : ''}" onclick="setCalendarViewMode('month')">Month</button>
            <button type="button" class="btn btn-xs ${viewMode === 'week' ? 'btn-gold' : ''}" onclick="setCalendarViewMode('week')">Week</button>
          </div>
        </div>
        <div style="display:flex;gap:6px;flex-wrap:wrap;align-items:center;">
          <label class="cal-hide-daily-pill" title="Hide repetitive projected daily chores so bins, bills &amp; events stand out">
            <input type="checkbox" ${hideDaily ? 'checked' : ''} onchange="toggleCalendarHideDaily(this.checked)" style="width:auto;" />
            <span>Hide Daily Chores</span>
          </label>
          <button class="btn btn-xs ${f === 'all' ? 'btn-gold' : ''}" onclick="setCalendarFilter('all')">All</button>
          <button class="btn btn-xs ${f === 'home' ? 'btn-gold' : ''}" onclick="setCalendarFilter('home')">🏡 Home &amp; Events</button>
          <button class="btn btn-xs ${f === 'chores' ? 'btn-gold' : ''}" onclick="setCalendarFilter('chores')">Chores</button>
          <button class="btn btn-xs ${f === 'rewards' ? 'btn-gold' : ''}" onclick="setCalendarFilter('rewards')">Holidays &amp; Rewards</button>
          <button class="btn btn-xs ${f === 'completed' ? 'btn-gold' : ''}" onclick="setCalendarFilter('completed')">Completed</button>
        </div>
      </div>

      <div class="cal-legend">
        <span class="cal-legend-item"><span class="cal-dot cal-dot-hub"></span> Events &amp; Birthdays</span>
        <span class="cal-legend-item"><span class="cal-dot cal-dot-bin"></span> Bins, Bills &amp; Home</span>
        <span class="cal-legend-item"><span class="cal-dot cal-dot-holiday"></span> Holiday / Away</span>
        <span class="cal-legend-item"><span class="cal-dot cal-dot-dayoff"></span> Day Off (🛡️)</span>
        <span class="cal-legend-item"><span class="cal-dot cal-dot-overdue"></span> Overdue / Expires</span>
        <span class="cal-legend-item"><span class="cal-dot cal-dot-due"></span> Due Soon</span>
        <span class="cal-legend-item"><span class="cal-dot cal-dot-done"></span> Completed</span>
      </div>

      ${viewMode === 'week' ? weekGridHtml : `
        <div class="cal-weekdays">
          ${weekdays.map(w => `<div class="cal-weekday">${w}</div>`).join('')}
        </div>
        <div class="cal-grid">
          ${cells.join('')}
        </div>
      `}
    </div>

    <div id="cal-day-agenda" class="card" style="margin-bottom:18px;">
      <div style="display:flex;justify-content:space-between;align-items:center;gap:8px;flex-wrap:wrap;margin-bottom:12px;">
        <h2 style="font-family:'Space Grotesk',sans-serif;font-size:1.15rem;">
          📆 ${esc(formatLongDate(selDate))}${selDate === cal.today ? ' <span class="date-pill">Today</span>' : ''}
        </h2>
        <div style="display:flex;gap:6px;flex-wrap:wrap;">
          <button class="btn btn-primary btn-xs" onclick="openFamilyEventModal('${esc(selDate)}')">📅 + Add Event Here</button>
          <button class="btn btn-xs" onclick="openHolidayModal('${esc(selDate)}')">✈️ Set Holiday</button>
          <button class="btn btn-xs" onclick="openHomeHubSection('checklists')">✈️ Trip Checklists</button>
        </div>
      </div>
      ${agendaHtml}
    </div>

    <div class="card">
      <div style="display:flex;justify-content:space-between;align-items:center;gap:8px;flex-wrap:wrap;margin-bottom:12px;">
        <h2 style="font-family:'Space Grotesk',sans-serif;font-size:1.1rem;">✈️ Active &amp; Upcoming Holidays / Away Trips</h2>
        <button class="btn btn-primary btn-xs" onclick="openHolidayModal()">+ Add Holiday</button>
      </div>
      <div class="cal-agenda-list">${holidaysListHtml}</div>
    </div>
  `;
}

// === HOLIDAY / AWAY MODE MODAL & ACTIONS ===
function openHolidayModal(prefillStart = '') {
  const today = isoDateOffset(0);
  const startDef = prefillStart && prefillStart >= today ? prefillStart : today;
  const endDef = startDef === today ? isoDateOffset(4) : startDef;
  openModal(`
    <h2 style="font-family:'Space Grotesk',sans-serif;margin-bottom:6px;">✈️ Set Holiday / Away Mode</h2>
    <p class="muted-xs" style="margin-bottom:12px;">Going away from the house? Everything pauses cleanly until you return!</p>
    <div class="dayoff-callout" style="background:var(--chip-blue-bg);border-color:rgba(56,189,248,0.45);color:var(--text-blue);">
      <strong>🏠 Whole Household Away:</strong> Freezes all chore HP decay, pauses daily/weekly quest resets, shifts calendar expiration dates forward, and protects everyone's streaks &amp; Monthly Co-Op Goals!
    </div>
    <form onsubmit="submitNewHoliday(event)">
      <div class="form-row">
        <div class="form-group">
          <label>Holiday / Trip Name *</label>
          <input name="title" placeholder="e.g. Spain Holiday, Weekend Away" required />
        </div>
        <div class="form-group">
          <label>Icon</label>
          ${renderEmojiPickerField('icon', '✈️', 'holidays')}
        </div>
      </div>
      <div class="form-group">
        <label>Who is Away?</label>
        <select name="scope">
          <option value="household">🏠 Whole Household Away (Pauses ALL chores, streaks &amp; goals)</option>
          <option value="user">👤 Just Me Away (Protects only my personal streak)</option>
        </select>
      </div>
      <div class="form-row">
        <div class="form-group">
          <label>Departure Date (Inclusive) *</label>
          ${renderDatePickerField({ name: 'start_date', id: 'holiday-start-input', value: startDef, required: true, onChange: 'syncHolidayEndMin' })}
        </div>
        <div class="form-group">
          <label>Return Date (Last Away Day) *</label>
          ${renderDatePickerField({ name: 'end_date', id: 'holiday-end-input', value: endDef, min: startDef, required: true })}
        </div>
      </div>
      <div style="display:flex;justify-content:flex-end;gap:8px;margin-top:14px;">
        <button type="button" class="btn" onclick="closeModal()">Cancel</button>
        <button type="submit" class="btn btn-primary">✈️ Save Holiday &amp; Pause</button>
      </div>
    </form>
  `);
}

function syncHolidayEndMin() {
  const s = document.getElementById('holiday-start-input');
  if (!s || !s.value) return;
  setDatePickerMin('holiday-end-input', s.value);
}

async function submitNewHoliday(e) {
  e.preventDefault();
  const fd = new FormData(e.target);
  try {
    await api('/api/holidays', {
      method: 'POST',
      body: JSON.stringify({
        title: fd.get('title'),
        icon: fd.get('icon'),
        scope: fd.get('scope'),
        start_date: fd.get('start_date'),
        end_date: fd.get('end_date'),
      }),
    });
    closeModal();
    toast(`✈️ Holiday scheduled (${formatFriendlyDate(fd.get('start_date'))} → ${formatFriendlyDate(fd.get('end_date'))}) — everything pauses while away!`, 'gold');
    await refreshAll(true);
  } catch (err) {
    toast(err.message, 'error');
  }
}

async function endHolidayEarly(id) {
  if (!confirm('Welcome back! End this holiday early and resume chores right now?')) return;
  try {
    await api(`/api/holidays/${id}/end-early`, { method: 'POST' });
    toast('🏠 Welcome back! Chores & timers have resumed.');
    await refreshAll(true);
  } catch (err) {
    toast(err.message, 'error');
  }
}

async function deleteHoliday(id) {
  if (!confirm('Remove this scheduled holiday?')) return;
  try {
    await api(`/api/holidays/${id}`, { method: 'DELETE' });
    toast('Holiday removed.');
    await refreshAll(true);
  } catch (err) {
    toast(err.message, 'error');
  }
}

// ============================================================================
// TAB 1C: SHOPPING LISTS (SHARED HOUSEHOLD + PERSONAL PRIVATE PER USER)
// ============================================================================
const SHOPPING_CATEGORIES = [
  { id: 'Groceries', icon: '🛒', label: '🛒 Groceries' },
  { id: 'Produce', icon: '🥦', label: '🥦 Fruit & Veg' },
  { id: 'Dairy & Eggs', icon: '🥛', label: '🥛 Dairy & Eggs' },
  { id: 'Bakery', icon: '🍞', label: '🍞 Bakery' },
  { id: 'Meat & Fish', icon: '🥩', label: '🥩 Meat & Fish' },
  { id: 'Pantry', icon: '🥫', label: '🥫 Pantry & Snacks' },
  { id: 'Frozen', icon: '🧊', label: '🧊 Frozen' },
  { id: 'Drinks', icon: '🥤', label: '🥤 Drinks' },
  { id: 'Household', icon: '🧼', label: '🧼 Household & Cleaning' },
  { id: 'Pets', icon: '🐾', label: '🐾 Pets' },
  { id: 'Personal', icon: '🎁', label: '🎁 Personal / Other' },
];

function getShoppingCatIcon(cat) {
  return (SHOPPING_CATEGORIES.find(c => c.id === cat) || SHOPPING_CATEGORIES[0]).icon;
}

async function fetchShopping() {
  try {
    const res = await api('/api/shopping');
    state.shoppingData = { shared: res.shared || [], private: res.private || [] };
    if (state.data) {
      state.data.shopping_shared_count = state.shoppingData.shared.filter(i => !i.is_checked).length;
      state.data.shopping_private_count = state.shoppingData.private.filter(i => !i.is_checked).length;
      renderHud();
    }
  } catch (err) {
    toast(err.message, 'error');
  }
}

function setShoppingScope(scope) {
  if (scope === 'private' && isHouseholdAccount()) {
    toast('Sign into your personal account to use your Private Shopping List!', 'error');
    return;
  }
  state.shoppingScope = scope === 'private' ? 'private' : 'shared';
  state.shoppingCategoryFilter = 'all';
  renderCurrentTab();
}

function setShoppingCatFilter(cat) {
  state.shoppingCategoryFilter = cat;
  renderCurrentTab();
}

async function submitQuickShoppingItem(e) {
  e.preventDefault();
  const form = e.target;
  const fd = new FormData(form);
  const name = String(fd.get('name') || '').trim();
  if (!name) return;
  const scope = state.shoppingScope === 'private' && !isHouseholdAccount() ? 'private' : 'shared';
  try {
    await api('/api/shopping', {
      method: 'POST',
      body: JSON.stringify({
        list_scope: scope,
        name,
        quantity: String(fd.get('quantity') || '').trim(),
        category: String(fd.get('category') || 'Groceries'),
        notes: String(fd.get('notes') || '').trim(),
      }),
    });
    await fetchShopping();
    renderCurrentTab();
    const inp = document.getElementById('shopping-quick-name');
    if (inp) inp.focus();
  } catch (err) {
    toast(err.message, 'error');
  }
}

async function toggleShoppingItem(itemId, nextChecked) {
  try {
    await api(`/api/shopping/${itemId}`, {
      method: 'PATCH',
      body: JSON.stringify({ is_checked: Boolean(nextChecked) }),
    });
    await fetchShopping();
    renderCurrentTab();
  } catch (err) {
    toast(err.message, 'error');
  }
}

async function deleteShoppingItem(itemId) {
  try {
    await api(`/api/shopping/${itemId}`, { method: 'DELETE' });
    await fetchShopping();
    renderCurrentTab();
  } catch (err) {
    toast(err.message, 'error');
  }
}

async function clearCheckedShoppingItems() {
  const scope = state.shoppingScope === 'private' ? 'private' : 'shared';
  const label = scope === 'private' ? 'your Private List' : 'the Shared Household List';
  if (!confirm(`Clear all checked-off items from ${label}?`)) return;
  try {
    const res = await api('/api/shopping/clear-checked', {
      method: 'POST',
      body: JSON.stringify({ list_scope: scope }),
    });
    toast(`Cleared ${res.deleted || 0} checked item${res.deleted === 1 ? '' : 's'}!`);
    await fetchShopping();
    renderCurrentTab();
  } catch (err) {
    toast(err.message, 'error');
  }
}

function openEditShoppingItemModal(itemId) {
  const all = [...(state.shoppingData?.shared || []), ...(state.shoppingData?.private || [])];
  const item = all.find(i => Number(i.id) === Number(itemId));
  if (!item) return;

  openModal(`
    <h2 style="font-family:'Space Grotesk',sans-serif;margin-bottom:14px;">✏️ Edit Shopping Item</h2>
    <form onsubmit="submitEditShoppingItem(event, ${item.id})">
      <div class="form-group">
        <label>Item Name</label>
        <input name="name" value="${esc(item.name)}" maxlength="120" required />
      </div>
      <div class="form-row">
        <div class="form-group">
          <label>Quantity (optional)</label>
          <input name="quantity" value="${esc(item.quantity || '')}" maxlength="40" placeholder="e.g. 2 pints, 500g" />
        </div>
        <div class="form-group">
          <label>Category</label>
          <select name="category">
            ${SHOPPING_CATEGORIES.map(c => `<option value="${esc(c.id)}" ${item.category === c.id ? 'selected' : ''}>${esc(c.label)}</option>`).join('')}
          </select>
        </div>
      </div>
      <div class="form-group">
        <label>Notes (optional)</label>
        <input name="notes" value="${esc(item.notes || '')}" maxlength="200" placeholder="e.g. Unsalted, organic, Tesco brand..." />
      </div>
      <div style="display:flex;justify-content:space-between;align-items:center;gap:8px;margin-top:16px;">
        <button type="button" class="btn btn-danger btn-sm" onclick="closeModal(); deleteShoppingItem(${item.id});">🗑️ Delete</button>
        <div style="display:flex;gap:8px;">
          <button type="button" class="btn" onclick="closeModal()">Cancel</button>
          <button type="submit" class="btn btn-primary">Save Changes</button>
        </div>
      </div>
    </form>
  `);
}

async function submitEditShoppingItem(e, itemId) {
  e.preventDefault();
  const fd = new FormData(e.target);
  try {
    await api(`/api/shopping/${itemId}`, {
      method: 'PATCH',
      body: JSON.stringify({
        name: fd.get('name'),
        quantity: fd.get('quantity'),
        category: fd.get('category'),
        notes: fd.get('notes'),
      }),
    });
    closeModal();
    toast('Item updated!');
    await fetchShopping();
    renderCurrentTab();
  } catch (err) {
    toast(err.message, 'error');
  }
}

function renderShoppingView() {
  const sharedAccount = isHouseholdAccount();
  if (sharedAccount && state.shoppingScope === 'private') state.shoppingScope = 'shared';
  const scope = state.shoppingScope === 'private' ? 'private' : 'shared';

  const sharedItems = state.shoppingData?.shared || [];
  const privateItems = state.shoppingData?.private || [];
  const sharedLeft = sharedItems.filter(i => !i.is_checked).length;
  const privateLeft = privateItems.filter(i => !i.is_checked).length;

  const activeItems = scope === 'private' ? privateItems : sharedItems;
  const catFilter = state.shoppingCategoryFilter || 'all';
  const filtered = catFilter === 'all' ? activeItems : activeItems.filter(i => i.category === catFilter);

  const unchecked = filtered.filter(i => !i.is_checked);
  const checked = filtered.filter(i => i.is_checked);

  // Build category pills present in the active list
  const catCounts = new Map();
  for (const it of activeItems.filter(i => !i.is_checked)) {
    catCounts.set(it.category, (catCounts.get(it.category) || 0) + 1);
  }
  const catPillsHtml = catCounts.size > 1
    ? `<div class="shopping-cat-pills">
         <button class="btn btn-xs ${catFilter === 'all' ? 'btn-primary' : ''}" onclick="setShoppingCatFilter('all')">All (${activeItems.filter(i => !i.is_checked).length})</button>
         ${SHOPPING_CATEGORIES.filter(c => catCounts.has(c.id))
           .map(c => `<button class="btn btn-xs ${catFilter === c.id ? 'btn-primary' : ''}" onclick="setShoppingCatFilter('${esc(c.id)}')">${c.icon} ${esc(c.id)} (${catCounts.get(c.id)})</button>`)
           .join('')}
       </div>`
    : '';

  // Group unchecked items cleanly by category
  const byCat = new Map();
  for (const it of unchecked) {
    if (!byCat.has(it.category)) byCat.set(it.category, []);
    byCat.get(it.category).push(it);
  }

  const renderItemRow = (it, isDone) => `
    <div class="shopping-row ${isDone ? 'is-checked' : ''}">
      <button type="button"
              class="shopping-check-btn ${isDone ? 'checked' : ''}"
              onclick="toggleShoppingItem(${it.id}, ${isDone ? 'false' : 'true'})"
              aria-label="${isDone ? 'Uncheck' : 'Check off'} ${esc(it.name)}">
        ${isDone ? '✓' : ''}
      </button>
      <div class="shopping-item-body" onclick="toggleShoppingItem(${it.id}, ${isDone ? 'false' : 'true'})">
        <div class="shopping-item-top">
          <span class="shopping-item-name">${esc(it.name)}</span>
          ${it.quantity ? `<span class="shopping-qty-pill mono">${esc(it.quantity)}</span>` : ''}
        </div>
        ${it.notes ? `<div class="muted-xs" style="margin-top:2px;">📝 ${esc(it.notes)}</div>` : ''}
        <div class="muted-xs" style="margin-top:2px;font-size:0.7rem;">
          ${scope === 'shared' && it.added_by_name ? `Added by ${esc(it.added_by_avatar || '')} ${esc(it.added_by_name)}` : ''}
          ${isDone && it.checked_by_name ? `${scope === 'shared' && it.added_by_name ? ' • ' : ''}Picked up by ${esc(it.checked_by_name)}` : ''}
        </div>
      </div>
      <div style="display:flex;gap:4px;flex-shrink:0;">
        <button type="button" class="btn btn-xs" title="Edit item" onclick="openEditShoppingItemModal(${it.id})">✏️</button>
        <button type="button" class="btn btn-xs" title="Delete item" onclick="deleteShoppingItem(${it.id})">✕</button>
      </div>
    </div>`;

  const uncheckedHtml = unchecked.length
    ? [...byCat.entries()]
        .map(([cat, list]) => `
          <div class="shopping-group">
            <div class="shopping-group-head">${getShoppingCatIcon(cat)} ${esc(cat)} <span class="muted-xs">(${list.length})</span></div>
            <div class="shopping-group-list">${list.map(it => renderItemRow(it, false)).join('')}</div>
          </div>`)
        .join('')
    : `<div class="card muted" style="text-align:center;padding:34px;">
         ${scope === 'private' ? '🔒 Your private shopping list is empty.' : '🛒 The shared household shopping list is all clear!'}
         <div class="muted-xs" style="margin-top:6px;">Add items above using the quick-add bar.</div>
       </div>`;

  const checkedHtml = checked.length
    ? `
      <div class="card" style="margin-top:18px;">
        <div style="display:flex;justify-content:space-between;align-items:center;gap:8px;flex-wrap:wrap;margin-bottom:10px;">
          <h3 style="font-size:0.95rem;font-weight:800;">🧺 In Basket / Checked (${checked.length})</h3>
          <button type="button" class="btn btn-danger btn-xs" onclick="clearCheckedShoppingItems()">🧹 Clear Checked</button>
        </div>
        <div class="shopping-group-list">${checked.map(it => renderItemRow(it, true)).join('')}</div>
      </div>`
    : '';

  return `
    <div class="section-head">
      <div>
        <h1 class="section-title">🛒 Shopping Lists</h1>
        <p class="section-sub">Manage a shared household grocery list everyone can edit, plus your own private personal list.</p>
      </div>
    </div>

    <div class="shopping-scope-bar">
      <button type="button"
              class="shopping-scope-tab ${scope === 'shared' ? 'active' : ''}"
              onclick="setShoppingScope('shared')">
        <span>🏠 Shared Household List</span>
        <span class="shopping-count-badge mono">${sharedLeft}</span>
      </button>
      <button type="button"
              class="shopping-scope-tab ${scope === 'private' ? 'active' : ''}"
              onclick="setShoppingScope('private')"
              ${sharedAccount ? 'title="Sign into your personal account for a private list"' : ''}>
        <span>🔒 ${sharedAccount ? 'Private List (Personal Login)' : `${esc(activeUser()?.name || 'My')}'s Private List`}</span>
        ${sharedAccount ? '' : `<span class="shopping-count-badge mono">${privateLeft}</span>`}
      </button>
    </div>

    <div class="card shopping-add-card">
      <div class="muted-xs" style="margin-bottom:8px;font-weight:700;">
        ${
          scope === 'private'
            ? '🔒 Adding to your Private List — only visible when signed into your account.'
            : '🏠 Adding to the Shared Household List — visible to everyone in the house.'
        }
      </div>
      <form class="shopping-add-form" onsubmit="submitQuickShoppingItem(event)">
        <input id="shopping-quick-name" name="name" placeholder="Add item (e.g. Semi-skimmed milk, dish soap...)" maxlength="120" required />
        <input name="quantity" placeholder="Qty (e.g. 2x)" maxlength="40" class="shopping-qty-input" />
        <select name="category" class="shopping-cat-select">
          ${SHOPPING_CATEGORIES.map(c => `<option value="${esc(c.id)}">${esc(c.label)}</option>`).join('')}
        </select>
        <input name="notes" placeholder="Note (optional)" maxlength="200" class="shopping-note-input" />
        <button type="submit" class="btn btn-primary">+ Add</button>
      </form>
    </div>

    ${typeof renderShoppingStaplesSection === 'function' ? renderShoppingStaplesSection() : ''}

    ${catPillsHtml}

    <div class="shopping-board">${uncheckedHtml}</div>

    ${checkedHtml}
  `;
}

// ============================================================================
// TAB 2: PACK ARENA (CROWNCARDS STYLE — CRINKLED FOIL BOOSTERS + DETAIL PAGE)
// ============================================================================
function renderBoosterPackVisual(pack, { showSelectedBadge = false, compact = false, idAttr = '', styleOverride = '' } = {}) {
  const styleId = styleOverride || getCurrentPackStyleId();
  const stMeta = getPackStyleMeta(styleId);
  return `
    <div ${idAttr ? `id="${idAttr}"` : ''} class="booster-pack pack-style-${esc(styleId)}" style="background:${pack.gradient};">
      <div class="booster-crimp"></div>
      ${renderBoosterArtSvg(styleId)}
      <div class="booster-style-layer"></div>
      <div class="booster-pillow"></div>
      <div class="booster-crinkle"></div>
      <div class="booster-glare"></div>
      <div class="booster-content" style="${compact ? 'padding:6px 7px 7px;' : 'padding:9px 10px 9px;'}">
        ${
          showSelectedBadge
            ? `<span class="carousel-pack-selected-badge" style="visibility:hidden;">✓ Selected</span>`
            : `<span class="booster-brand-bar">${esc(stMeta.brand)}</span>`
        }
        <div class="booster-medallion" style="${compact ? 'width:48px;height:48px;font-size:1.65rem;' : ''}"><span>${pack.icon}</span></div>
        <div class="booster-title-plate">
          <div class="booster-pack-name" style="${compact ? 'font-size:0.74rem;' : 'font-size:0.94rem;'}">${esc(pack.name)}</div>
        </div>
        ${
          compact
            ? ''
            : `<span class="pack-price-badge" style="font-size:0.82rem;padding:2px 10px;">${gbp(pack.price_pence)}</span>`
        }
      </div>
      <div class="booster-crimp is-bottom"></div>
    </div>`;
}

async function fetchPackPreview(packId) {
  state.packPreviewLoading = true;
  try {
    state.packPreview = await api(`/api/packs/${encodeURIComponent(packId)}/preview?volatility=${encodeURIComponent(state.volatility)}`);
  } catch (err) {
    toast(err.message, 'error');
    state.packPreview = null;
  } finally {
    state.packPreviewLoading = false;
  }
}

let _selectorDragCleanup = null;
let _selectorInertiaRaf = null;

function stopSelectorMotion() {
  if (_selectorInertiaRaf) {
    cancelAnimationFrame(_selectorInertiaRaf);
    _selectorInertiaRaf = null;
  }
}

function cleanupSelectorDrag() {
  stopSelectorMotion();
  if (_selectorDragCleanup) {
    _selectorDragCleanup();
    _selectorDragCleanup = null;
  }
}

function getSelectorRadius(count) {
  const isMob = window.innerWidth < 680;
  // Wide gentle ring curve so adjacent chunky booster packs stay full-bodied and never squash thin
  const base = isMob ? 305 : 430;
  return Math.max(base, Math.round((count * (isMob ? 195 : 255)) / (2 * Math.PI)));
}

function updateSelectorRingVisuals(transitionClass = '') {
  const packs = state.data?.packs || [];
  const ring = document.getElementById('selector-3d-ring');
  if (!ring || !packs.length) return;

  const n = packs.length;
  const step = 360 / n;
  const radius = getSelectorRadius(n);

  ring.classList.remove('smooth-spin');
  if (transitionClass) ring.classList.add(transitionClass);
  ring.style.transform = `translateZ(${-radius + (window.innerWidth < 680 ? 45 : 70)}px) rotateY(${state.selectorRotationY}deg)`;

  const activeIdx = packs.findIndex(p => p.id === state.selectedPackId);
  const items = ring.children;
  for (let i = 0; i < items.length; i++) {
    const worldAngle = (i * step + state.selectorRotationY) % 360;
    const rad = (worldAngle * Math.PI) / 180;
    const frontness = Math.cos(rad);
    const isAct = i === activeIdx;
    const scale = isAct ? 1.06 : 0.92;
    const liftY = isAct ? -6 : 6;

    items[i].style.transform = `rotateY(${i * step}deg) translateZ(${radius}px) translateY(${liftY}px) scale(${scale})`;
    items[i].style.opacity = String(Math.max(0.22, 0.34 + (frontness + 1) * 0.33));
    items[i].style.filter = `brightness(${(0.4 + (frontness + 1) * 0.32).toFixed(2)})`;
    items[i].style.zIndex = String(Math.round((frontness + 1) * 100));
    items[i].classList.toggle('is-active', isAct);
  }
}

async function selectArenaPackByIndex(index, animate = true) {
  const packs = state.data?.packs || [];
  if (!packs.length) return;
  const n = packs.length;
  const normIdx = ((index % n) + n) % n;
  const targetPack = packs[normIdx];
  const step = 360 / n;

  const desiredMod = ((-normIdx * step) % 360 + 360) % 360;
  const currentMod = ((state.selectorRotationY % 360) + 360) % 360;
  let delta = desiredMod - currentMod;
  if (delta > 180) delta -= 360;
  if (delta < -180) delta += 360;
  state.selectorRotationY += delta;

  const changed = state.selectedPackId !== targetPack.id;
  state.selectedPackId = targetPack.id;
  if (changed) playRipSound('pick');

  updateSelectorRingVisuals(animate ? 'smooth-spin' : '');

  updateArenaControlsDom();

  if (changed || !state.packPreview || state.packPreview.pack?.id !== targetPack.id) {
    await fetchPackPreview(targetPack.id);
    updateArenaDrawersDom();
  }
}

function stepSelectorCarousel(dir) {
  const packs = state.data?.packs || [];
  if (!packs.length) return;
  stopSelectorMotion();
  const curIdx = Math.max(0, packs.findIndex(p => p.id === state.selectedPackId));
  selectArenaPackByIndex(curIdx + dir, true);
}

function attachSelector3DDrag() {
  cleanupSelectorDrag();
  const viewport = document.getElementById('selector-3d-viewport');
  if (!viewport) return;

  let isDown = false;
  let hasDragged = false;
  let startX = 0;
  let lastX = 0;
  let lastTime = 0;
  let velocity = 0;

  const onDown = (e) => {
    if (e.target.closest('.carousel-arrow')) return;
    stopSelectorMotion();
    isDown = true;
    hasDragged = false;
    startX = e.clientX;
    lastX = e.clientX;
    lastTime = performance.now();
    velocity = 0;
    viewport.classList.add('dragging');
    const ring = document.getElementById('selector-3d-ring');
    if (ring) ring.classList.remove('smooth-spin');
  };

  const onMove = (e) => {
    if (!isDown) return;
    const dx = e.clientX - lastX;
    const now = performance.now();
    const dt = Math.max(8, now - lastTime);
    if (Math.abs(e.clientX - startX) > 6) hasDragged = true;

    const deltaDeg = dx * 0.34;
    state.selectorRotationY += deltaDeg;
    velocity = (deltaDeg / dt) * 16;
    lastX = e.clientX;
    lastTime = now;

    const packs = state.data?.packs || [];
    if (packs.length && hasDragged) {
      const step = 360 / packs.length;
      const frontIdx = ((Math.round(-state.selectorRotationY / step) % packs.length) + packs.length) % packs.length;
      if (packs[frontIdx] && state.selectedPackId !== packs[frontIdx].id) {
        state.selectedPackId = packs[frontIdx].id;
        updateArenaControlsDom();
      }
    }
    updateSelectorRingVisuals('');
  };

  const onUp = () => {
    if (!isDown) return;
    isDown = false;
    viewport.classList.remove('dragging');
    if (!hasDragged) return;

    const packs = state.data?.packs || [];
    if (!packs.length) return;
    const step = 360 / packs.length;

    const glide = () => {
      velocity *= 0.90;
      state.selectorRotationY += velocity;
      updateSelectorRingVisuals('');
      if (Math.abs(velocity) > 0.16) {
        _selectorInertiaRaf = requestAnimationFrame(glide);
      } else {
        _selectorInertiaRaf = null;
        const nearestIdx = ((Math.round(-state.selectorRotationY / step) % packs.length) + packs.length) % packs.length;
        selectArenaPackByIndex(nearestIdx, true);
      }
    };
    _selectorInertiaRaf = requestAnimationFrame(glide);
  };

  viewport.addEventListener('pointerdown', onDown);
  window.addEventListener('pointermove', onMove);
  window.addEventListener('pointerup', onUp);

  viewport.addEventListener('click', (e) => {
    if (hasDragged) {
      e.stopPropagation();
      hasDragged = false;
    }
  }, true);

  viewport.addEventListener('wheel', (e) => {
    const packs = state.data?.packs || [];
    if (!packs.length) return;
    if (Math.abs(e.deltaX) > Math.abs(e.deltaY)) {
      e.preventDefault();
      stopSelectorMotion();
      state.selectorRotationY -= e.deltaX * 0.16;
      const step = 360 / packs.length;
      const frontIdx = ((Math.round(-state.selectorRotationY / step) % packs.length) + packs.length) % packs.length;
      state.selectedPackId = packs[frontIdx].id;
      updateSelectorRingVisuals('');
      updateArenaControlsDom();
    }
  }, { passive: false });

  _selectorDragCleanup = () => {
    window.removeEventListener('pointermove', onMove);
    window.removeEventListener('pointerup', onUp);
  };
}

function toggleFeaturedCardsDrawer() {
  state.showFeaturedCards = !state.showFeaturedCards;
  updateArenaDrawersDom();
  if (state.showFeaturedCards && (!state.packPreview || state.packPreview.pack?.id !== state.selectedPackId)) {
    fetchPackPreview(state.selectedPackId).then(() => updateArenaDrawersDom());
  }
}

function toggleOddsDrawer() {
  state.showOddsPanel = !state.showOddsPanel;
  updateArenaDrawersDom();
  if (state.showOddsPanel && (!state.packPreview || state.packPreview.pack?.id !== state.selectedPackId)) {
    fetchPackPreview(state.selectedPackId).then(() => updateArenaDrawersDom());
  }
}

function renderArenaControlsInner() {
  const d = state.data;
  const u = activeUser();
  const pack = d.packs.find(p => p.id === state.selectedPackId) || d.packs[0];
  if (!pack) return '';

  const volProfile = d.volatility_profiles.find(v => v.id === state.volatility) || d.volatility_profiles[0];
  const floorMult = volProfile?.multipliers?.floor?.minMult || 0.15;
  const baseGrailMult = volProfile?.multipliers?.grail?.maxMult || 8.0;
  const tierScaleMap = { basic: 1.0, mid: 1.25, high: 1.55, sovereign: 1.85 };
  const tierScale = tierScaleMap[pack.pull_tier || 'basic'] || 1.0;
  const minPull = Math.max(5, Math.round(pack.price_pence * floorMult));
  const maxPull = Math.round(pack.price_pence * baseGrailMult * tierScale);

  const canAfford1 = u.coins_pence >= pack.price_pence;
  const canAfford3 = u.coins_pence >= pack.price_pence * 3;

  return `
    <div class="cc-stage-title-row">
      <span class="cc-stage-name">${esc(pack.name)}</span>
      <span class="cc-stage-price">${gbp(pack.price_pence)}</span>
    </div>
    <div class="muted-xs" style="margin-top:3px;">
      ${esc(pack.featured_card)} • Range <strong class="mono" style="color:var(--text-strong);">${gbp(minPull)}–${gbp(maxPull)}+</strong>
    </div>

    <div class="cc-vol-pills-compact">
      ${d.volatility_profiles
        .map(v => {
          const ico = v.id === 'ultra' ? '🔥 ' : v.id === 'high' ? '⚡ ' : '⚖️ ';
          return `<button class="cc-vol-pill ${state.volatility === v.id ? `active-${v.id}` : ''}" onclick="setVolatility('${v.id}')">${ico}${esc(v.name)}</button>`;
        })
        .join('')}
    </div>

    <div class="cc-compact-actions">
      <button class="btn btn-gold" style="flex:1 1 170px;padding:12px 16px;font-size:0.95rem;" ${canAfford1 ? '' : 'disabled'} onclick="openPackCarousel('${esc(pack.id)}', 1, false)">
        🎴 Open Pack (${gbp(pack.price_pence)})
      </button>
      <button class="btn btn-primary" style="padding:12px 14px;" ${canAfford3 ? '' : 'disabled'} onclick="openPackCarousel('${esc(pack.id)}', 3, false)">
        ⚡ 3x (${gbp(pack.price_pence * 3)})
      </button>
      <button class="btn btn-fun" style="padding:12px 14px;" onclick="openPackCarousel('${esc(pack.id)}', 1, true)" title="Preview a real pull for free — no coins spent and card is not saved">
        🎮 Open 4 Fun
      </button>
    </div>

    <div class="cc-drawer-toggles">
      <button id="toggle-featured-btn" class="btn btn-xs ${state.showFeaturedCards ? 'btn-primary' : ''}" onclick="toggleFeaturedCardsDrawer()">
        💎 ${state.showFeaturedCards ? 'Hide Featured Cards' : 'Featured Cards'}
      </button>
      <button id="toggle-odds-btn" class="btn btn-xs ${state.showOddsPanel ? 'btn-gold' : ''}" onclick="toggleOddsDrawer()">
        📊 ${state.showOddsPanel ? 'Hide Odds' : 'View Odds'}
      </button>
      <button class="btn btn-xs" onclick="openPackStyleModal()" title="Switch between default Poké-Split Classic and 7 selectable Theme Packs">
        🎨 Theme Packs
      </button>
      ${isAdmin() ? `<button class="btn btn-xs" onclick="switchTab('admin')">⚙️ Edit Packs</button>` : ''}
    </div>
  `;
}

function renderArenaDrawersInner() {
  const u = activeUser();
  const prev = state.packPreview;
  const pack = (state.data?.packs || []).find(p => p.id === state.selectedPackId);
  if (!pack) return '';

  let html = '';

  if (state.showOddsPanel) {
    const odds = prev?.pack?.id === pack.id ? prev.odds : null;
    html += odds
      ? `
        <div class="cc-collapsible-box">
          <div style="display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:6px;margin-bottom:8px;">
            <strong style="font-size:0.95rem;">📊 ${esc(pack.name)} Odds (${esc(state.volatility.toUpperCase())})</strong>
            <div style="display:flex;gap:6px;flex-wrap:wrap;">
              <span class="status-badge status-pending">Buyback ${Math.round(u.perks.sell_back_rate * 100)}%</span>
            </div>
          </div>
          <div class="cc-odds-bars">
            ${odds.bands
              .map(
                b => `
                <div class="cc-odds-row">
                  <span class="band-pill band-bg-${b.id}">${esc(b.label)}</span>
                  <span class="mono" style="font-weight:700;">${gbp(b.min_pence)} – ${gbp(b.max_pence)}</span>
                  <div class="cc-odds-bar-track">
                    <div class="cc-odds-bar-fill" style="width:${Math.max(1.5, Math.min(100, b.probability))}%;background:${b.color};"></div>
                  </div>
                  <span class="mono" style="text-align:right;font-weight:800;color:${b.color};">${b.probability.toFixed(2)}%</span>
                </div>`
              )
              .join('')}
          </div>
        </div>`
      : `<div class="cc-collapsible-box muted-xs" style="text-align:center;">Loading live odds...</div>`;
  }

  if (state.showFeaturedCards) {
    const sampleCards = prev?.pack?.id === pack.id ? (prev.sample_cards || []) : [];
    const grid = sampleCards.length
      ? sampleCards
          .map(c => {
            const previewCard = {
              card_name: c.name,
              set_name: c.set_name,
              image_url: c.image_url,
              grade: c.preview_grade || 'RAW',
              band: c.preview_tier || 'floor',
            };
            return `
              <div class="vault-card-tile band-${previewCard.band}" style="cursor:default;padding:9px;">
                ${renderCardVisual(previewCard)}
                <div>
                  <div style="display:flex;justify-content:space-between;align-items:center;gap:4px;margin-bottom:3px;">
                    <span class="band-pill band-bg-${previewCard.band}">${c.is_pinned ? 'PINNED' : esc(previewCard.band)}</span>
                    <span class="muted-xs mono">${esc(previewCard.grade)}</span>
                  </div>
                  <div style="font-weight:800;font-size:0.82rem;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;">${esc(c.name)}</div>
                  <div class="mono" style="font-weight:800;color:var(--text-gold);font-size:0.84rem;margin-top:3px;">~${gbp(c.preview_value_pence || c.base_value_pence)}</div>
                </div>
              </div>`;
          })
          .join('')
      : `<div class="muted-xs" style="grid-column:1/-1;text-align:center;padding:18px;">Loading featured cards...</div>`;

    html += `
      <div class="cc-collapsible-box">
        <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:10px;">
          <div>
            <strong style="font-size:0.95rem;">💎 Featured Cards Inside ${esc(pack.name)}</strong>
            <div class="muted-xs">Sample pulls from ${(prev?.pool_count || 0).toLocaleString()} cards in this pack's pool</div>
          </div>
          <button class="btn btn-xs" onclick="toggleFeaturedCardsDrawer()">Hide</button>
        </div>
        <div class="card-grid" style="grid-template-columns:repeat(auto-fill,minmax(145px,1fr));gap:10px;">${grid}</div>
      </div>`;
  }

  return html;
}

function updateArenaControlsDom() {
  const el = document.getElementById('cc-stage-controls');
  if (el) el.innerHTML = renderArenaControlsInner();
}

function updateArenaDrawersDom() {
  const el = document.getElementById('cc-arena-drawers');
  if (el) el.innerHTML = renderArenaDrawersInner();
  const fBtn = document.getElementById('toggle-featured-btn');
  if (fBtn) {
    fBtn.classList.toggle('btn-primary', state.showFeaturedCards);
    fBtn.textContent = `💎 ${state.showFeaturedCards ? 'Hide Featured Cards' : 'Featured Cards'}`;
  }
  const oBtn = document.getElementById('toggle-odds-btn');
  if (oBtn) {
    oBtn.classList.toggle('btn-gold', state.showOddsPanel);
    oBtn.textContent = `📊 ${state.showOddsPanel ? 'Hide Odds' : 'View Odds'}`;
  }
}

function renderPacksView() {
  const d = state.data;
  const packs = d.packs || [];
  if (!packs.length) return `<div class="card muted">No packs available.</div>`;

  if (!state.selectedPackId || !packs.some(p => p.id === state.selectedPackId)) {
    state.selectedPackId = packs[0].id;
    state.selectorRotationY = 0;
  }

  // 3D circular pack items
  const ringItems = packs
    .map(
      (p, idx) => `
      <div class="selector-pack-item" onclick="selectArenaPackByIndex(${idx}, true)">
        ${renderBoosterPackVisual(p)}
      </div>`
    )
    .join('');

  // Schedule post-render 3D transform positioning & drag listeners
  setTimeout(() => {
    const idx = Math.max(0, packs.findIndex(p => p.id === state.selectedPackId));
    const step = 360 / packs.length;
    // Align rotation to selected pack on initial tab mount
    const desiredMod = ((-idx * step) % 360 + 360) % 360;
    const currentMod = ((state.selectorRotationY % 360) + 360) % 360;
    if (Math.abs(desiredMod - currentMod) > 0.5) {
      state.selectorRotationY = -idx * step;
    }
    updateSelectorRingVisuals('');
    attachSelector3DDrag();
  }, 0);

  return `
    <!-- Focused CrownCards 3D Spinning Booster Pack Stage -->
    <section class="cc-arena-stage">
      <div id="selector-3d-viewport" class="selector-3d-viewport">
        <div class="carousel-3d-floor" style="width:min(380px, 90%);bottom:10px;"></div>
        <button class="carousel-arrow left" onclick="stepSelectorCarousel(-1)" aria-label="Previous pack">‹</button>
        <div id="selector-3d-ring" class="selector-3d-ring">${ringItems}</div>
        <button class="carousel-arrow right" onclick="stepSelectorCarousel(1)" aria-label="Next pack">›</button>
      </div>

      <div id="cc-stage-controls" class="cc-stage-controls">
        ${renderArenaControlsInner()}
      </div>
    </section>

    <!-- Collapsible Featured Cards & Odds Drawers -->
    <div id="cc-arena-drawers">
      ${renderArenaDrawersInner()}
    </div>
  `;
}

async function setVolatility(vol) {
  state.volatility = vol;
  localStorage.setItem('hq_volatility', vol);
  updateArenaControlsDom();
  if (state.tab === 'packs' && state.selectedPackId) {
    await fetchPackPreview(state.selectedPackId);
    updateArenaDrawersDom();
  }
}

// ============================================================================
// TAB 3: TIDYQUEST-STYLE REAL-LIFE REWARDS SHOP
// ============================================================================
function renderShopView() {
  const d = state.data;
  const u = activeUser();
  const rewards = d.shop_rewards || [];
  const redemptions = d.redemptions || [];

  const cardsHtml = rewards.length
    ? rewards
        .map(rw => {
          const canAfford = u.coins_pence >= rw.cost_pence && rw.is_active;
          return `
            <div class="shop-card ${rw.is_active ? '' : 'inactive'}">
              <div>
                <div style="display:flex;justify-content:space-between;align-items:flex-start;gap:10px;margin-bottom:10px;">
                  <div class="shop-icon">${esc(rw.icon)}</div>
                  <div style="display:flex;gap:5px;align-items:center;">
                    <span class="reward-chip mono" style="font-size:0.9rem;padding:4px 10px;">${gbp(rw.cost_pence)}</span>
                    ${
                      isAdmin()
                        ? `<button class="btn btn-xs" onclick="openEditShopRewardModal(${rw.id})">✏️</button>`
                        : ''
                    }
                  </div>
                </div>
                <div style="font-weight:800;font-size:1.05rem;">${esc(rw.title)}</div>
                ${rw.protects_streak ? `<div style="margin-top:6px;"><span class="shield-pill">🛡️ Protects Streak &amp; Co-Op Goals</span></div>` : ''}
                ${rw.description ? `<div class="chore-desc" style="margin-top:4px;line-height:1.45;">${esc(rw.description)}</div>` : ''}
                ${!rw.is_active ? `<div class="muted-xs" style="color:var(--text-red);margin-top:6px;">Hidden from members</div>` : ''}
              </div>
              <button class="btn btn-gold" style="width:100%;" ${canAfford ? '' : 'disabled'} onclick="openRedeemModal(${rw.id})">
                🎁 Buy &amp; Choose Date (${gbp(rw.cost_pence)})
              </button>
            </div>`;
        })
        .join('')
    : `<div class="card muted" style="grid-column:1/-1;text-align:center;">No real-life rewards set up yet.</div>`;

  const redemptionsHtml = redemptions.length
    ? redemptions
        .map(r => {
          const canSchedule = r.status === 'pending' && (r.user_id === u.id || isAdmin());
          const dateBadge = r.scheduled_date
            ? `<span class="date-pill">📅 ${esc(formatFriendlyDate(r.scheduled_date))}</span>`
            : `<span class="status-badge status-pending">📦 Unscheduled — Pick Date</span>`;
          return `
          <div class="leader-row" style="justify-content:space-between;flex-wrap:wrap;">
            <div style="display:flex;align-items:center;gap:10px;min-width:0;flex:1 1 240px;">
              <div style="font-size:1.4rem;">${esc(r.reward_icon)}</div>
              <div style="min-width:0;">
                <div style="font-weight:800;display:flex;align-items:center;gap:6px;flex-wrap:wrap;">
                  <span>${esc(r.reward_title)}</span>
                  <span class="status-badge status-${r.status}">${esc(r.status)}</span>
                  ${dateBadge}
                  ${r.protects_streak ? `<span class="shield-pill">🛡️ Streak &amp; Goal Shield</span>` : ''}
                </div>
                <div class="muted-xs" style="margin-top:2px;">
                  ${esc(r.user_avatar)} ${esc(r.user_name)} • <span class="mono">${gbp(r.cost_pence)}</span>
                  ${r.note ? `• "${esc(r.note)}"` : ''}
                </div>
              </div>
            </div>
            <div style="display:flex;gap:6px;flex-shrink:0;flex-wrap:wrap;">
              ${
                canSchedule
                  ? `<button class="btn btn-xs" onclick="openScheduleRedemptionModal(${r.id})">📅 ${r.scheduled_date ? 'Change Date' : 'Pick Date'}</button>`
                  : ''
              }
              ${
                isAdmin() && r.status === 'pending'
                  ? `<button class="btn btn-green btn-xs" onclick="resolveRedemption(${r.id}, 'fulfill')">✓ Fulfill</button>
                     <button class="btn btn-danger btn-xs" onclick="resolveRedemption(${r.id}, 'refund')">↩ Refund</button>`
                  : ''
              }
            </div>
          </div>`;
        })
        .join('')
    : `<div class="muted-xs" style="text-align:center;padding:16px;">No reward redemptions yet.</div>`;

  return `
    <div class="section-head">
      <div>
        <h1 class="section-title">Household Reward Shop</h1>
        <p class="section-sub">Spend your chore coins or card sale profits on real-life perks like "A Day Off" or "Pick A Takeaway"!</p>
      </div>
      <div style="display:flex;gap:8px;align-items:center;">
        ${isAdmin() ? `<button class="btn btn-primary" onclick="openAddShopRewardModal()">+ Add Reward</button>` : ''}
        <div class="hud-stat hud-coins">
          <span>Balance:</span>
          <span class="mono">${gbp(u.coins_pence)}</span>
        </div>
      </div>
    </div>

    <div class="shop-grid">${cardsHtml}</div>

    <div class="card">
      <h2 style="font-size:1.1rem;font-weight:800;margin-bottom:12px;">
        🧾 ${isAdmin() ? 'Household Redemptions & Approvals' : 'My Redeemed Rewards'}
      </h2>
      ${redemptionsHtml}
    </div>
  `;
}

// ============================================================================
// TAB 4: VAULT / BINDER
// ============================================================================
function renderVaultView() {
  if (typeof renderVaultSubTabBar === 'function') {
    if (state.vaultSubTab === 'pulldex') {
      return `
        <div class="section-head">
          <div>
            <h1 class="section-title">📖 Set Binder (Pulldex)</h1>
            <p class="section-sub">Every unique Pokémon card you've ever pulled across 165 sets — tracked forever even if you sell cards back!</p>
          </div>
        </div>
        ${renderVaultSubTabBar()}
        ${renderPulldexSubView()}`;
    }
    if (state.vaultSubTab === 'forge' && !isHouseholdAccount() && typeof renderVaultForgeSubTab === 'function') {
      return `
        <div class="section-head">
          <div>
            <h1 class="section-title">🔥 Vault Trade-Up Forge</h1>
            <p class="section-sub">Sacrifice 5 unlocked duplicate cards to forge 1 mystery Pokémon card with a shot at upgrades &amp; graded slabs!</p>
          </div>
        </div>
        ${renderVaultSubTabBar()}
        ${renderVaultForgeSubTab()}`;
    }
    if (state.vaultSubTab === 'trades' && !isHouseholdAccount()) {
      return `
        <div class="section-head">
          <div>
            <h1 class="section-title">🔄 Card Trades &amp; Gifts</h1>
            <p class="section-sub">Propose card-for-card trades or gift spare pulls to household members.</p>
          </div>
        </div>
        ${renderVaultSubTabBar()}
        ${renderTradesSubView()}`;
    }
  }
  const u = activeUser();
  const f = state.vaultFilter;

  let filtered = [...state.vaultCards];
  if (f.search.trim()) {
    const q = f.search.trim().toLowerCase();
    filtered = filtered.filter(
      c => c.card_name.toLowerCase().includes(q) || c.set_name.toLowerCase().includes(q)
    );
  }
  if (f.grade !== 'all') filtered = filtered.filter(c => c.grade === f.grade);
  if (f.band !== 'all') filtered = filtered.filter(c => c.band === f.band);

  if (f.sort === 'value_desc') filtered.sort((a, b) => b.market_value_pence - a.market_value_pence);
  else if (f.sort === 'value_asc') filtered.sort((a, b) => a.market_value_pence - b.market_value_pence);
  else if (f.sort === 'newest') filtered.sort((a, b) => b.id - a.id);

  const cardsHtml = filtered.length
    ? filtered.map(c => renderCardTile(c, state.vaultScope === 'mine')).join('')
    : `<div class="card muted" style="grid-column:1/-1;text-align:center;padding:40px;">
         No cards match this filter yet. Head to the <strong>Pack Arena</strong> to rip packs!
       </div>`;

  return `
    <div class="section-head">
      <div>
        <h1 class="section-title">${state.vaultScope === 'mine' ? 'My Card Vault' : 'Household Showcase'}</h1>
        <p class="section-sub">Inspect graded slabs, lock favorite Grails, or sell cards at ${Math.round(u.perks.sell_back_rate * 100)}% buyback.</p>
      </div>
      <div style="display:flex;gap:8px;">
        <button class="btn ${state.vaultScope === 'mine' ? 'btn-primary' : ''}" onclick="setVaultScope('mine')">My Vault</button>
        <button class="btn ${state.vaultScope === 'household' ? 'btn-primary' : ''}" onclick="setVaultScope('household')">Household Showcase</button>
      </div>
    </div>

    ${typeof renderVaultSubTabBar === 'function' ? renderVaultSubTabBar() : ''}

    <div class="stats-row">
      <div class="stat-tile">
        <div class="stat-tile-label">Vault Portfolio Value</div>
        <div class="stat-tile-val mono" style="color:var(--text-gold)">${gbp(state.vaultMeta.total_value_pence)}</div>
      </div>
      <div class="stat-tile">
        <div class="stat-tile-label">Cards Held</div>
        <div class="stat-tile-val mono">${state.vaultMeta.count}</div>
      </div>
      <div class="stat-tile">
        <div class="stat-tile-label">Grails Pulled</div>
        <div class="stat-tile-val mono" style="color:var(--text-pink)">${u.vault_stats.grail_count}</div>
      </div>
      <div class="stat-tile">
        <div class="stat-tile-label">Buyback Rate (Lv ${u.level})</div>
        <div class="stat-tile-val mono" style="color:var(--text-green)">${Math.round(u.perks.sell_back_rate * 100)}%</div>
      </div>
    </div>

    <div class="filter-bar">
      <input type="text" placeholder="Search card or set..." value="${esc(f.search)}" oninput="updateVaultFilter('search', this.value)" />
      <select onchange="updateVaultFilter('grade', this.value)">
        <option value="all" ${f.grade === 'all' ? 'selected' : ''}>All Grades</option>
        <option value="RAW" ${f.grade === 'RAW' ? 'selected' : ''}>Raw</option>
        <option value="PSA 9" ${f.grade === 'PSA 9' ? 'selected' : ''}>PSA 9</option>
        <option value="PSA 10" ${f.grade === 'PSA 10' ? 'selected' : ''}>PSA 10</option>
        <option value="BGS 10" ${f.grade === 'BGS 10' ? 'selected' : ''}>BGS 10 Black Label</option>
      </select>
      <select onchange="updateVaultFilter('band', this.value)">
        <option value="all" ${f.band === 'all' ? 'selected' : ''}>All Tiers</option>
        <option value="grail" ${f.band === 'grail' ? 'selected' : ''}>GRAIL</option>
        <option value="chase" ${f.band === 'chase' ? 'selected' : ''}>Chase</option>
        <option value="hit" ${f.band === 'hit' ? 'selected' : ''}>Big Hit</option>
        <option value="breakeven" ${f.band === 'breakeven' ? 'selected' : ''}>Break-Even</option>
        <option value="sub" ${f.band === 'sub' ? 'selected' : ''}>Sub-Break</option>
        <option value="floor" ${f.band === 'floor' ? 'selected' : ''}>Floor</option>
      </select>
      <select onchange="updateVaultFilter('sort', this.value)">
        <option value="value_desc" ${f.sort === 'value_desc' ? 'selected' : ''}>Highest Value</option>
        <option value="newest" ${f.sort === 'newest' ? 'selected' : ''}>Newest Pulled</option>
        <option value="value_asc" ${f.sort === 'value_asc' ? 'selected' : ''}>Lowest Value</option>
      </select>

      ${
        state.vaultScope === 'mine'
          ? `
        <div style="margin-left:auto;display:flex;gap:8px;flex-wrap:wrap;">
          <button class="btn btn-sm" onclick="bulkSell('low_bands')">♻️ Sell Floor &amp; Sub-Break</button>
          <button class="btn btn-sm" onclick="bulkSell('duplicates')">♻️ Sell Duplicates</button>
          <button class="btn btn-sm" onclick="bulkSell('under_pence', 200)">♻️ Sell Under £2</button>
        </div>`
          : ''
      }
    </div>

    <div class="card-grid">${cardsHtml}</div>
  `;
}

function slabClass(grade) {
  if (grade === 'PSA 10') return 'grade-psa10';
  if (grade === 'PSA 9') return 'grade-psa9';
  if (grade === 'BGS 10') return 'grade-bgs10';
  return 'grade-raw';
}

function renderCardVisual(card) {
  const sc = slabClass(card.grade);
  const isHolo = ['hit', 'chase', 'grail'].includes(card.band) || card.grade !== 'RAW';
  const fallback = cardFallbackDataUri(card.card_name, card.set_name);

  return `
    <div class="slab-frame ${sc}">
      ${
        card.grade !== 'RAW'
          ? `<div class="slab-label">
               <span>${card.grade === 'BGS 10' ? 'BECKETT BLACK LABEL' : 'PSA GEM MINT'}</span>
               <span class="mono">${esc(card.grade)}</span>
             </div>`
          : ''
      }
      <div class="card-art-wrap">
        <img src="${esc(card.image_url)}" alt="${esc(card.card_name)}" loading="lazy"
             onerror="this.onerror=null;this.src='${fallback}'" />
        ${isHolo ? '<div class="holo-sheen"></div>' : ''}
      </div>
    </div>`;
}

function renderCardTile(card, isMine) {
  return `
    <div class="vault-card-tile band-${card.band}" onclick="openCardInspector(${card.id})">
      ${renderCardVisual(card)}
      <div>
        <div style="display:flex;justify-content:space-between;align-items:center;gap:6px;margin-bottom:4px;">
          <span class="band-pill band-bg-${card.band}">${esc(card.band)}</span>
          ${card.is_locked ? '<span title="Locked">🔒</span>' : ''}
          ${!isMine ? `<span class="muted-xs">${esc(card.owner_avatar)} ${esc(card.owner_name)}</span>` : ''}
        </div>
        <div style="font-weight:800;font-size:0.9rem;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;">${esc(card.card_name)}</div>
        <div class="muted-xs" style="white-space:nowrap;overflow:hidden;text-overflow:ellipsis;">${esc(card.set_name)} • ${esc(card.grade)}</div>
        <div style="display:flex;justify-content:space-between;align-items:center;margin-top:8px;">
          <span class="mono" style="font-weight:800;color:var(--text-gold);">${gbp(card.market_value_pence)}</span>
          ${
            isMine && !card.is_locked
              ? `<button class="btn btn-gold btn-xs" onclick="event.stopPropagation(); sellVaultCard(${card.id})">Sell ${gbp(card.sell_value_pence)}</button>`
              : ''
          }
        </div>
      </div>
    </div>`;
}

async function setVaultScope(scope) {
  state.vaultScope = scope;
  await fetchVault();
  renderCurrentTab();
}

function updateVaultFilter(key, val) {
  state.vaultFilter[key] = val;
  renderCurrentTab();
}

// ============================================================================
// TAB 5: DAILY REWARDS & LEVEL PERKS (CLEAN HIGH-CONTRAST WHEEL)
// ============================================================================
function renderWheelSvg(segments) {
  const n = segments.length;
  const step = 360 / n;
  const cx = 160, cy = 160, r = 144;

  const slices = segments
    .map((seg, i) => {
      const startDeg = i * step - 90;
      const endDeg = (i + 1) * step - 90;
      const startRad = (startDeg * Math.PI) / 180;
      const endRad = (endDeg * Math.PI) / 180;
      const x1 = cx + r * Math.cos(startRad);
      const y1 = cy + r * Math.sin(startRad);
      const x2 = cx + r * Math.cos(endRad);
      const y2 = cy + r * Math.sin(endRad);
      const largeArc = step > 180 ? 1 : 0;

      // Radial spoke alignment: reads crisply outward along each slice's center line
      const midDeg = startDeg + step / 2;
      const isJackpot = i === n - 1;
      const textFill = isJackpot ? '#fef08a' : '#f8fafc';
      const labelText = seg.short || seg.label;

      return `
        <path d="M ${cx} ${cy} L ${x1} ${y1} A ${r} ${r} 0 ${largeArc} 1 ${x2} ${y2} Z"
              fill="${seg.color}" stroke="#0b1120" stroke-width="3" />
        <g transform="rotate(${midDeg}, ${cx}, ${cy})">
          <text x="${cx + r * 0.62}" y="${cy}" fill="${textFill}"
                font-family="Space Grotesk, sans-serif" font-size="13.5" font-weight="800"
                text-anchor="middle" dominant-baseline="central"
                style="text-shadow:0 1px 4px rgba(0,0,0,0.85);">
            ${esc(labelText)}
          </text>
        </g>`;
    })
    .join('');

  // 16 subtle golden bezel pegs around the outer rim
  let pegs = '';
  for (let p = 0; p < 16; p++) {
    const a = (p * 22.5 * Math.PI) / 180;
    const px = cx + (r + 7) * Math.cos(a);
    const py = cy + (r + 7) * Math.sin(a);
    pegs += `<circle cx="${px.toFixed(1)}" cy="${py.toFixed(1)}" r="2.6" fill="${p % 2 === 0 ? '#fde047' : '#94a3b8'}" />`;
  }

  return `
    <svg id="daily-wheel-svg" class="wheel-svg" viewBox="0 0 320 320" style="transform:rotate(${state.wheelAngle}deg)">
      <circle cx="${cx}" cy="${cy}" r="${r + 12}" fill="#0f172a" stroke="#334155" stroke-width="2" />
      ${slices}
      <circle cx="${cx}" cy="${cy}" r="${r}" fill="none" stroke="rgba(253,224,71,0.45)" stroke-width="2.5" />
      ${pegs}
      <circle cx="${cx}" cy="${cy}" r="26" fill="#090d16" stroke="#fde047" stroke-width="3.5" />
      <text x="${cx}" y="${cy + 1}" font-size="18" text-anchor="middle" dominant-baseline="central">⚡</text>
    </svg>`;
}

function renderRewardsView() {
  const d = state.data;
  const u = activeUser();
  const perks = u.perks;

  const milestonesHtml = d.level_milestones
    .map(m => {
      const unlocked = u.level >= m.level;
      return `
        <div class="milestone-card ${unlocked ? 'unlocked' : ''}">
          <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:6px;">
            <span class="level-pill">Level ${m.level}</span>
            <span class="muted-xs" style="color:${unlocked ? 'var(--text-green)' : 'var(--text-muted)'};font-weight:700;">
              ${unlocked ? '✓ Unlocked' : `Need ${m.level - u.level} more Lv`}
            </span>
          </div>
          <div style="font-weight:800;margin-bottom:3px;">${esc(m.title)}</div>
          <div class="muted-xs" style="line-height:1.45;">${esc(m.perk)}</div>
        </div>`;
    })
    .join('');

  const packsOn = isPackArenaEnabled();
  const packMetricIds = new Set(['packs_opened', 'vault_value', 'cards_pulled', 'grail_pulled', 'pack_spend', 'sold_cards', 'chase_pulled']);
  const achievements = (d.achievements || []).filter(a => packsOn || !packMetricIds.has(a.metric));
  const weeklyGoals = achievements.filter(a => a.scope === 'weekly');
  const lifetimeBadges = achievements.filter(a => a.scope === 'lifetime');

  const renderAchCard = (a) => {
    const isEquipped = u.equipped_badge === a.id;
    const isDone = a.scope === 'weekly' ? a.unlocked_this_period : a.unlocked_ever;
    const curLabel = a.is_currency ? gbp(a.current) : a.current;
    const tgtLabel = a.is_currency ? gbp(a.target) : a.target;

    return `
      <div class="ach-card ${isDone ? 'unlocked' : ''} ${isEquipped ? 'equipped' : ''}">
        <div>
          <div style="display:flex;justify-content:space-between;align-items:center;gap:6px;margin-bottom:6px;">
            <span style="font-size:1.35rem;">${esc(a.icon)}</span>
            <span class="reward-chip mono">+${gbp(a.reward_pence)}</span>
          </div>
          <div style="font-weight:800;font-size:0.95rem;">${esc(a.name)}</div>
          <div class="muted-xs" style="margin-top:2px;line-height:1.4;">${esc(a.description)}</div>
        </div>
        <div>
          <div style="display:flex;justify-content:space-between;font-size:0.72rem;color:var(--text-muted);margin-bottom:4px;">
            <span>${a.scope === 'weekly' ? 'This Week' : 'Progress'}</span>
            <span class="mono">${curLabel} / ${tgtLabel}</span>
          </div>
          <div class="xp-bar-track" style="height:6px;margin-bottom:8px;">
            <div class="xp-bar-fill" style="width:${a.progress_pct}%;background:${isDone ? '#22c55e' : 'linear-gradient(90deg,#8b5cf6,#f59e0b)'}"></div>
          </div>
          ${
            a.unlocked_ever
              ? `<button class="btn btn-xs ${isEquipped ? 'btn-gold' : ''}" style="width:100%;" onclick="equipBadge('${isEquipped ? '' : esc(a.id)}')">
                   ${isEquipped ? '✓ Equipped Next to Name (Click to Remove)' : '⭐ Equip Next to Name'}
                 </button>`
              : `<div class="muted-xs" style="text-align:center;">${a.progress_pct}% complete</div>`
          }
        </div>
      </div>`;
  };

  return `
    <div class="section-head">
      <div>
        <h1 class="section-title">Daily Rewards, Mascot, Trail &amp; Badges</h1>
        <p class="section-sub">Evolve your Household Partner, roll along the monthly Pokémon Region Trail, spin the daily wheel &amp; earn badges!</p>
      </div>
    </div>

    ${typeof renderMascotAndTrailSection === 'function' ? renderMascotAndTrailSection() : ''}

    <div class="rewards-layout">
      <div class="card" style="text-align:center;">
        <div style="font-weight:800;font-size:1.15rem;">🎡 ${esc(perks.spin_label)}</div>
        <div class="muted-xs" style="margin-top:3px;">1 free spin daily — casino-weighted odds (upgrades at Lv 6, 12 &amp; 20)</div>

        <div class="wheel-container">
          <div class="wheel-pointer"></div>
          ${renderWheelSvg(u.spin_segments)}
        </div>

        ${
          !perks.daily_spin_unlocked
            ? `<button class="btn" disabled style="width:100%;">🔒 Unlocks at Level 2</button>`
            : u.can_spin_today
            ? `<button id="spin-btn" class="btn btn-gold" style="width:100%;" onclick="triggerDailySpin()">🎡 Spin Daily Wheel (FREE)</button>`
            : `<button class="btn" disabled style="width:100%;">✓ Claimed Today — Come Back Tomorrow!</button>`
        }
      </div>

      ${
        packsOn
          ? `<div class="card" style="display:flex;flex-direction:column;justify-content:space-between;">
              <div>
                <div style="font-weight:800;font-size:1.15rem;">🎁 Daily Free Starter Packs</div>
                <div class="muted-xs" style="margin-top:3px;">Higher levels unlock MORE daily £0.80 Poké Penny packs to rip (up to 5×/day at Lv 30)!</div>

                <div style="margin:18px 0;padding:18px;border-radius:14px;background:linear-gradient(135deg,rgba(22,163,74,0.2),rgba(124,58,237,0.16));border:1px solid rgba(34,197,94,0.4);text-align:center;">
                  <div style="font-size:2.4rem;margin-bottom:6px;">⚡</div>
                  <div style="font-family:'Space Grotesk',sans-serif;font-weight:800;font-size:1.25rem;">
                    ${esc(perks.free_pack_name)}
                  </div>
                  ${
                    perks.daily_free_pack_unlocked
                      ? `<div class="mono" style="color:var(--text-gold);margin-top:4px;font-weight:700;">${perks.free_pack_count} free rip${perks.free_pack_count > 1 ? 's' : ''} / day (${gbp(perks.free_pack_value_pence)} face value)</div>`
                      : `<div class="muted-xs" style="margin-top:4px;">Complete chores to reach Level 3!</div>`
                  }
                </div>

                <div class="stats-row" style="grid-template-columns:1fr 1fr;margin-bottom:14px;">
                  <div class="stat-tile">
                    <div class="stat-tile-label">Luck Boost</div>
                    <div class="stat-tile-val" style="font-size:1.15rem;color:var(--text-purple);">+${perks.luck_bonus_pct}%</div>
                  </div>
                  <div class="stat-tile">
                    <div class="stat-tile-label">Card Buyback</div>
                    <div class="stat-tile-val" style="font-size:1.15rem;color:var(--text-green);">${Math.round(perks.sell_back_rate * 100)}%</div>
                  </div>
                </div>
              </div>

              ${
                !perks.daily_free_pack_unlocked
                  ? `<button class="btn" disabled style="width:100%;">🔒 Unlocks at Level 3</button>`
                  : u.can_claim_free_pack_today
                  ? `<button class="btn btn-primary" style="width:100%;" onclick="claimDailyFreePack()">🎁 Claim &amp; Rip ${perks.free_pack_count}× Free Pack${perks.free_pack_count > 1 ? 's' : ''} (${esc(state.volatility.toUpperCase())})</button>`
                  : `<button class="btn" disabled style="width:100%;">✓ Free Packs Ripped Today!</button>`
              }
            </div>`
          : `<div class="card" style="display:flex;flex-direction:column;justify-content:space-between;">
              <div>
                <div style="font-weight:800;font-size:1.15rem;">✨ Streak &amp; Chore Perks</div>
                <div class="muted-xs" style="margin-top:3px;">Keep completing chores daily to grow your coin multiplier and spend earnings in the Real-Life Reward Shop!</div>
                <div class="stats-row" style="grid-template-columns:1fr 1fr;margin:18px 0;">
                  <div class="stat-tile">
                    <div class="stat-tile-label">Active Streak</div>
                    <div class="stat-tile-val" style="font-size:1.35rem;color:var(--text-gold);">🔥 ${u.effective_streak}d</div>
                  </div>
                  <div class="stat-tile">
                    <div class="stat-tile-label">Chore Multiplier</div>
                    <div class="stat-tile-val" style="font-size:1.35rem;color:var(--text-green);">${u.streak_multiplier}×</div>
                  </div>
                </div>
              </div>
              <button class="btn btn-primary" style="width:100%;" onclick="switchTab('shop')">🎁 Browse Reward Shop</button>
            </div>`
      }
    </div>

    <div class="section-head">
      <div>
        <h2 class="section-title" style="font-size:1.25rem;">🎯 Weekly Goals (Resets Every Monday)</h2>
        <p class="section-sub">Hit weekly targets for small coin bonuses and unlockable badges.</p>
      </div>
    </div>
    <div class="achievements-grid">${weeklyGoals.map(renderAchCard).join('')}</div>

    <div class="section-head">
      <div>
        <h2 class="section-title" style="font-size:1.25rem;">🏅 Lifetime Badges &amp; Achievements</h2>
        <p class="section-sub">Unlock badges to earn coin bonuses and equip your favorite next to your name!</p>
      </div>
    </div>
    <div class="achievements-grid">${lifetimeBadges.map(renderAchCard).join('')}</div>

    <div class="section-head">
      <div>
        <h2 class="section-title" style="font-size:1.25rem;">Level Progression Roadmap</h2>
        <p class="section-sub">Currently Level ${u.level} (${u.xp} XP)</p>
      </div>
    </div>
    <div class="milestone-list">${milestonesHtml}</div>
  `;
}

async function equipBadge(badgeId) {
  try {
    await api('/api/users/equip-badge', {
      method: 'POST',
      body: JSON.stringify({ badge_id: badgeId }),
    });
    toast(badgeId ? '⭐ Badge equipped next to your name!' : 'Badge unequipped');
    await refreshAll(true);
  } catch (err) {
    toast(err.message, 'error');
  }
}

// ============================================================================
// MONTHLY CO-OP HOUSEHOLD GOALS RENDERER & ACTIONS
// ============================================================================
function renderMonthlyGoalsSection(showAdminManageLink = false, { compact = false } = {}) {
  const mg = state.data?.monthly_goals;
  if (!mg || !mg.goals || !mg.goals.length) return '';

  if (compact) {
    const activeCount = mg.goals.filter(g => g.status === 'active').length;
    const doneCount = mg.goals.filter(g => g.status === 'completed').length;
    const brokenCount = mg.goals.filter(g => g.status === 'failed').length;
    const compactCards = mg.goals
      .map(g => {
        const statusDot =
          g.status === 'completed'
            ? `<span class="mgoal-mini-pill is-done">✓ Done</span>`
            : g.status === 'failed'
            ? `<span class="mgoal-mini-pill is-broken">✕ Broken</span>`
            : g.at_risk_warning
            ? `<span class="mgoal-mini-pill is-risk" title="${esc(g.at_risk_warning)}">⚠ Risk</span>`
            : `<span class="mgoal-mini-pill is-active">🤝 Active</span>`;

        let footerHtml = '';
        if (g.status === 'failed') {
          footerHtml = `<div class="mgoal-mini-note is-broken" title="${esc(g.broken_reason || 'Rule violated')}">❌ ${esc(g.broken_reason || 'Broken this month')}</div>`;
        } else if (g.can_claim) {
          footerHtml = `<button class="btn btn-gold btn-xs" style="width:100%;padding:4px 8px;font-size:0.72rem;" onclick="claimMonthlyGoal(${g.id})">🎁 Claim Reward!</button>`;
        } else if (g.already_claimed) {
          footerHtml = `<div class="mgoal-mini-note is-done">✓ Reward Claimed</div>`;
        } else if (g.at_risk_warning) {
          footerHtml = `<div class="mgoal-mini-note is-risk" title="${esc(g.at_risk_warning)}">${esc(g.at_risk_warning)}</div>`;
        } else {
          footerHtml = `<div class="mgoal-mini-note" title="Break Rule: ${esc(g.break_rule)}">⚡ ${esc(g.break_rule)}</div>`;
        }

        return `
          <div class="mgoal-mini-card status-${g.status}" title="${esc(g.title)} — ${esc(g.description)}">
            <div class="mgoal-mini-head">
              <div class="mgoal-mini-title">
                <span>${esc(g.icon)}</span>
                <span class="mgoal-mini-name">${esc(g.title)}</span>
              </div>
              ${statusDot}
            </div>
            <div class="mgoal-mini-prog-row">
              <span class="mgoal-mini-reward mono">+${gbp(g.reward_coins_pence)}${g.reward_pack_count > 0 ? ` • +${g.reward_pack_count}pk` : ''}</span>
              <span class="mono" style="font-weight:700;">${g.progress}/${g.target}</span>
            </div>
            <div class="xp-bar-track" style="height:5px;">
              <div class="xp-bar-fill" style="width:${g.progress_pct}%;background:${g.status === 'failed' ? '#ef4444' : g.status === 'completed' ? '#22c55e' : 'linear-gradient(90deg,#38bdf8,#a855f7,#f59e0b)'}"></div>
            </div>
            ${footerHtml}
          </div>`;
      })
      .join('');

    return `
      <section class="monthly-goals-highlight">
        <div class="mgoal-highlight-bar">
          <div style="display:flex;align-items:center;gap:8px;flex-wrap:wrap;">
            <span class="mgoal-highlight-title">🤝 ${esc(mg.month_label)} Co-Op Goals</span>
            <span class="muted-xs">${activeCount} active${doneCount ? ` • ${doneCount} done` : ''}${brokenCount ? ` • ${brokenCount} broken` : ''}</span>
          </div>
          <button class="btn btn-xs" onclick="switchTab('household')" title="View full Monthly Co-Op Goal details">Details →</button>
        </div>
        <div class="monthly-goals-grid is-compact-4">${compactCards}</div>
      </section>
    `;
  }

  const cardsHtml = mg.goals
    .map(g => {
      const statusBadge =
        g.status === 'completed'
          ? `<span class="status-badge status-fulfilled">✓ COMPLETED</span>`
          : g.status === 'failed'
          ? `<span class="status-badge" style="background:var(--chip-red-bg);color:var(--text-red);">✕ BROKEN</span>`
          : g.at_risk_warning
          ? `<span class="status-badge status-pending">⚠ AT RISK</span>`
          : `<span class="status-badge" style="background:var(--chip-blue-bg);color:var(--text-blue);">🤝 ACTIVE</span>`;

      let actionOrStatusHtml = '';
      if (g.status === 'failed') {
        actionOrStatusHtml = `
          <div class="mgoal-broken-box">
            ❌ Broken for ${esc(mg.month_label)}: ${esc(g.broken_reason || 'Rule violated')} — No reward this month!
          </div>`;
      } else if (g.can_claim) {
        actionOrStatusHtml = `
          <button class="btn btn-gold btn-sm" style="width:100%;" onclick="claimMonthlyGoal(${g.id})">
            🎁 Claim My Co-Op Reward!
          </button>`;
      } else if (g.already_claimed) {
        actionOrStatusHtml = `
          <div class="muted-xs" style="text-align:center;color:var(--text-green);font-weight:800;padding:4px 0;">
            ✓ Reward Claimed!
          </div>`;
      } else {
        actionOrStatusHtml = `<div class="mgoal-rule-box">⚡ <strong>Break Rule:</strong> ${esc(g.break_rule)}</div>`;
      }

      return `
        <div class="mgoal-card status-${g.status}">
          <div>
            <div style="display:flex;justify-content:space-between;align-items:center;gap:8px;margin-bottom:6px;">
              <div style="display:flex;align-items:center;gap:7px;">
                <span style="font-size:1.35rem;">${esc(g.icon)}</span>
                <span style="font-weight:800;font-size:0.98rem;">${esc(g.title)}</span>
              </div>
              ${statusBadge}
            </div>
            <div class="muted-xs" style="line-height:1.45;margin-bottom:8px;">${esc(g.description)}</div>
            ${g.at_risk_warning ? `<div class="mgoal-warning-box" style="margin-bottom:8px;">${esc(g.at_risk_warning)}</div>` : ''}
          </div>

          <div>
            <div style="display:flex;justify-content:space-between;font-size:0.74rem;color:var(--text-muted);margin-bottom:4px;">
              <span>Household Progress</span>
              <span class="mono" style="font-weight:700;">${g.progress} / ${g.target} (${g.progress_pct}%)</span>
            </div>
            <div class="xp-bar-track" style="height:7px;margin-bottom:9px;">
              <div class="xp-bar-fill" style="width:${g.progress_pct}%;background:${g.status === 'failed' ? '#ef4444' : g.status === 'completed' ? '#22c55e' : 'linear-gradient(90deg,#38bdf8,#a855f7,#f59e0b)'}"></div>
            </div>

            <div style="display:flex;gap:6px;flex-wrap:wrap;margin-bottom:9px;">
              <span class="reward-chip mono">+${gbp(g.reward_coins_pence)} each</span>
              ${g.reward_pack_count > 0 ? `<span class="tag-pill tag-daily">+${g.reward_pack_count}× 80p Packs each</span>` : ''}
              <span class="xp-chip mono">+${g.reward_xp} XP</span>
            </div>

            ${actionOrStatusHtml}
          </div>
        </div>`;
    })
    .join('');

  return `
    <section class="monthly-goals-section">
      <div class="section-head" style="margin-bottom:12px;">
        <div>
          <h2 class="section-title" style="font-size:1.25rem;">🤝 ${esc(mg.month_label)} Co-Op Household Goals</h2>
          <p class="section-sub">Work together to unlock shared rewards for everyone — break a pact and that goal is locked out for the rest of the month!</p>
        </div>
        ${
          showAdminManageLink && isAdmin()
            ? `<button class="btn btn-xs" onclick="openAdminGoalsTab()">⚙️ Manage Goal Pool</button>`
            : ''
        }
      </div>
      <div class="monthly-goals-grid">${cardsHtml}</div>
    </section>
  `;
}

function openAdminGoalsTab() {
  state.adminSubTab = 'goals';
  switchTab('admin');
}

async function claimMonthlyGoal(goalId) {
  try {
    const res = await api(`/api/monthly-goals/${goalId}/claim`, { method: 'POST', body: '{}' });
    pulseCoins();
    toast(`🎉 Claimed Co-Op Reward: +${gbp(res.coins_earned)} & +${res.xp_earned} XP!`, 'gold');
    celebrateUnlockedAchievements(res.unlocked_achievements);
    await refreshAll(true);
    if (res.pulls && res.pulls.length > 0 && res.pack) {
      showRipRevealModal(res.pack, res.pulls, true);
    }
  } catch (err) {
    toast(err.message, 'error');
  }
}

// ============================================================================
// TAB 6: HOUSEHOLD LEADERBOARD, ACTIVITY & PLAYER VAULT SHOWCASE
// ============================================================================
function renderHouseholdView() {
  const d = state.data;
  const me = activeUser();
  const subTab = typeof featuresState !== 'undefined' ? featuresState.householdSubTab : 'overview';
  const pendingApp = Number(d?.pending_approvals_count || 0);
  const hhSubBar = `
    <div class="admin-tabs" style="margin-bottom:16px;">
      <button class="btn ${subTab === 'overview' ? 'btn-primary' : ''}" onclick="setHouseholdSubTab('overview')">🏆 Leaderboard, Vaults &amp; Log</button>
      <button class="btn ${subTab === 'insights' ? 'btn-primary' : ''}" onclick="setHouseholdSubTab('insights')">📊 Insights &amp; Analytics</button>
      <button class="btn ${subTab === 'approvals' ? 'btn-primary' : ''}" onclick="setHouseholdSubTab('approvals')">
        🛡️ Strict Mode Approvals ${pendingApp > 0 ? `<span class="nav-badge" style="position:static;margin-left:4px;">${pendingApp}</span>` : ''}
      </button>
    </div>
  `;
  if (subTab === 'insights' && typeof renderHouseholdInsightsSubTab === 'function') {
    return `
      <div class="section-head">
        <div>
          <h1 class="section-title">📊 Household Insights &amp; Analytics</h1>
          <p class="section-sub">30-day chore splits, busiest cleaning days, frequently slipping chores, and household activity stats.</p>
        </div>
      </div>
      ${hhSubBar}
      ${renderHouseholdInsightsSubTab()}`;
  }
  if (subTab === 'approvals' && typeof renderHouseholdApprovalsSubTab === 'function') {
    return `
      <div class="section-head">
        <div>
          <h1 class="section-title">🛡️ Strict Mode Chore Approvals</h1>
          <p class="section-sub">Review submitted chores and proof photos before awarding coins and XP.</p>
        </div>
      </div>
      ${hhSubBar}
      ${renderHouseholdApprovalsSubTab()}`;
  }
  const packsOn = isPackArenaEnabled();
  const players = realPlayers();
  const usersSorted = [...players].sort((a, b) => {
    if (state.leaderSort === 'chores') return b.total_chores_done - a.total_chores_done;
    if (packsOn && state.leaderSort === 'vault') return b.vault_stats.vault_value_pence - a.vault_stats.vault_value_pence;
    const aVal = packsOn ? (a.coins_pence + a.vault_stats.vault_value_pence) : a.coins_pence;
    const bVal = packsOn ? (b.coins_pence + b.vault_stats.vault_value_pence) : b.coins_pence;
    return bVal - aVal;
  });

  const leaderHtml = usersSorted
    .map((usr, idx) => {
      const medal = idx === 0 ? '🥇' : idx === 1 ? '🥈' : idx === 2 ? '🥉' : `#${idx + 1}`;
      const netWorth = packsOn ? (usr.coins_pence + usr.vault_stats.vault_value_pence) : usr.coins_pence;
      const topCards = packsOn ? (usr.top_cards || []) : [];
      const thumbsHtml = topCards.length
        ? `<div class="mini-vault-thumbs">
             ${topCards
               .map(tc => {
                 const fb = cardFallbackDataUri(tc.card_name, tc.set_name);
                 return `<div class="mini-thumb band-${tc.band}" title="${esc(tc.card_name)} (${esc(tc.grade)} • ${gbp(tc.market_value_pence)})" onclick="selectHouseholdPlayerVault(${usr.id}, true)">
                   <img src="${esc(tc.image_url)}" alt="${esc(tc.card_name)}" loading="lazy" onerror="this.onerror=null;this.src='${fb}'" />
                 </div>`;
               })
               .join('')}
             <span class="muted-xs" style="margin-left:3px;">Top ${topCards.length} pull${topCards.length > 1 ? 's' : ''}</span>
           </div>`
        : '';

      return `
        <div class="leader-row" style="flex-wrap:wrap;">
          <div class="leader-rank">${medal}</div>
          <div class="avatar-circle" style="background:${esc(usr.color)}33;border:2px solid ${esc(usr.color)}">${esc(usr.avatar)}</div>
          <div style="flex:1;min-width:160px;">
            <div style="font-weight:800;display:flex;align-items:center;gap:6px;flex-wrap:wrap;">
              <span>${esc(usr.name)}</span>
              ${renderEquippedBadge(usr)}
              <span class="level-pill">Lv ${usr.level}</span>
            </div>
            <div class="muted-xs">🧹 ${usr.total_chores_done} chores • 🔥 ${usr.effective_streak}d${packsOn ? ` • 🎴 ${usr.total_packs_opened} packs • 💎 ${usr.vault_stats.card_count} cards` : ''}</div>
            ${thumbsHtml}
          </div>
          <div style="text-align:right;display:flex;flex-direction:column;align-items:flex-end;gap:6px;">
            <div>
              <div class="mono" style="font-weight:800;color:var(--text-gold);">${gbp(netWorth)}</div>
              ${packsOn ? `<div class="muted-xs">Vault ${gbp(usr.vault_stats.vault_value_pence)}</div>` : `<div class="muted-xs">Coin Balance</div>`}
            </div>
            ${packsOn ? `
              <button class="btn btn-xs ${state.householdVaultUserId === usr.id ? 'btn-primary' : ''}" onclick="selectHouseholdPlayerVault(${usr.id}, true)">
                💎 View Vault (${usr.vault_stats.card_count})
              </button>
              ${
                !isHouseholdAccount() && usr.id !== me?.id
                  ? `<button class="btn btn-xs" onclick="openProposeTradeModal(${usr.id})" title="Propose a card trade or gift with ${esc(usr.name)}">🔄 Trade</button>`
                  : ''
              }
            ` : ''}
          </div>
        </div>`;
    })
    .join('');

  const logFeed = state.logItems !== null ? state.logItems : d.activity;
  const activityHtml = logFeed.length
    ? logFeed
        .map(a => {
          const dt = a.created_at ? new Date(a.created_at + 'Z') : null;
          const ts = dt
            ? dt.toLocaleString([], { month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' })
            : '';
          const typeLabel = String(a.type || 'event').replace(/_/g, ' ');
          return `
            <div class="activity-item">
              <div style="font-size:1.1rem;flex-shrink:0;">${esc(a.user_avatar || '⚡')}</div>
              <div style="flex:1;min-width:0;">
                <div>
                  <span class="activity-type-pill type-${esc(a.type)}">${esc(typeLabel)}</span>
                  ${a.user_badge_icon ? `<span title="Equipped Badge">${esc(a.user_badge_icon)}</span> ` : ''}
                  <span>${esc(a.summary)}</span>
                </div>
                ${a.note ? `<div class="activity-note">📝 ${esc(a.note)}</div>` : ''}
                <div class="muted-xs" style="margin-top:2px;display:flex;align-items:center;gap:8px;flex-wrap:wrap;">
                  <span>${ts}</span>
                  ${
                    !isHouseholdAccount() && Number(a.user_id) !== Number(me?.id) && ['chore', 'chore_split', 'todo', 'pack_pull', 'forge'].includes(a.type)
                      ? `<button type="button" class="btn btn-xs ${a.cheered_by_me ? 'btn-gold' : ''}" style="padding:1px 7px;font-size:0.68rem;" onclick="toggleActivityCheer(${a.id})" title="Send a Cheer!">👏 ${a.cheer_count > 0 ? a.cheer_count : 'Cheer'}</button>`
                      : a.cheer_count > 0
                      ? `<span class="muted-xs" style="font-weight:700;">👏 ${a.cheer_count}</span>`
                      : ''
                  }
                  ${isAdmin() && a.can_undo ? `<button type="button" class="btn btn-xs" style="padding:1px 7px;font-size:0.68rem;" onclick="undoActivityEntry(${a.id})" title="Undo this completion and reverse coins/XP">↩️ Undo</button>` : ''}
                </div>
              </div>
            </div>`;
        })
        .join('')
    : `<div class="muted-xs" style="padding:16px;text-align:center;">No events match this filter yet.</div>`;

  const ht = d.household_totals || {
    total_chores_done: 0, total_packs_opened: 0, total_pack_spent_pence: 0,
    total_pulled_value_pence: 0, total_rewards_bought: 0, total_rewards_spent_pence: 0,
    net_pack_pnl_pence: 0,
  };

  const ledgerRows = players
    .map(usr => {
      const ls = usr.lifetime_stats || {};
      const pnl = ls.net_pack_pnl_pence || 0;
      return `
        <tr>
          <td>
            <div style="display:flex;align-items:center;gap:7px;font-weight:800;">
              <span>${esc(usr.avatar)}</span>
              <span>${esc(usr.name)}</span>
              ${usr.equipped_badge_info ? `<span title="${esc(usr.equipped_badge_info.name)}">${esc(usr.equipped_badge_info.icon)}</span>` : ''}
            </div>
          </td>
          <td class="mono">${ls.total_chores_done || 0}</td>
          ${packsOn ? `
            <td class="mono">${ls.total_packs_opened || 0}</td>
            <td class="mono" style="color:var(--text-red);">${gbp(ls.total_pack_spent_pence || 0)}</td>
            <td class="mono" style="color:var(--text-gold);">${gbp(ls.total_pulled_value_pence || 0)}</td>
            <td class="mono" style="color:${pnl >= 0 ? 'var(--text-green)' : 'var(--text-red)'};font-weight:700;">${pnl >= 0 ? '+' : ''}${gbp(pnl)}</td>
          ` : `
            <td class="mono">🔥 ${usr.effective_streak}d</td>
            <td class="mono">Lv ${usr.level}</td>
            <td class="mono" style="color:var(--text-gold);">${gbp(usr.coins_pence)}</td>
          `}
          <td class="mono">${ls.total_rewards_bought || 0} <span class="muted-xs">(${gbp(ls.total_rewards_spent_pence || 0)})</span></td>
        </tr>`;
    })
    .join('');

  // Player Vault Showcase section
  const selectedPlayer = players.find(u => u.id === state.householdVaultUserId) || players[0];
  const playerPills = players
    .map(usr => `
      <button class="player-vault-pill ${usr.id === selectedPlayer?.id ? 'active' : ''}"
              onclick="selectHouseholdPlayerVault(${usr.id}, false)">
        <span>${esc(usr.avatar)}</span>
        <span>${esc(usr.name)}${usr.id === me?.id ? ' (You)' : ''}</span>
        <span class="mono muted-xs" style="color:${usr.id === selectedPlayer?.id ? 'var(--text-gold)' : 'inherit'};">${gbp(usr.vault_stats.vault_value_pence)}</span>
      </button>`)
    .join('');

  const sortedShowcase = [...state.householdVaultCards];
  if (state.householdVaultSort === 'newest') sortedShowcase.sort((a, b) => b.id - a.id);
  else sortedShowcase.sort((a, b) => b.market_value_pence - a.market_value_pence);

  const showcaseGrid = sortedShowcase.length
    ? `<div class="card-grid">
         ${sortedShowcase
           .map(c => renderCardTile(c, false))
           .join('')}
       </div>`
    : `<div class="card muted" style="text-align:center;padding:34px;">
         ${esc(selectedPlayer?.avatar || '🎴')} <strong>${esc(selectedPlayer?.name || 'This player')}</strong> doesn't have any cards in their Vault yet!
       </div>`;

  return `
    <div class="section-head">
      <div>
        <h1 class="section-title">Household Leaderboard, Totals &amp; Log</h1>
        <p class="section-sub">Track combined household totals, compare every player's pack P&amp;L and rewards, inspect vaults, and browse the complete event log.</p>
      </div>
      ${isAdmin() ? `<button class="btn btn-primary" onclick="switchTab('admin')">⚙️ Open Admin Studio</button>` : ''}
    </div>

    ${hhSubBar}

    <!-- Combined Household Totals -->
    ${packsOn ? `
      <div class="stats-row">
        <div class="stat-tile">
          <div class="stat-tile-label">Total Packs Opened</div>
          <div class="stat-tile-val mono">${ht.total_packs_opened}</div>
        </div>
        <div class="stat-tile">
          <div class="stat-tile-label">Total Spent on Packs</div>
          <div class="stat-tile-val mono" style="color:var(--text-red);">${gbp(ht.total_pack_spent_pence)}</div>
        </div>
        <div class="stat-tile">
          <div class="stat-tile-label">Total Card Value Pulled</div>
          <div class="stat-tile-val mono" style="color:var(--text-gold);">${gbp(ht.total_pulled_value_pence)}</div>
        </div>
        <div class="stat-tile">
          <div class="stat-tile-label">Real-Life Rewards Bought</div>
          <div class="stat-tile-val mono" style="color:var(--text-purple);">${ht.total_rewards_bought} <span class="muted-xs">(${gbp(ht.total_rewards_spent_pence)})</span></div>
        </div>
      </div>
    ` : `
      <div class="stats-row">
        <div class="stat-tile">
          <div class="stat-tile-label">Total Chores Completed</div>
          <div class="stat-tile-val mono" style="color:var(--text-green);">${ht.total_chores_done}</div>
        </div>
        <div class="stat-tile">
          <div class="stat-tile-label">Household Members</div>
          <div class="stat-tile-val mono">${players.length}</div>
        </div>
        <div class="stat-tile">
          <div class="stat-tile-label">Real-Life Rewards Bought</div>
          <div class="stat-tile-val mono" style="color:var(--text-purple);">${ht.total_rewards_bought}</div>
        </div>
        <div class="stat-tile">
          <div class="stat-tile-label">Total Rewards Redeemed</div>
          <div class="stat-tile-val mono" style="color:var(--text-gold);">${gbp(ht.total_rewards_spent_pence)}</div>
        </div>
      </div>
    `}

    ${renderMonthlyGoalsSection(true)}

    <!-- Per-Player Lifetime Ledger -->
    <div class="card" style="margin-bottom:22px;">
      <h2 style="font-size:1.1rem;font-weight:800;margin-bottom:10px;">📊 Lifetime Player Totals</h2>
      <div class="ledger-table-wrap">
        <table class="ledger-table">
          <thead>
            <tr>
              <th>Player</th>
              <th>Chores</th>
              ${packsOn ? `
                <th>Packs</th>
                <th>Pack Spend</th>
                <th>Cards Pulled Value</th>
                <th>Net Pack P&amp;L</th>
              ` : `
                <th>Streak</th>
                <th>Level</th>
                <th>Coins</th>
              `}
              <th>Real-Life Rewards</th>
            </tr>
          </thead>
          <tbody>${ledgerRows}</tbody>
        </table>
      </div>
    </div>

    <div class="two-col" style="margin-bottom:26px;">
      <div class="card">
        <div style="display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:8px;margin-bottom:14px;">
          <h2 style="font-size:1.1rem;font-weight:800;">🏆 Rankings</h2>
          <div style="display:flex;gap:6px;">
            <button class="btn btn-xs ${state.leaderSort === 'net_worth' ? 'btn-gold' : ''}" onclick="setLeaderSort('net_worth')">${packsOn ? 'Net Worth' : 'Coins'}</button>
            ${packsOn ? `<button class="btn btn-xs ${state.leaderSort === 'vault' ? 'btn-gold' : ''}" onclick="setLeaderSort('vault')">Vault</button>` : ''}
            <button class="btn btn-xs ${state.leaderSort === 'chores' ? 'btn-gold' : ''}" onclick="setLeaderSort('chores')">Chores</button>
          </div>
        </div>
        ${leaderHtml}
      </div>

      <div class="card">
        <div style="display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:8px;margin-bottom:10px;">
          <h2 style="font-size:1.1rem;font-weight:800;">📜 Complete Household Log</h2>
          <div style="display:flex;gap:6px;flex-wrap:wrap;">
            <select style="background:var(--input-bg);color:var(--text);border:1px solid var(--border-strong);border-radius:8px;padding:4px 8px;font-size:0.78rem;"
                    onchange="updateLogFilter('user', this.value)">
              <option value="all" ${state.logFilterUser === 'all' ? 'selected' : ''}>All Players</option>
              ${players.map(u => `<option value="${u.id}" ${String(state.logFilterUser) === String(u.id) ? 'selected' : ''}>${esc(u.avatar)} ${esc(u.name)}</option>`).join('')}
            </select>
            <select style="background:var(--input-bg);color:var(--text);border:1px solid var(--border-strong);border-radius:8px;padding:4px 8px;font-size:0.78rem;"
                    onchange="updateLogFilter('cat', this.value)">
              <option value="all" ${state.logFilterCat === 'all' ? 'selected' : ''}>All Events</option>
              <option value="chores" ${state.logFilterCat === 'chores' ? 'selected' : ''}>Chores &amp; Quests</option>
              ${packsOn ? `<option value="packs" ${state.logFilterCat === 'packs' ? 'selected' : ''}>Packs &amp; Pulls</option>` : ''}
              ${packsOn ? `<option value="vault" ${state.logFilterCat === 'vault' ? 'selected' : ''}>Sold / Vaulted</option>` : ''}
              <option value="rewards" ${state.logFilterCat === 'rewards' ? 'selected' : ''}>Real-Life Rewards</option>
              <option value="badges" ${state.logFilterCat === 'badges' ? 'selected' : ''}>Badges &amp; Levels</option>
            </select>
          </div>
        </div>
        <div class="activity-scroll">${activityHtml}</div>
      </div>
    </div>

    ${packsOn ? `
      <!-- Player Card Vault Showcase -->
      <section id="household-vault-showcase">
        <div class="section-head" style="margin-bottom:12px;">
          <div>
            <h2 class="section-title" style="font-size:1.3rem;">
              💎 ${esc(selectedPlayer?.avatar || '')} ${esc(selectedPlayer?.name || 'Player')}'s Card Vault
            </h2>
            <p class="section-sub">
              ${state.householdVaultMeta.count} card${state.householdVaultMeta.count === 1 ? '' : 's'} •
              Portfolio Value: <strong class="mono" style="color:var(--text-gold);">${gbp(state.householdVaultMeta.total_value_pence)}</strong>
              ${selectedPlayer?.vault_stats?.grail_count ? ` • 👑 ${selectedPlayer.vault_stats.grail_count} Grail${selectedPlayer.vault_stats.grail_count > 1 ? 's' : ''}` : ''}
            </p>
          </div>
          <div style="display:flex;gap:6px;">
            <button class="btn btn-xs ${state.householdVaultSort === 'value_desc' ? 'btn-gold' : ''}" onclick="setHouseholdVaultSort('value_desc')">Highest Value</button>
            <button class="btn btn-xs ${state.householdVaultSort === 'newest' ? 'btn-gold' : ''}" onclick="setHouseholdVaultSort('newest')">Newest</button>
          </div>
        </div>

        <div class="player-vault-pills">${playerPills}</div>
        ${showcaseGrid}
      </section>
    ` : ''}
  `;
}

async function updateLogFilter(kind, value) {
  if (kind === 'user') state.logFilterUser = value;
  else state.logFilterCat = value;
  await fetchFilteredActivityLog();
  renderCurrentTab();
}

async function selectHouseholdPlayerVault(userId, scrollIntoView = false) {
  await fetchHouseholdPlayerVault(userId);
  renderCurrentTab();
  if (scrollIntoView) {
    document.getElementById('household-vault-showcase')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  }
}

function setHouseholdVaultSort(sort) {
  state.householdVaultSort = sort;
  renderCurrentTab();
}

function setLeaderSort(mode) {
  state.leaderSort = mode;
  renderCurrentTab();
}

// ============================================================================
// TAB 7: ADMIN STUDIO (PULL RATES, PACKS/POOLS, TIDYQUEST IMPORT, ACCOUNTS)
// ============================================================================
function renderAdminView() {
  const packsOn = isPackArenaEnabled();
  let sub = state.adminSubTab;
  if (!packsOn && (sub === 'odds' || sub === 'packs')) {
    sub = 'accounts';
    state.adminSubTab = 'accounts';
  }
  let bodyHtml = '';
  if (sub === 'odds' && packsOn) bodyHtml = renderAdminOddsTab();
  else if (sub === 'packs' && packsOn) bodyHtml = renderAdminPacksTab();
  else if (sub === 'goals') bodyHtml = renderAdminGoalsTab();
  else if (sub === 'import') bodyHtml = renderAdminImportTab();
  else if (sub === 'homeassistant') bodyHtml = renderAdminHomeAssistantTab();
  else if (sub === 'alerts') bodyHtml = renderAdminAlertsBackupTab();
  else if (sub === 'households' && state.data?.is_server_admin) bodyHtml = renderAdminHouseholdsTab();
  else bodyHtml = renderAdminAccountsTab();

  return `
    <div class="section-head">
      <div>
        <h1 class="section-title">⚙️ Admin Studio</h1>
        <p class="section-sub">${packsOn ? 'Configure pull rates, packs, monthly co-op goal pool, achievements, level milestones, Home Assistant, webhook alerts, backups, TidyQuest imports &amp; accounts.' : 'Configure household mode, goals, badges, level milestones, Home Assistant, alerts, resets, backups, TidyQuest imports &amp; accounts.'}</p>
      </div>
      ${typeof renderAdminVersionPill === 'function' ? renderAdminVersionPill() : ''}
    </div>

    <div class="admin-tabs">
      ${packsOn ? `<button class="btn ${sub === 'odds' ? 'btn-primary' : ''}" onclick="setAdminSubTab('odds')">🎲 Pull Rates &amp; Odds</button>` : ''}
      ${packsOn ? `<button class="btn ${sub === 'packs' ? 'btn-primary' : ''}" onclick="setAdminSubTab('packs')">🎴 Packs &amp; Pulls</button>` : ''}
      <button class="btn ${sub === 'goals' ? 'btn-primary' : ''}" onclick="setAdminSubTab('goals')">🎯 Goals, Badges &amp; Milestones</button>
      <button class="btn ${sub === 'homeassistant' ? 'btn-primary' : ''}" onclick="setAdminSubTab('homeassistant')">🏠 Home Assistant</button>
      <button class="btn ${sub === 'alerts' ? 'btn-primary' : ''}" onclick="setAdminSubTab('alerts')">🔔 Alerts, Reset &amp; Backups</button>
      <button class="btn ${sub === 'import' ? 'btn-primary' : ''}" onclick="setAdminSubTab('import')">📥 Import TidyQuest</button>
      <button class="btn ${sub === 'accounts' ? 'btn-primary' : ''}" onclick="setAdminSubTab('accounts')">👥 Accounts &amp; Settings</button>
      ${state.data?.is_server_admin ? `<button class="btn ${sub === 'households' ? 'btn-primary' : ''}" onclick="setAdminSubTab('households')">🏘️ Households (${(state.data.households || []).length})</button>` : ''}
    </div>

    ${bodyHtml}
  `;
}

async function setAdminSubTab(sub) {
  state.adminSubTab = sub;
  if (sub === 'packs') await fetchAdminPacks();
  renderCurrentTab();
}

function renderAdminOddsTab() {
  const vols = state.data.volatility_profiles || [];
  const editors = vols
    .map(v => {
      const totalW = BAND_META.reduce((s, b) => s + (Number(v.weights?.[b.id]) || 0), 0);
      const rows = BAND_META.map(b => {
        const w = Number(v.weights?.[b.id] ?? 0);
        const m = v.multipliers?.[b.id] || { minMult: 0.2, maxMult: 1.0 };
        return `
          <div class="odds-editor-grid">
            <span class="band-pill band-bg-${b.id}">${b.label}</span>
            <input type="number" step="any" min="0" max="100" name="w_${b.id}" value="${w}" oninput="recalcOddsTotal('${v.id}', this.form)" />
            <input type="number" step="any" min="0.01" name="min_${b.id}" value="${m.minMult}" />
            <input type="number" step="any" min="0.01" name="max_${b.id}" value="${m.maxMult}" />
          </div>`;
      }).join('');

      return `
        <form class="card" onsubmit="saveVolatilityConfig(event, '${v.id}')">
          <div style="display:flex;justify-content:space-between;align-items:center;gap:10px;margin-bottom:12px;">
            <div>
              <h3 style="font-size:1.1rem;font-weight:800;">${esc(v.name)} Volatility</h3>
              <div class="muted-xs">${esc(v.tagline)}</div>
            </div>
            <div class="mono" id="odds-sum-${v.id}" style="font-weight:800;color:${Math.abs(totalW - 100) < 0.2 ? 'var(--text-green)' : 'var(--text-gold)'};">
              Total: ${totalW.toFixed(1)}%
            </div>
          </div>

          <div class="odds-editor-grid muted-xs" style="font-weight:700;margin-bottom:6px;">
            <span>Band</span>
            <span>Pull Chance (%)</span>
            <span>Min Value (×Pack)</span>
            <span>Max Value (×Pack)</span>
          </div>
          ${rows}

          <div style="margin-top:12px;display:flex;justify-content:flex-end;">
            <button type="submit" class="btn btn-gold btn-sm">💾 Save ${esc(v.name)} Rates</button>
          </div>
        </form>`;
    })
    .join('');

  return `
    <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:14px;flex-wrap:wrap;gap:10px;">
      <div class="muted-xs">Adjust probabilities (%) and value multipliers for each CrownCards volatility mode. Changes take effect immediately!</div>
      <button class="btn btn-danger btn-sm" onclick="resetPackDefaults()">↺ Reset All Packs &amp; Rates to Defaults</button>
    </div>
    <div class="admin-panel-grid">${editors}</div>
  `;
}

function recalcOddsTotal(volId, form) {
  let sum = 0;
  for (const b of BAND_META) {
    sum += Number(form.elements[`w_${b.id}`]?.value) || 0;
  }
  const el = document.getElementById(`odds-sum-${volId}`);
  if (el) {
    el.textContent = `Total: ${sum.toFixed(1)}%`;
    el.style.color = Math.abs(sum - 100) < 0.2 ? 'var(--text-green)' : 'var(--text-gold)';
  }
}

async function saveVolatilityConfig(e, volId) {
  e.preventDefault();
  const fd = new FormData(e.target);
  const weights = {};
  const multipliers = {};
  for (const b of BAND_META) {
    weights[b.id] = Number(fd.get(`w_${b.id}`)) || 0;
    multipliers[b.id] = {
      minMult: Number(fd.get(`min_${b.id}`)) || 0.2,
      maxMult: Number(fd.get(`max_${b.id}`)) || 1.0,
    };
  }
  try {
    await api(`/api/admin/volatilities/${volId}`, {
      method: 'PUT',
      body: JSON.stringify({ weights, multipliers }),
    });
    toast(`Saved ${volId.toUpperCase()} pull rates!`, 'gold');
    await refreshAll(true);
  } catch (err) {
    toast(err.message, 'error');
  }
}

function renderAdminPacksTab() {
  const packs = state.adminPacks.length ? state.adminPacks : (state.data.all_packs || state.data.packs);

  const rows = packs
    .map(p => {
      const customCount = (p.custom_card_ids || []).length;
      return `
        <div class="leader-row" style="justify-content:space-between;flex-wrap:wrap;">
          <div style="display:flex;align-items:center;gap:12px;">
            <div class="room-icon" style="background:${p.gradient};font-size:1.35rem;">${esc(p.icon)}</div>
            <div>
              <div style="font-weight:800;">
                ${esc(p.name)} <span class="reward-chip mono">${gbp(p.price_pence)}</span>
                ${p.is_active ? '' : '<span class="status-badge status-refunded">DISABLED</span>'}
              </div>
              <div class="muted-xs">
                Tier: <strong>${esc((p.pull_tier || 'basic').toUpperCase())}</strong> •
                Pool: <code>${esc(p.pool_filter || 'ALL')}</code> •
                Slab Boost: <strong>${Math.round((p.slab_chance_boost || 0) * 100)}%</strong> •
                Pinned: <strong>${customCount}</strong>
              </div>
            </div>
          </div>
          <div style="display:flex;gap:6px;">
            <button class="btn btn-sm btn-primary" onclick="openEditPackModal('${esc(p.id)}')">✏️ Edit Pack &amp; Pulls</button>
            <button class="btn btn-xs btn-danger" onclick="deletePack('${esc(p.id)}')">🗑️</button>
          </div>
        </div>`;
    })
    .join('');

  return `
    <div class="card">
      <div style="display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:10px;margin-bottom:14px;">
        <div>
          <h2 style="font-size:1.15rem;font-weight:800;">🎴 Manage Packs &amp; Custom Card Pools</h2>
          <div class="muted-xs">Edit prices, restrict a pack to a specific era/set, or pin specific Pokémon chase cards from all ${state.data.catalog_count.toLocaleString()} cards!</div>
        </div>
        <button class="btn btn-gold btn-sm" onclick="openCreatePackModal()">+ New Custom Pack</button>
      </div>
      ${rows}
    </div>
  `;
}

function renderAdminGoalsTab() {
  const d = state.data;
  const templates = d.admin_monthly_templates || [];
  const achievements = d.admin_achievements || [];
  const milestones = d.level_milestones || [];

  const tmplRows = templates
    .map(t => `
      <div class="leader-row" style="justify-content:space-between;flex-wrap:wrap;${t.is_active ? '' : 'opacity:0.55;'}">
        <div style="display:flex;align-items:center;gap:10px;flex:1;min-width:220px;">
          <span style="font-size:1.35rem;">${esc(t.icon)}</span>
          <div>
            <div style="font-weight:800;">
              ${esc(t.title)}
              <span class="tag-pill ${t.category === 'pact' ? 'tag-weekly' : 'tag-daily'}">${esc(t.category)}</span>
              ${t.is_active ? '' : '<span class="status-badge status-refunded">DISABLED</span>'}
            </div>
            <div class="muted-xs">
              Rule: <code>${esc(t.rule_type)}</code> • Target: <strong>${t.target}</strong> •
              Reward: <strong class="mono">${gbp(t.reward_coins_pence)}</strong> + ${t.reward_pack_count}× 80p packs + ${t.reward_xp} XP
            </div>
          </div>
        </div>
        <button class="btn btn-xs" onclick="openEditMonthlyTemplateModal(${t.id})">✏️ Edit</button>
      </div>`)
    .join('');

  const achRows = achievements
    .map(a => `
      <div class="leader-row" style="justify-content:space-between;flex-wrap:wrap;${a.is_active ? '' : 'opacity:0.55;'}">
        <div style="display:flex;align-items:center;gap:10px;flex:1;min-width:220px;">
          <span style="font-size:1.3rem;">${esc(a.icon)}</span>
          <div>
            <div style="font-weight:800;">
              ${esc(a.name)}
              <span class="tag-pill ${a.scope === 'weekly' ? 'tag-daily' : 'tag-one_off'}">${esc(a.scope)}</span>
              ${a.is_active ? '' : '<span class="status-badge status-refunded">DISABLED</span>'}
            </div>
            <div class="muted-xs">
              Metric: <code>${esc(a.metric)}</code> • Target: <strong>${a.is_currency ? gbp(a.target) : a.target}</strong> •
              Bonus: <strong class="mono">+${gbp(a.reward_pence)}</strong>
            </div>
          </div>
        </div>
        <button class="btn btn-xs" onclick="openEditAchievementModal('${esc(a.id)}')">✏️ Edit</button>
      </div>`)
    .join('');

  const msRows = milestones
    .map(m => `
      <div class="leader-row" style="justify-content:space-between;flex-wrap:wrap;">
        <div style="display:flex;align-items:center;gap:10px;flex:1;min-width:220px;">
          <span class="level-pill">Lv ${m.level}</span>
          <div>
            <div style="font-weight:800;">${esc(m.title)}</div>
            <div class="muted-xs">
              ${esc(m.perk)}
              ${m.free_pack_count != null ? ` • Daily Packs: <strong>${m.free_pack_count}×</strong>` : ''}
              ${m.spin_tier != null ? ` • Wheel Tier: <strong>${m.spin_tier}</strong>` : ''}
            </div>
          </div>
        </div>
        <button class="btn btn-xs" onclick="openEditMilestoneModal(${m.id})">✏️ Edit</button>
      </div>`)
    .join('');

  return `
    <div class="admin-panel-grid">
      <div class="card">
        <div style="display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:10px;margin-bottom:12px;">
          <div>
            <h2 style="font-size:1.12rem;font-weight:800;">🤝 Monthly Co-Op Goal Pool (${templates.filter(t=>t.is_active).length} active)</h2>
            <div class="muted-xs">3 random goals are picked from this pool at the start of every new month (active month goals cannot be rerolled).</div>
          </div>
          <button class="btn btn-gold btn-sm" onclick="openEditMonthlyTemplateModal(null)">+ Add Monthly Goal</button>
        </div>
        ${tmplRows}
      </div>

      <div class="card">
        <div style="display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:10px;margin-bottom:12px;">
          <div>
            <h2 style="font-size:1.12rem;font-weight:800;">🏅 Weekly Goals &amp; Lifetime Badges (${achievements.length})</h2>
            <div class="muted-xs">Edit targets, coin bonuses, icons, or add brand-new weekly goals and displayable badges.</div>
          </div>
          <button class="btn btn-primary btn-sm" onclick="openEditAchievementModal(null)">+ Add Badge / Goal</button>
        </div>
        ${achRows}
      </div>

      <div class="card">
        <div style="display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:10px;margin-bottom:12px;">
          <div>
            <h2 style="font-size:1.12rem;font-weight:800;">📈 Level Progression Milestones (${milestones.length})</h2>
            <div class="muted-xs">Customize level titles, perks, daily free pack counts, and daily wheel unlock tiers.</div>
          </div>
          <button class="btn btn-sm" onclick="openEditMilestoneModal(null)">+ Add Level Milestone</button>
        </div>
        ${msRows}
      </div>
    </div>
  `;
}

function openEditMonthlyTemplateModal(id) {
  const isNew = id === null;
  const t = isNew
    ? {
        icon: '🤝', title: '', description: '', break_rule: '',
        category: 'pact', rule_type: 'no_zero_hp', target: 30,
        reward_coins_pence: 150, reward_pack_count: 2, reward_xp: 120, is_active: true,
      }
    : (state.data.admin_monthly_templates || []).find(x => x.id === id);
  if (!t) return;

  const ruleOpts = (state.data.monthly_rule_types || [])
    .map(r => `<option value="${esc(r.id)}" ${t.rule_type === r.id ? 'selected' : ''}>${esc(r.label)}</option>`)
    .join('');

  openModal(`
    <h2 style="font-family:'Space Grotesk',sans-serif;margin-bottom:12px;">${isNew ? '+ Add Monthly Co-Op Goal' : '✏️ Edit Monthly Co-Op Goal'}</h2>
    <form onsubmit="submitMonthlyTemplate(event, ${isNew ? 'null' : t.id})">
      <div class="form-row">
        <div class="form-group">
          <label>Title</label>
          <input name="title" value="${esc(t.title)}" placeholder="e.g. Zero Neglect Pact" required />
        </div>
        <div class="form-group">
          <label>Icon Emoji</label>
          ${renderEmojiPickerField('icon', t.icon, 'badges')}
        </div>
      </div>
      <div class="form-group">
        <label>Rule Engine (How progress &amp; breaking are checked)</label>
        <select name="rule_type">${ruleOpts}</select>
      </div>
      <div class="form-row">
        <div class="form-group">
          <label>Category</label>
          <select name="category">
            <option value="pact" ${t.category === 'pact' ? 'selected' : ''}>Breakable Pact</option>
            <option value="grind" ${t.category === 'grind' ? 'selected' : ''}>Team Grind</option>
          </select>
        </div>
        <div class="form-group">
          <label>Target Count</label>
          <input name="target" type="number" min="1" value="${t.target}" required />
        </div>
      </div>
      <div class="form-group">
        <label>Description</label>
        <input name="description" value="${esc(t.description)}" required />
      </div>
      <div class="form-group">
        <label>Break Rule Text</label>
        <input name="break_rule" value="${esc(t.break_rule)}" required />
      </div>
      <div class="form-row">
        <div class="form-group">
          <label>Reward Coins Each (£)</label>
          <input name="reward_gbp" type="number" step="0.01" min="0" value="${(t.reward_coins_pence / 100).toFixed(2)}" required />
        </div>
        <div class="form-group">
          <label>Free 80p Packs Each</label>
          <input name="reward_pack_count" type="number" min="0" max="10" value="${t.reward_pack_count}" required />
        </div>
      </div>
      <div class="form-row">
        <div class="form-group">
          <label>Bonus XP Each</label>
          <input name="reward_xp" type="number" min="0" value="${t.reward_xp}" required />
        </div>
        <div class="form-group">
          <label>In Monthly Random Pool</label>
          <select name="is_active">
            <option value="1" ${t.is_active ? 'selected' : ''}>Active (Can be picked)</option>
            <option value="0" ${!t.is_active ? 'selected' : ''}>Disabled</option>
          </select>
        </div>
      </div>
      <div style="display:flex;justify-content:space-between;align-items:center;margin-top:14px;">
        ${!isNew ? `<button type="button" class="btn btn-danger btn-sm" onclick="deleteMonthlyTemplate(${t.id})">Delete</button>` : '<span></span>'}
        <div style="display:flex;gap:8px;">
          <button type="button" class="btn" onclick="closeModal()">Cancel</button>
          <button type="submit" class="btn btn-gold">Save</button>
        </div>
      </div>
    </form>
  `);
}

async function submitMonthlyTemplate(e, id) {
  e.preventDefault();
  const fd = new FormData(e.target);
  const payload = {
    title: fd.get('title'),
    icon: fd.get('icon'),
    rule_type: fd.get('rule_type'),
    category: fd.get('category'),
    target: Number(fd.get('target')),
    description: fd.get('description'),
    break_rule: fd.get('break_rule'),
    reward_coins_pence: Math.round(Number(fd.get('reward_gbp')) * 100),
    reward_pack_count: Number(fd.get('reward_pack_count')),
    reward_xp: Number(fd.get('reward_xp')),
    is_active: fd.get('is_active') === '1',
  };
  try {
    if (id === null) {
      await api('/api/admin/monthly-templates', { method: 'POST', body: JSON.stringify(payload) });
      toast('Monthly goal added to pool!', 'gold');
    } else {
      await api(`/api/admin/monthly-templates/${id}`, { method: 'PATCH', body: JSON.stringify(payload) });
      toast('Monthly goal updated!', 'gold');
    }
    closeModal();
    await refreshAll(true);
  } catch (err) {
    toast(err.message, 'error');
  }
}

async function deleteMonthlyTemplate(id) {
  if (!confirm('Remove this goal from the monthly random pool?')) return;
  try {
    await api(`/api/admin/monthly-templates/${id}`, { method: 'DELETE' });
    closeModal();
    toast('Monthly goal template deleted');
    await refreshAll(true);
  } catch (err) {
    toast(err.message, 'error');
  }
}

function openEditAchievementModal(id) {
  const isNew = id === null;
  const a = isNew
    ? { icon: '🏅', name: '', description: '', scope: 'weekly', metric: 'weekly_packs', target: 10, reward_pence: 50, is_active: true }
    : (state.data.admin_achievements || []).find(x => x.id === id);
  if (!a) return;

  const metricOpts = (state.data.achievement_metrics || [])
    .map(m => `<option value="${esc(m.id)}" ${a.metric === m.id ? 'selected' : ''}>${esc(m.label)}</option>`)
    .join('');

  openModal(`
    <h2 style="font-family:'Space Grotesk',sans-serif;margin-bottom:12px;">${isNew ? '+ Add Badge / Goal' : '✏️ Edit Badge / Goal'}</h2>
    <form onsubmit="submitAchievementConfig(event, ${isNew ? 'null' : `'${esc(a.id)}'`})">
      <div class="form-row">
        <div class="form-group">
          <label>Name</label>
          <input name="name" value="${esc(a.name)}" placeholder="e.g. Weekly Ripper" required />
        </div>
        <div class="form-group">
          <label>Badge Emoji</label>
          ${renderEmojiPickerField('icon', a.icon, 'badges')}
        </div>
      </div>
      <div class="form-group">
        <label>Description</label>
        <input name="description" value="${esc(a.description)}" required />
      </div>
      <div class="form-row">
        <div class="form-group">
          <label>Type</label>
          <select name="scope">
            <option value="weekly" ${a.scope === 'weekly' ? 'selected' : ''}>Repeatable Weekly Goal</option>
            <option value="lifetime" ${a.scope === 'lifetime' ? 'selected' : ''}>Lifetime Milestone Badge</option>
          </select>
        </div>
        <div class="form-group">
          <label>Tracked Metric</label>
          <select name="metric">${metricOpts}</select>
        </div>
      </div>
      <div class="form-row">
        <div class="form-group">
          <label>Target Value (pence if Vault £)</label>
          <input name="target" type="number" min="1" value="${a.target}" required />
        </div>
        <div class="form-group">
          <label>Coin Bonus (£ GBP)</label>
          <input name="reward_gbp" type="number" step="0.01" min="0" value="${(a.reward_pence / 100).toFixed(2)}" required />
        </div>
      </div>
      <div class="form-group">
        <label>Status</label>
        <select name="is_active">
          <option value="1" ${a.is_active ? 'selected' : ''}>Active</option>
          <option value="0" ${!a.is_active ? 'selected' : ''}>Disabled</option>
        </select>
      </div>
      <div style="display:flex;justify-content:space-between;align-items:center;margin-top:14px;">
        ${!isNew ? `<button type="button" class="btn btn-danger btn-sm" onclick="deleteAchievementConfig('${esc(a.id)}')">Delete</button>` : '<span></span>'}
        <div style="display:flex;gap:8px;">
          <button type="button" class="btn" onclick="closeModal()">Cancel</button>
          <button type="submit" class="btn btn-primary">Save</button>
        </div>
      </div>
    </form>
  `);
}

async function submitAchievementConfig(e, id) {
  e.preventDefault();
  const fd = new FormData(e.target);
  const payload = {
    name: fd.get('name'),
    icon: fd.get('icon'),
    description: fd.get('description'),
    scope: fd.get('scope'),
    metric: fd.get('metric'),
    target: Number(fd.get('target')),
    reward_pence: Math.round(Number(fd.get('reward_gbp')) * 100),
    is_active: fd.get('is_active') === '1',
  };
  try {
    if (id === null) {
      await api('/api/admin/achievements', { method: 'POST', body: JSON.stringify(payload) });
      toast('Badge / Goal created!', 'gold');
    } else {
      await api(`/api/admin/achievements/${id}`, { method: 'PATCH', body: JSON.stringify(payload) });
      toast('Badge / Goal updated!', 'gold');
    }
    closeModal();
    await refreshAll(true);
  } catch (err) {
    toast(err.message, 'error');
  }
}

async function deleteAchievementConfig(id) {
  if (!confirm('Delete this achievement/badge?')) return;
  try {
    await api(`/api/admin/achievements/${id}`, { method: 'DELETE' });
    closeModal();
    toast('Achievement deleted');
    await refreshAll(true);
  } catch (err) {
    toast(err.message, 'error');
  }
}

function openEditMilestoneModal(id) {
  const isNew = id === null;
  const m = isNew
    ? { level: 10, title: '', perk: '', free_pack_count: '', spin_tier: '' }
    : (state.data.level_milestones || []).find(x => x.id === id);
  if (!m) return;

  openModal(`
    <h2 style="font-family:'Space Grotesk',sans-serif;margin-bottom:12px;">${isNew ? '+ Add Level Milestone' : `✏️ Edit Level ${m.level} Milestone`}</h2>
    <form onsubmit="submitMilestoneConfig(event, ${isNew ? 'null' : m.id})">
      <div class="form-row">
        <div class="form-group">
          <label>Level Number</label>
          <input name="level" type="number" min="1" max="100" value="${m.level}" required />
        </div>
        <div class="form-group">
          <label>Milestone Title</label>
          <input name="title" value="${esc(m.title)}" placeholder="e.g. Gym Challenger" required />
        </div>
      </div>
      <div class="form-group">
        <label>Perk Description</label>
        <input name="perk" value="${esc(m.perk || '')}" required />
      </div>
      <div class="form-row">
        <div class="form-group">
          <label>Daily Free 80p Packs (0–10)</label>
          <input name="free_pack_count" type="number" min="0" max="10" value="${m.free_pack_count ?? ''}" placeholder="Leave blank if unchanged" />
        </div>
        <div class="form-group">
          <label>Daily Wheel Tier (0=Locked, 1–4)</label>
          <input name="spin_tier" type="number" min="0" max="4" value="${m.spin_tier ?? ''}" placeholder="Leave blank if unchanged" />
        </div>
      </div>
      <div style="display:flex;justify-content:space-between;align-items:center;margin-top:14px;">
        ${!isNew ? `<button type="button" class="btn btn-danger btn-sm" onclick="deleteMilestoneConfig(${m.id})">Delete</button>` : '<span></span>'}
        <div style="display:flex;gap:8px;">
          <button type="button" class="btn" onclick="closeModal()">Cancel</button>
          <button type="submit" class="btn btn-primary">Save</button>
        </div>
      </div>
    </form>
  `);
}

async function submitMilestoneConfig(e, id) {
  e.preventDefault();
  const fd = new FormData(e.target);
  const fpc = fd.get('free_pack_count');
  const st = fd.get('spin_tier');
  const payload = {
    level: Number(fd.get('level')),
    title: fd.get('title'),
    perk: fd.get('perk'),
    free_pack_count: fpc === '' ? null : Number(fpc),
    spin_tier: st === '' ? null : Number(st),
  };
  try {
    if (id === null) {
      await api('/api/admin/milestones', { method: 'POST', body: JSON.stringify(payload) });
      toast('Level milestone added!', 'gold');
    } else {
      await api(`/api/admin/milestones/${id}`, { method: 'PATCH', body: JSON.stringify(payload) });
      toast('Level milestone updated!', 'gold');
    }
    closeModal();
    await refreshAll(true);
  } catch (err) {
    toast(err.message, 'error');
  }
}

async function deleteMilestoneConfig(id) {
  if (!confirm('Delete this level milestone?')) return;
  try {
    await api(`/api/admin/milestones/${id}`, { method: 'DELETE' });
    closeModal();
    toast('Milestone deleted');
    await refreshAll(true);
  } catch (err) {
    toast(err.message, 'error');
  }
}

function renderAdminImportTab() {
  return `
    <div class="two-col">
      <div class="card">
        <h2 style="font-size:1.15rem;font-weight:800;margin-bottom:6px;">📥 Import Existing TidyQuest Setup</h2>
        <p class="muted-xs" style="line-height:1.5;margin-bottom:16px;">
          Bring over your existing household rooms, chores (with intervals, effort &amp; last-completed timestamps), real-life rewards, and members from TidyQuest!
          Supports <strong>both</strong> TidyQuest's JSON backup (<code>Settings → Export Data → tidyquest-backup.json</code>) <strong>and</strong> a raw <code>tidyquest.db</code> SQLite file.
        </p>

        <form id="tq-import-form" onsubmit="submitTidyQuestImport(event)">
          <div class="form-group">
            <label>Select TidyQuest File (.json or .db)</label>
            <input id="tq-file-input" type="file" accept=".json,.db,.sqlite,.sqlite3" required />
          </div>

          <div class="form-row">
            <div class="form-group">
              <label>GBP Pence per 1 TidyQuest Coin</label>
              <input name="pence_per_tq_coin" type="number" min="1" max="500" value="10" required />
              <div class="muted-xs" style="margin-top:3px;">e.g. 10p → a 10-coin TidyQuest chore pays £1.00</div>
            </div>
            <div class="form-group">
              <label>Temp Password for Imported Members</label>
              <input name="default_member_password" type="text" value="housequest" minlength="4" required />
              <div class="muted-xs" style="margin-top:3px;">Your own admin password is always kept</div>
            </div>
          </div>

          <div class="form-group" style="display:flex;align-items:center;gap:8px;">
            <input id="tq-replace" name="replace_existing" type="checkbox" checked style="width:auto;" />
            <label for="tq-replace" style="margin:0;">Replace current starter rooms, chores &amp; reward shop items</label>
          </div>

          <button id="tq-import-btn" type="submit" class="btn btn-gold" style="width:100%;padding:12px;">
            📥 Import TidyQuest Setup Now
          </button>
        </form>
      </div>

      <div class="card">
        <h2 style="font-size:1.1rem;font-weight:800;margin-bottom:10px;">How to Export from TidyQuest</h2>
        <ol style="padding-left:18px;display:grid;gap:10px;font-size:0.86rem;color:var(--text-muted);line-height:1.5;">
          <li>Open your existing <strong>TidyQuest</strong> instance as an Admin/Parent.</li>
          <li>Go to <strong>Settings → Export Data</strong> and download <code>tidyquest-backup.json</code>.</li>
          <li><em>Or</em> grab your SQLite database file directly from <code>data/tidyquest.db</code>.</li>
          <li>Upload either file on the left — HouseQuest automatically maps:
            <ul style="margin-top:6px;padding-left:18px;">
              <li><strong>Rooms</strong> (with matching icons &amp; order)</li>
              <li><strong>Tasks</strong> (frequency, effort/custom coins, notes &amp; last completion HP!)</li>
              <li><strong>On-demand tasks</strong> → One-Off To-Dos</li>
              <li><strong>TidyQuest Rewards</strong> → HouseQuest Reward Shop</li>
              <li><strong>Users</strong> (coin balances, streaks &amp; XP carry over!)</li>
            </ul>
          </li>
        </ol>
      </div>
    </div>
  `;
}

function renderAdminHomeAssistantTab() {
  const haKey = state.data?.ha_api_key || '';
  const serverUrl = window.location.origin;
  const sampleDashboardYaml = `type: vertical-stack
cards:
  - type: entities
    title: ⚡ HouseQuest — Who Completed the Task?
    entities:
      - entity: select.housequest_active_player
        name: Completed By
      - entity: select.housequest_split_partner
        name: Split 50/50 With (Optional)
      - entity: text.housequest_completion_note
        name: Completion Note (Optional)
  - type: horizontal-stack
    cards:
      - type: gauge
        entity: sensor.housequest_house_cleanliness
        name: House Cleanliness
        severity:
          green: 65
          yellow: 35
          red: 0
      - type: entity
        entity: sensor.housequest_critical_tasks
        name: Critical Tasks
  - type: iframe
    url: ${serverUrl}
    aspect_ratio: 120%`;

  return `
    <div class="two-col">
      <div class="card">
        <h2 style="font-size:1.15rem;font-weight:800;margin-bottom:6px;">🏠 Home Assistant Custom Integration</h2>
        <p class="muted-xs" style="line-height:1.5;margin-bottom:14px;">
          Connect HouseQuest directly to Home Assistant to monitor room HP, player balances, critical chore alerts, and complete chores or quests as <strong>any household member</strong> from a single dashboard — no switching accounts or logging in!
        </p>

        <div class="form-group">
          <label>HouseQuest Server URL (paste into Home Assistant)</label>
          <div style="display:flex;gap:8px;">
            <input id="ha-url-display" type="text" value="${esc(serverUrl)}" readonly class="mono" />
            <button type="button" class="btn btn-sm" onclick="copyTextField('ha-url-display', 'Server URL copied!')">📋 Copy</button>
          </div>
        </div>

        <div class="form-group">
          <label>Home Assistant Integration API Key</label>
          ${
            haKey
              ? `<div style="display:flex;gap:8px;flex-wrap:wrap;">
                   <input id="ha-key-display" type="text" value="${esc(haKey)}" readonly class="mono" style="flex:1;min-width:200px;" />
                   <button type="button" class="btn btn-gold btn-sm" onclick="copyTextField('ha-key-display', 'API Key copied!')">📋 Copy Key</button>
                 </div>
                 <div style="display:flex;gap:8px;flex-wrap:wrap;margin-top:10px;">
                   <button type="button" class="btn btn-sm" onclick="generateHaApiKey(true)">🔄 Rotate Key</button>
                   <button type="button" class="btn btn-danger btn-sm" onclick="revokeHaApiKey()">🗑️ Revoke Key</button>
                 </div>`
              : `<div class="muted-xs" style="margin-bottom:10px;">No API key generated yet. Generate a key to enable the Home Assistant plugin.</div>
                 <button type="button" class="btn btn-primary" onclick="generateHaApiKey(false)">🔑 Generate Home Assistant API Key</button>`
          }
        </div>

        <div style="border-top:1px solid var(--border);padding-top:12px;margin-top:14px;">
          <strong style="font-size:0.88rem;">Quick Install in Home Assistant</strong>
          <ol class="muted-xs" style="margin:8px 0 0 18px;line-height:1.65;">
            <li>Install via <strong>HACS → Custom Repositories</strong> (add your HouseQuest GitHub repo as an <em>Integration</em>) OR copy <code>custom_components/housequest</code> into your HA <code>config/custom_components/</code> folder.</li>
            <li>Restart Home Assistant.</li>
            <li>Go to <strong>Settings → Devices &amp; Services → + Add Integration → HouseQuest</strong>.</li>
            <li>Paste the <strong>Server URL</strong> and <strong>API Key</strong> above!</li>
          </ol>
        </div>
      </div>

      <div class="card">
        <h2 style="font-size:1.15rem;font-weight:800;margin-bottom:6px;">📋 Sample Lovelace Dashboard Card</h2>
        <p class="muted-xs" style="line-height:1.5;margin-bottom:10px;">
          Pick who completed the task with <code>select.housequest_active_player</code>, optionally pick a 50/50 split partner &amp; note, and tap any chore button entity — or embed the full Pack Ripper app below it!
        </p>
        <textarea id="ha-yaml-sample" rows="16" readonly class="mono" style="font-size:0.76rem;line-height:1.45;width:100%;">${esc(sampleDashboardYaml)}</textarea>
        <div style="display:flex;justify-content:flex-end;margin-top:8px;">
          <button type="button" class="btn btn-sm" onclick="copyTextField('ha-yaml-sample', 'Dashboard YAML copied!')">📋 Copy Dashboard YAML</button>
        </div>
      </div>
    </div>
  `;
}

async function generateHaApiKey(isRotate) {
  if (isRotate && !confirm('Rotate API key? Home Assistant will need the new key to reconnect.')) return;
  try {
    const res = await api('/api/admin/ha-key/generate', { method: 'POST', body: '{}' });
    state.data.ha_api_key = res.ha_api_key;
    toast(isRotate ? 'Home Assistant API key rotated!' : 'Home Assistant API key generated!', 'gold');
    renderCurrentTab();
  } catch (err) {
    toast(err.message, 'error');
  }
}

async function revokeHaApiKey() {
  if (!confirm('Revoke the Home Assistant API key? Home Assistant will stop syncing until you generate a new key.')) return;
  try {
    await api('/api/admin/ha-key', { method: 'DELETE' });
    state.data.ha_api_key = '';
    toast('Home Assistant API key revoked.');
    renderCurrentTab();
  } catch (err) {
    toast(err.message, 'error');
  }
}

function copyTextField(elId, msg) {
  const el = document.getElementById(elId);
  if (!el) return;
  if (navigator.clipboard && navigator.clipboard.writeText) {
    navigator.clipboard.writeText(el.value).then(() => toast(msg || 'Copied!')).catch(() => {
      el.select();
      document.execCommand('copy');
      toast(msg || 'Copied!');
    });
  } else {
    el.select();
    document.execCommand('copy');
    toast(msg || 'Copied!');
  }
}

function renderAdminAccountsTab() {
  const d = state.data;
  const usersRows = d.users
    .map(
      usr => `
      <div class="leader-row" style="justify-content:space-between;flex-wrap:wrap;">
        <div style="display:flex;align-items:center;gap:10px;">
          <div class="avatar-circle" style="background:${esc(usr.color)}33;border:2px solid ${esc(usr.color)}">${esc(usr.avatar)}</div>
          <div>
            <div style="font-weight:800;">
              ${esc(usr.name)} <span class="muted-xs">@${esc(usr.username)}</span>
              ${
                usr.role === 'admin'
                  ? '<span class="role-tag">ADMIN</span>'
                  : usr.role === 'household'
                  ? '<span class="tag-pill tag-monthly">🏠 HOUSEHOLD</span>'
                  : `<span class="tag-pill tag-daily">${esc(usr.role)}</span>`
              }
            </div>
            <div class="muted-xs">${
              usr.role === 'household'
                ? 'Shared Login Kiosk • Assign &amp; Auto-Split Tasks'
                : `Coins: <strong class="mono">${gbp(usr.coins_pence)}</strong> • Lv ${usr.level}`
            } • ${usr.can_login === 0 ? '🚫 Login Disabled' : '✓ Login Enabled'}</div>
          </div>
        </div>
        <button class="btn btn-sm" onclick="openEditUserModal(${usr.id})">✏️ Edit / Reset Password</button>
      </div>`
    )
    .join('');

  return `
    <div class="two-col">
      <div>
        <div class="card" style="margin-bottom:18px;">
          <div style="display:flex;justify-content:space-between;align-items:center;gap:8px;flex-wrap:wrap;margin-bottom:12px;">
            <h2 style="font-size:1.1rem;font-weight:800;">👥 Household Accounts</h2>
            <div style="display:flex;gap:6px;flex-wrap:wrap;">
              ${
                !(d.users || []).some(usr => usr.role === 'household')
                  ? `<button class="btn btn-gold btn-sm" onclick="openAddUserModal(true)">🏠 + Shared Household Login</button>`
                  : ''
              }
              <button class="btn btn-primary btn-sm" onclick="openAddUserModal(false)">+ Create Account</button>
            </div>
          </div>
          ${usersRows}
        </div>

        <div class="card">
          <h2 style="font-size:1.1rem;font-weight:800;margin-bottom:10px;">🏠 Household Settings</h2>
          <div style="display:flex;gap:8px;flex-wrap:wrap;align-items:center;margin-bottom:14px;">
            <button class="btn btn-sm" onclick="openRenameHouseholdModal()">Rename "${esc(d.household_name)}"</button>
            <button class="btn btn-sm" onclick="toggleRegistration(${!d.registration_enabled})">
              ${d.registration_enabled ? '🔓 Self-Registration: ON (Click to disable)' : '🔒 Self-Registration: OFF (Click to enable)'}
            </button>
          </div>

          ${(() => {
            const defPwCnt = Number(d.default_password_count || 0);
            const isHttps = window.location.protocol === 'https:';
            const allSafe = defPwCnt === 0 && !d.registration_enabled;
            return `
          <div style="padding:11px 13px;border-radius:12px;margin-bottom:12px;background:${allSafe ? 'rgba(34,197,94,0.09)' : 'rgba(245,158,11,0.12)'};border:1px solid ${allSafe ? 'rgba(34,197,94,0.4)' : 'rgba(245,158,11,0.45)'};font-size:0.82rem;line-height:1.5;">
            <div style="font-weight:800;margin-bottom:4px;">${allSafe ? '🔒 Internet-Ready Security Check: All Good' : '🛡️ Public Internet Security Checklist'}</div>
            <div>${defPwCnt === 0 ? '✅ All accounts use custom passwords.' : `⚠️ <strong>${defPwCnt} account${defPwCnt > 1 ? 's' : ''}</strong> still use the default starter password (<code>housequest</code>) — update before exposing online!`}</div>
            <div>${!d.registration_enabled ? '✅ Public self-registration is OFF (admins invite family accounts).' : '⚠️ <strong>Self-Registration is ON</strong> — turn this OFF before exposing to the internet so strangers cannot join your household!'}</div>
            <div>${isHttps ? '✅ HTTPS active (Secure cookies &amp; HSTS enabled automatically).' : 'ℹ️ Local HTTP mode — once placed behind your HTTPS reverse proxy, Secure cookies &amp; HSTS activate automatically.'}</div>
          </div>`;
          })()}
          <div style="padding:12px 14px;border-radius:12px;background:var(--surface-inset);border:1px solid var(--border-strong);margin-bottom:12px;">
            <div style="display:flex;justify-content:space-between;align-items:center;gap:10px;flex-wrap:wrap;">
              <div style="flex:1;min-width:200px;">
                <div style="font-weight:800;font-size:0.92rem;">🎴 Pack Arena &amp; Pokémon Card System</div>
                <div class="muted-xs" style="margin-top:2px;line-height:1.45;">
                  ${isPackArenaEnabled()
                    ? 'Enabled — members can rip packs, collect cards in their Vault &amp; Pulldex, trade, and use the Trade-Up Forge.'
                    : 'Disabled — Pack Arena, Card Vault, Pulldex &amp; Pack odds are hidden.'}
                </div>
              </div>
              <button class="btn ${isPackArenaEnabled() ? 'btn-danger' : 'btn-green'} btn-sm" onclick="togglePackArena(${!isPackArenaEnabled()})">
                ${isPackArenaEnabled() ? 'Disable Pack Arena' : 'Enable Pack Arena'}
              </button>
            </div>
          </div>

          ${(() => {
            const cOn = typeof isCasinoEnabled === 'function' ? isCasinoEnabled() : true;
            const cfg = d.casino_config || { edge_mode: 'casino', max_bet_pence: 500, daily_limit_pence: 2500 };
            return `
          <div style="padding:12px 14px;border-radius:12px;background:var(--surface-inset);border:1px solid var(--border-strong);">
            <div style="display:flex;justify-content:space-between;align-items:center;gap:10px;flex-wrap:wrap;">
              <div style="flex:1;min-width:200px;">
                <div style="font-weight:800;font-size:0.92rem;">🎰 Casino (7 Games)</div>
                <div class="muted-xs" style="margin-top:2px;line-height:1.45;">
                  ${cOn
                    ? 'Enabled — Blackjack, Roulette, Slots, Mines, Plinko, Hi-Lo &amp; Scratch Cards. Can run alongside Pack Arena or standalone!'
                    : 'Disabled — Casino tab and games are hidden for this household.'}
                </div>
              </div>
              <button class="btn ${cOn ? 'btn-danger' : 'btn-green'} btn-sm" onclick="toggleVirtualCasino(${!cOn})">
                ${cOn ? 'Disable Casino' : 'Enable Casino'}
              </button>
            </div>
            ${(() => {
              const petOn = state.data?.pet_care_enabled !== false;
              return `
                <div style="margin-top:12px;padding-top:12px;border-top:1px solid var(--border);display:flex;align-items:center;justify-content:space-between;gap:12px;flex-wrap:wrap;">
                  <div style="flex:1;min-width:200px;">
                    <div style="font-weight:800;font-size:0.92rem;">🐾 Pet Care &amp; Medication Log</div>
                    <div class="muted-xs" style="margin-top:2px;line-height:1.45;">
                      ${petOn
                        ? 'Enabled — Track feeding, walks &amp; recurring flea/worming meds inside Home Hub.'
                        : 'Hidden — Pet Care tab is hidden for households without pets.'}
                    </div>
                  </div>
                  <button class="btn ${petOn ? 'btn-danger' : 'btn-green'} btn-sm" onclick="togglePetCareEnabled(${!petOn})">
                    ${petOn ? 'Hide Pet Care' : 'Enable Pet Care'}
                  </button>
                </div>`;
            })()}
            ${cOn ? `
            <form onsubmit="saveAdminCasinoSettings(event)" style="margin-top:12px;padding-top:12px;border-top:1px solid var(--border);display:grid;gap:10px;">
              <div class="form-row">
                <div class="form-group" style="margin:0;">
                  <label>Casino Difficulty</label>
                  <select name="casino_edge_mode">
                    <option value="standard" ${cfg.edge_mode === 'standard' ? 'selected' : ''}>Standard</option>
                    <option value="casino" ${!cfg.edge_mode || cfg.edge_mode === 'casino' ? 'selected' : ''}>Balanced (Recommended)</option>
                    <option value="brutal" ${cfg.edge_mode === 'brutal' ? 'selected' : ''}>Tough</option>
                  </select>
                </div>
                <div class="form-group" style="margin:0;">
                  <label>Max Bet (£)</label>
                  <input name="casino_max_bet_gbp" type="number" step="0.5" min="0.5" max="100" value="${(Number(cfg.max_bet_pence || 500) / 100).toFixed(2)}" required />
                </div>
                <div class="form-group" style="margin:0;">
                  <label>Daily Wager Cap (£, 0 = none)</label>
                  <input name="casino_daily_limit_gbp" type="number" step="1" min="0" max="500" value="${(Number(cfg.daily_limit_pence || 0) / 100).toFixed(0)}" required />
                </div>
              </div>
              <div style="display:flex;justify-content:flex-end;">
                <button type="submit" class="btn btn-gold btn-xs">💾 Save Casino Safeguards</button>
              </div>
            </form>
            ` : ''}
          </div>`;
          })()}

          ${typeof renderAdminHouseholdSeasonalCard === 'function' ? renderAdminHouseholdSeasonalCard(d) : ''}
        </div>
      </div>

      ${isPackArenaEnabled() ? `
      <div class="card">
        <h2 style="font-size:1.1rem;font-weight:800;margin-bottom:6px;">🌐 Full Pokémon Card Catalog (TCGdex API v2)</h2>
        <div class="stats-row" style="grid-template-columns:repeat(3,1fr);margin:14px 0;">
          <div class="stat-tile">
            <div class="stat-tile-label">Total Cards</div>
            <div class="stat-tile-val mono" style="font-size:1.2rem;color:var(--text-gold);">${d.catalog_count.toLocaleString()}</div>
          </div>
          <div class="stat-tile">
            <div class="stat-tile-label">Sets</div>
            <div class="stat-tile-val mono" style="font-size:1.2rem;">${d.catalog_sets_count}</div>
          </div>
          <div class="stat-tile">
            <div class="stat-tile-label">Eras</div>
            <div class="stat-tile-val mono" style="font-size:1.2rem;">${d.catalog_series_count}</div>
          </div>
        </div>
        <p class="muted-xs" style="line-height:1.5;margin-bottom:14px;">
          Pulls every English Pokémon TCG card, set, and era directly from the public <strong>TCGdex API v2</strong> (Base Set → latest Scarlet &amp; Violet / Mega Evolution sets) into local SQLite — no API key required.
        </p>
        <button id="sync-all-cards-btn" class="btn btn-gold" style="width:100%;padding:11px;" onclick="syncAllPokemonCatalog(this)">
          ⚡ Sync ALL Pokémon Cards (TCGdex API)
        </button>
        ${d.last_full_card_sync ? `<div class="muted-xs" style="margin-top:8px;text-align:center;">Last synced: ${new Date(d.last_full_card_sync).toLocaleString()}</div>` : ''}
      </div>
      ` : `
      <div class="card" style="display:flex;flex-direction:column;justify-content:center;align-items:center;text-align:center;padding:30px;">
        <div style="font-size:2.4rem;margin-bottom:8px;">${typeof isCasinoEnabled === 'function' && isCasinoEnabled() ? '🎰' : '🧹'}</div>
        <h2 style="font-size:1.15rem;font-weight:800;margin-bottom:6px;">${typeof isCasinoEnabled === 'function' && isCasinoEnabled() ? 'Casino Mode Active' : 'Chores-Only Mode Active'}</h2>
        <p class="muted-xs" style="max-width:340px;line-height:1.5;margin-bottom:14px;">
          ${typeof isCasinoEnabled === 'function' && isCasinoEnabled()
            ? 'Pack Arena &amp; Pokémon Cards are hidden, while the Casino is live! Members earn coins from chores to play 7 casino games or buy Real-Life Rewards.'
            : 'Pack Arena, Pokémon Cards, and Casino are currently hidden for this household. Your chores, calendar, shopping lists, meal planner, Mascot, Quest Trail, Daily Wheel &amp; Real-Life Reward Shop all work seamlessly!'}
        </p>
        <button class="btn btn-gold btn-sm" onclick="togglePackArena(true)">🎴 Re-Enable Pack Arena Anytime</button>
      </div>
      `}
    </div>
  `;
}

// ============================================================================
// ACTIONS & API CALLS
// ============================================================================
function findChoreById(choreId) {
  for (const r of (state.data?.rooms || [])) {
    const found = (r.chores || []).find(c => c.id === choreId);
    if (found) return { chore: found, room: r };
  }
  return null;
}

function openSplitChoreModal(choreId) {
  const found = findChoreById(choreId);
  const me = activeUser();
  if (!found || !me) return;
  const { chore, room } = found;
  const players = realPlayers();
  const sharedMode = isHouseholdAccount();

  if (sharedMode) {
    if (players.length < 2) {
      toast('Add at least 2 household members to auto-split chores!', 'error');
      return;
    }
    const h = chore.health || { hp: 50, rescue_bonus: false };
    const rescueMult = h.rescue_bonus ? 1.15 : 1.0;
    const freshnessScale = h.hp >= 92 ? 0.35 : 1.0;
    const estTotalCoins = Math.max(5, Math.round(chore.reward_pence * rescueMult * freshnessScale));
    const estTotalXp = Math.max(5, Math.round(chore.xp_reward * rescueMult * freshnessScale));
    const perCoins = Math.floor(estTotalCoins / players.length);
    const perXp = Math.floor(estTotalXp / players.length);
    state._splitSelectedIds = players.map(p => p.id);

    openModal(`
      <h2 style="font-family:'Space Grotesk',sans-serif;margin-bottom:6px;">🤝 Auto-Split Across Household</h2>
      <p class="muted-xs" style="margin-bottom:12px;">
        ${esc(room.icon)} <strong>${esc(chore.title)}</strong> (${esc(room.name)})
        ${h.rescue_bonus ? ' • <span class="rescue-chip">🛡️ +15% Rescue Bonus included!</span>' : ''}
      </p>

      <div class="card" style="padding:12px 14px;margin-bottom:14px;background:var(--surface-inset);text-align:center;">
        <div class="muted-xs" id="hh-split-summary-lbl">Auto-splitting evenly across all ${players.length} household members</div>
        <div class="mono" id="hh-split-share-val" style="font-size:1.25rem;font-weight:800;color:var(--text-gold);margin-top:4px;">
          +${gbp(perCoins)} &amp; +${perXp} XP each
        </div>
        <div class="muted-xs">Everyone selected keeps their daily streak &amp; Monthly Co-Op credit!</div>
      </div>

      <form onsubmit="submitHouseholdSplitChore(event, ${chore.id}, ${estTotalCoins}, ${estTotalXp})">
        <div class="form-group">
          <label>Household Members Splitting This Chore (all selected automatically — tap to toggle)</label>
          <div class="split-partner-grid">
            ${players
              .map(
                usr => `
              <button type="button"
                      class="split-partner-btn selected"
                      data-hh-split-id="${usr.id}"
                      onclick="toggleHouseholdSplitMember(${usr.id}, ${estTotalCoins}, ${estTotalXp})">
                <div class="avatar-circle" style="background:${esc(usr.color)}33;border:2px solid ${esc(usr.color)};width:36px;height:36px;font-size:1.1rem;">${esc(usr.avatar)}</div>
                <span>${esc(usr.name)}</span>
              </button>`
              )
              .join('')}
          </div>
        </div>
        <div class="form-group" style="margin-top:10px;">
          <label>Completion Note (optional — shown in Household Log)</label>
          <input name="note" maxlength="240" placeholder="e.g. Everyone pitched in together..." />
        </div>
        <div style="display:flex;justify-content:flex-end;gap:8px;">
          <button type="button" class="btn" onclick="closeModal()">Cancel</button>
          <button type="submit" class="btn btn-green">🤝 Auto-Split &amp; Complete</button>
        </div>
      </form>
    `);
    return;
  }

  const others = players.filter(u => u.id !== me.id);
  if (!others.length) {
    toast('Add another household member first to split chores 50/50!', 'error');
    return;
  }

  const h = chore.health || { hp: 50, rescue_bonus: false };
  const rescueMult = h.rescue_bonus ? 1.15 : 1.0;
  const freshnessScale = h.hp >= 92 ? 0.35 : 1.0;
  const streakMult = me.streak_multiplier || 1.0;
  const estTotalCoins = Math.max(5, Math.round(chore.reward_pence * rescueMult * streakMult * freshnessScale));
  const estTotalXp = Math.max(5, Math.round(chore.xp_reward * rescueMult * streakMult * freshnessScale));
  const myCoins = Math.ceil(estTotalCoins / 2);
  const partnerCoins = Math.floor(estTotalCoins / 2);
  const myXp = Math.ceil(estTotalXp / 2);
  const partnerXp = Math.floor(estTotalXp / 2);

  const defaultPartner = others[0];
  state._splitMyPct = 50;
  state._splitEstCoins = estTotalCoins;
  state._splitEstXp = estTotalXp;
  state._splitPartnerName = `${defaultPartner.avatar} ${defaultPartner.name}`;

  openModal(`
    <h2 style="font-family:'Space Grotesk',sans-serif;margin-bottom:6px;">🤝 Split Chore Reward</h2>
    <p class="muted-xs" style="margin-bottom:12px;">
      ${esc(room.icon)} <strong>${esc(chore.title)}</strong> (${esc(room.name)})
      ${h.rescue_bonus ? ' • <span class="rescue-chip">🛡️ +15% Rescue Bonus included!</span>' : ''}
    </p>

    <div class="split-preview-box">
      <div class="split-half-card">
        <div class="muted-xs" id="split-my-label">Your 50% Share (${esc(me.avatar)} ${esc(me.name)})</div>
        <div class="mono" id="split-my-coins" style="font-size:1.15rem;font-weight:800;color:var(--text-gold);margin-top:4px;">+${gbp(myCoins)}</div>
        <div class="muted-xs mono" id="split-my-xp">+${myXp} XP • 🔥 Streak kept</div>
      </div>
      <div class="split-half-card">
        <div class="muted-xs" id="split-partner-label">Partner's 50% (${esc(defaultPartner.avatar)} ${esc(defaultPartner.name)})</div>
        <div class="mono" id="split-partner-coins" style="font-size:1.15rem;font-weight:800;color:var(--text-green);margin-top:4px;">+${gbp(partnerCoins)}</div>
        <div class="muted-xs mono" id="split-partner-xp">+${partnerXp} XP • 🔥 Streak kept</div>
      </div>
    </div>

    <form onsubmit="submitSplitChore(event, ${chore.id})">
      <input type="hidden" id="split-partner-input" name="split_with_user_id" value="${defaultPartner.id}" />
      <div class="form-group" style="margin-bottom:10px;">
        <label style="display:flex;justify-content:space-between;align-items:center;">
          <span>Split Ratio (You / Partner)</span>
          <strong class="mono" id="split-ratio-display">50% / 50%</strong>
        </label>
        <input id="split-ratio-slider" type="range" min="10" max="90" step="5" value="50" oninput="updateCustomSplitRatio(this.value)" style="width:100%;margin:4px 0 6px;" />
        <div style="display:flex;gap:6px;flex-wrap:wrap;">
          <button type="button" class="btn btn-xs" onclick="updateCustomSplitRatio(50)">50 / 50</button>
          <button type="button" class="btn btn-xs" onclick="updateCustomSplitRatio(60)">60 / 40</button>
          <button type="button" class="btn btn-xs" onclick="updateCustomSplitRatio(70)">70 / 30</button>
          <button type="button" class="btn btn-xs" onclick="updateCustomSplitRatio(80)">80 / 20</button>
          <button type="button" class="btn btn-xs" onclick="updateCustomSplitRatio(30)">30 / 70</button>
        </div>
      </div>
      <div class="form-group">
        <label>Who helped you complete this chore?</label>
        <div class="split-partner-grid">
          ${others
            .map(
              usr => `
            <button type="button"
                    class="split-partner-btn ${usr.id === defaultPartner.id ? 'selected' : ''}"
                    data-partner-id="${usr.id}"
                    onclick="selectSplitPartner(${usr.id}, '${esc(usr.avatar)} ${esc(usr.name)}')">
              <div class="avatar-circle" style="background:${esc(usr.color)}33;border:2px solid ${esc(usr.color)};width:36px;height:36px;font-size:1.1rem;">${esc(usr.avatar)}</div>
              <span>${esc(usr.name)}</span>
            </button>`
            )
            .join('')}
        </div>
      </div>
      <div class="form-group" style="margin-top:10px;">
        <label>Completion Note (optional — shown in Household Log)</label>
        <input name="note" maxlength="240" placeholder="e.g. Deep cleaned behind appliances, took bins out..." />
      </div>
      <div style="display:flex;justify-content:flex-end;gap:8px;">
        <button type="button" class="btn" onclick="closeModal()">Cancel</button>
        <button type="submit" class="btn btn-green" id="split-submit-btn">🤝 Complete &amp; Split 50/50</button>
      </div>
    </form>
  `);
}

function updateCustomSplitRatio(myPctRaw) {
  const myPct = Math.max(10, Math.min(90, Number(myPctRaw) || 50));
  const partnerPct = 100 - myPct;
  state._splitMyPct = myPct;
  const slider = document.getElementById('split-ratio-slider');
  if (slider && Number(slider.value) !== myPct) slider.value = String(myPct);

  const totalC = Number(state._splitEstCoins || 100);
  const totalX = Number(state._splitEstXp || 40);
  const myC = Math.max(1, Math.round((totalC * myPct) / 100));
  const pC = Math.max(1, totalC - myC);
  const myX = Math.max(1, Math.round((totalX * myPct) / 100));
  const pX = Math.max(1, totalX - myX);

  const me = activeUser();
  const ratioEl = document.getElementById('split-ratio-display');
  const myLbl = document.getElementById('split-my-label');
  const pLbl = document.getElementById('split-partner-label');
  const myCEl = document.getElementById('split-my-coins');
  const pCEl = document.getElementById('split-partner-coins');
  const myXEl = document.getElementById('split-my-xp');
  const pXEl = document.getElementById('split-partner-xp');
  const btn = document.getElementById('split-submit-btn');

  if (ratioEl) ratioEl.textContent = `${myPct}% / ${partnerPct}%`;
  if (myLbl && me) myLbl.textContent = `Your ${myPct}% Share (${me.avatar} ${me.name})`;
  if (pLbl) pLbl.textContent = `Partner's ${partnerPct}% (${state._splitPartnerName || 'Partner'})`;
  if (myCEl) myCEl.textContent = `+${gbp(myC)}`;
  if (pCEl) pCEl.textContent = `+${gbp(pC)}`;
  if (myXEl) myXEl.textContent = `+${myX} XP • 🔥 Streak kept`;
  if (pXEl) pXEl.textContent = `+${pX} XP • 🔥 Streak kept`;
  if (btn) btn.textContent = `🤝 Complete & Split ${myPct}/${partnerPct}`;
}

function selectSplitPartner(userId, labelText) {
  const inp = document.getElementById('split-partner-input');
  if (inp) inp.value = String(userId);
  state._splitPartnerName = labelText;
  const partnerPct = 100 - (state._splitMyPct || 50);
  const lbl = document.getElementById('split-partner-label');
  if (lbl) lbl.textContent = `Partner's ${partnerPct}% (${labelText})`;
  document.querySelectorAll('.split-partner-btn').forEach(b => {
    b.classList.toggle('selected', Number(b.dataset.partnerId) === Number(userId));
  });
}

async function submitSplitChore(e, choreId) {
  e.preventDefault();
  const fd = new FormData(e.target);
  const partnerId = Number(fd.get('split_with_user_id'));
  const note = String(fd.get('note') || '').trim();
  const myPct = Number(state._splitMyPct || 50);
  const partnerPct = 100 - myPct;
  try {
    const res = await api(`/api/chores/${choreId}/complete`, {
      method: 'POST',
      body: JSON.stringify({
        split_with_user_id: partnerId,
        split_ratios: [myPct, partnerPct],
        note,
      }),
    });
    closeModal();
    if (res.pending_approval) {
      toast(res.message || '🛡️ Submitted for Admin approval!', 'info');
      await refreshAll();
      return;
    }
    pulseCoins();
    const pName = res.split_with?.name || 'Partner';
    const lbl = res.split_label || `${myPct}/${partnerPct}`;
    toast(`🤝 Split ${lbl} with ${pName}! You got +${gbp(res.coins_earned)} & +${res.xp_earned} XP (${pName} got +${gbp(res.partner_coins)} & +${res.partner_xp} XP)!`, 'gold');
    if (res.leveled_up) toast(`🎉 LEVEL UP! You reached Level ${res.new_level}!`, 'gold');
    celebrateUnlockedAchievements(res.unlocked_achievements);
    await refreshAll();
  } catch (err) {
    toast(err.message, 'error');
  }
}

function toggleHouseholdSplitMember(userId, estTotalCoins, estTotalXp) {
  const cur = new Set((state._splitSelectedIds || []).map(Number));
  if (cur.has(Number(userId))) {
    if (cur.size <= 1) return toast('Keep at least 1 household member selected!', 'error');
    cur.delete(Number(userId));
  } else {
    cur.add(Number(userId));
  }
  state._splitSelectedIds = [...cur];
  document.querySelectorAll('[data-hh-split-id]').forEach(btn => {
    btn.classList.toggle('selected', cur.has(Number(btn.dataset.hhSplitId)));
  });
  const n = cur.size;
  const lbl = document.getElementById('hh-split-summary-lbl');
  const val = document.getElementById('hh-split-share-val');
  if (lbl) lbl.textContent = n === 1 ? 'Assigned to 1 member (full reward)' : `Splitting evenly across ${n} household members`;
  if (val) val.textContent = `+${gbp(Math.floor(estTotalCoins / n))} & +${Math.floor(estTotalXp / n)} XP each`;
}

async function submitHouseholdSplitChore(e, choreId) {
  e.preventDefault();
  const fd = new FormData(e.target);
  const note = String(fd.get('note') || '').trim();
  const selectedIds = (state._splitSelectedIds || []).map(Number).filter(Boolean);
  if (!selectedIds.length) return toast('Select at least one household member!', 'error');
  try {
    const res = await api(`/api/chores/${choreId}/complete`, {
      method: 'POST',
      body: JSON.stringify(
        selectedIds.length === 1
          ? { completed_by_user_id: selectedIds[0], note }
          : { split_user_ids: selectedIds, note }
      ),
    });
    closeModal();
    if (res.split && res.split_members) {
      const names = res.split_members.map(m => `${m.avatar} ${m.name}`).join(' & ');
      toast(`🤝 Auto-split across ${names} (+${gbp(res.coins_earned)} each)!`, 'gold');
    } else {
      const who = res.completed_by ? `${res.completed_by.avatar} ${res.completed_by.name}` : 'Member';
      toast(`${who} earned +${gbp(res.coins_earned)} & +${res.xp_earned} XP!`, 'gold');
    }
    await refreshAll();
  } catch (err) {
    toast(err.message, 'error');
  }
}

function selectCompletedByPlayer(userId) {
  state.sharedSelectedPlayerId = Number(userId);
  const inp = document.getElementById('completed-by-user-input');
  if (inp) inp.value = String(userId);
  document.querySelectorAll('[data-actor-pick-id]').forEach(btn => {
    btn.classList.toggle('selected', Number(btn.dataset.actorPickId) === Number(userId));
  });
}

function renderWhoCompletedPickerHtml(defaultUserId) {
  const players = realPlayers();
  if (!players.length) return '';
  return `
    <input type="hidden" id="completed-by-user-input" name="completed_by_user_id" value="${defaultUserId || players[0].id}" />
    <div class="form-group" style="margin-bottom:12px;">
      <label>Who completed this task?</label>
      <div class="split-partner-grid">
        ${players
          .map(
            usr => `
          <button type="button"
                  class="split-partner-btn ${Number(usr.id) === Number(defaultUserId) ? 'selected' : ''}"
                  data-actor-pick-id="${usr.id}"
                  onclick="selectCompletedByPlayer(${usr.id})">
            <div class="avatar-circle" style="background:${esc(usr.color)}33;border:2px solid ${esc(usr.color)};width:36px;height:36px;font-size:1.1rem;">${esc(usr.avatar)}</div>
            <span>${esc(usr.name)}</span>
          </button>`
          )
          .join('')}
      </div>
    </div>`;
}

function completeChore(choreId) {
  const found = findChoreById(choreId);
  if (!found) {
    confirmCompleteChore(choreId);
    return;
  }
  const { chore, room } = found;
  const u = activeUser();
  const shared = isHouseholdAccount();
  const defaultActorId = shared ? getDefaultSharedPlayerId() : null;
  const mult = shared ? 1 : Number(u?.streak_multiplier || 1);
  const rescueMult = !chore.health?.paused && chore.health?.rescue_bonus ? 1.15 : 1;
  const estCoins = Math.round(chore.reward_pence * mult * rescueMult);
  const estXp = Math.round(chore.xp_reward * mult);

  openModal(`
    <h2 style="font-family:'Space Grotesk',sans-serif;margin-bottom:8px;">✓ Confirm Chore Completed</h2>
    <p class="muted-xs" style="margin-bottom:14px;">${
      shared
        ? 'Pick who completed this chore (or cancel and tap 🤝 Split All to split evenly across the household).'
        : "Please confirm you've finished everything for this task before claiming your reward."
    }</p>

    <div class="card" style="padding:14px;margin-bottom:14px;background:var(--surface-inset);">
      <div style="display:flex;align-items:center;gap:8px;margin-bottom:6px;">
        <span style="font-size:1.25rem;">${esc(room.icon)}</span>
        <span class="muted-xs" style="font-weight:700;text-transform:uppercase;letter-spacing:0.05em;">${esc(room.name)}</span>
      </div>
      <div style="font-weight:800;font-size:1.05rem;margin-bottom:4px;">${esc(chore.title)}</div>
      ${chore.description ? `<div class="muted-xs" style="margin-bottom:10px;line-height:1.45;">${esc(chore.description)}</div>` : ''}
      <div style="display:flex;gap:8px;flex-wrap:wrap;align-items:center;margin-top:8px;">
        <span class="reward-chip mono">+${gbp(estCoins)}${shared ? ' base' : ''}</span>
        <span class="xp-chip mono">+${estXp} XP</span>
        ${rescueMult > 1 ? `<span class="rescue-chip">🛡️ +15% Rescue Bonus!</span>` : ''}
        <span class="muted-xs">HP: ${chore.health?.hp ?? 0}% → <strong>100%</strong></span>
      </div>
    </div>

    <form onsubmit="confirmCompleteChore(event, ${chore.id})">
      ${shared ? renderWhoCompletedPickerHtml(defaultActorId) : ''}
      ${
        !isAdmin() && (Number(chore.require_approval) === 1 || (u?.role === 'child' && state.data?.strict_mode_children))
          ? `<div style="padding:9px 11px;border-radius:10px;background:rgba(245,158,11,0.14);border:1px solid rgba(245,158,11,0.4);font-size:0.82rem;margin-bottom:10px;">
               🛡️ <strong>Strict Mode Active:</strong> This task goes to the Admin Approval Queue before coins &amp; XP are awarded.
             </div>`
          : ''
      }
      <div class="form-group" style="margin-bottom:10px;">
        <label>Completion Note (optional — shown in Household Log)</label>
        <input name="note" maxlength="240" placeholder="e.g. Replaced bin liner, scrubbed behind taps..." />
      </div>
      <div class="form-group" style="margin-bottom:14px;">
        <label>📸 Proof Photo (optional — great for Strict Mode)</label>
        <input id="chore-proof-photo-input" type="file" accept="image/*" capture="environment" />
      </div>

      <div style="display:flex;justify-content:flex-end;gap:8px;">
        <button type="button" class="btn" onclick="closeModal()">Cancel</button>
        <button type="submit" class="btn btn-green">✓ Yes, Mark Done!</button>
      </div>
    </form>
  `);
}

async function confirmCompleteChore(eOrId, maybeChoreId) {
  let choreId = maybeChoreId;
  let note = '';
  let completedByUserId = null;
  let proofImageData = '';
  if (eOrId && typeof eOrId === 'object' && typeof eOrId.preventDefault === 'function') {
    eOrId.preventDefault();
    const fd = new FormData(eOrId.target);
    note = String(fd.get('note') || '').trim();
    if (fd.get('completed_by_user_id')) completedByUserId = Number(fd.get('completed_by_user_id'));
    const photoInp = document.getElementById('chore-proof-photo-input');
    if (photoInp?.files?.[0] && typeof compressProofImageFile === 'function') {
      proofImageData = await compressProofImageFile(photoInp.files[0]);
    }
  } else {
    choreId = eOrId;
  }
  try {
    const payload = { note };
    if (completedByUserId) payload.completed_by_user_id = completedByUserId;
    if (proofImageData) payload.proof_image_data = proofImageData;
    const res = await api(`/api/chores/${choreId}/complete`, {
      method: 'POST',
      body: JSON.stringify(payload),
    });
    closeModal();
    if (res.pending_approval) {
      toast(res.message || '🛡️ Submitted for Admin approval!', 'info');
      await refreshAll();
      return;
    }
    pulseCoins();
    const bonusTag = `${res.rescue_bonus ? ' (+15% Rescue!)' : ''}${res.spotlight_bonus ? ' (🎯 Spotlight +25p!)' : ''}`;
    const whoPrefix = isHouseholdAccount() && res.completed_by ? `${res.completed_by.avatar} ${res.completed_by.name}: ` : '';
    toast(`${whoPrefix}+${gbp(res.coins_earned)} & +${res.xp_earned} XP earned!${bonusTag}`, 'gold');
    if (res.leveled_up) toast(`🎉 LEVEL UP! ${whoPrefix}Reached Level ${res.new_level}!`, 'gold');
    celebrateUnlockedAchievements(res.unlocked_achievements);
    await refreshAll();
  } catch (err) {
    toast(err.message, 'error');
  }
}

async function deleteChore(choreId) {
  if (!confirm('Delete this chore?')) return;
  try {
    await api(`/api/chores/${choreId}`, { method: 'DELETE' });
    toast('Chore deleted');
    await refreshAll();
  } catch (err) {
    toast(err.message, 'error');
  }
}

function completeTodo(todoId) {
  const td = (state.data?.todos || []).find(t => Number(t.id) === Number(todoId));
  if (!td) {
    confirmCompleteTodo(todoId);
    return;
  }
  const u = activeUser();
  const shared = isHouseholdAccount();
  const defaultActorId = shared ? getDefaultSharedPlayerId() : null;
  const mult = shared ? 1 : Number(u?.streak_multiplier || 1);
  const estCoins = Math.round(td.reward_pence * mult);
  const estXp = Math.round(td.xp_reward * mult);

  openModal(`
    <h2 style="font-family:'Space Grotesk',sans-serif;margin-bottom:8px;">✓ Confirm Quest Completed</h2>
    <p class="muted-xs" style="margin-bottom:14px;">${
      shared
        ? 'Pick who completed this quest before claiming their reward.'
        : "Please confirm you've finished everything for this quest before claiming your reward."
    }</p>

    <div class="card" style="padding:14px;margin-bottom:14px;background:var(--surface-inset);">
      <div style="display:flex;align-items:center;gap:8px;margin-bottom:6px;">
        <span class="tag-pill tag-${td.category}">${esc(formatQuestCategoryLabel(td.category))}</span>
        ${td.due_date ? `<span class="muted-xs">📅 ${esc(td.due_date)}</span>` : ''}
      </div>
      <div style="font-weight:800;font-size:1.05rem;margin-bottom:4px;">${esc(td.title)}</div>
      ${td.notes ? `<div class="muted-xs" style="margin-bottom:10px;line-height:1.45;">${esc(td.notes)}</div>` : ''}
      <div style="display:flex;gap:8px;flex-wrap:wrap;align-items:center;margin-top:8px;">
        <span class="reward-chip mono">+${gbp(estCoins)}${shared ? ' base' : ''}</span>
        <span class="xp-chip mono">+${estXp} XP</span>
      </div>
    </div>

    <form onsubmit="confirmCompleteTodo(event, ${td.id})">
      ${shared ? renderWhoCompletedPickerHtml(defaultActorId) : ''}
      <div class="form-group" style="margin-bottom:14px;">
        <label>Completion Note (optional — shown in Household Log)</label>
        <input name="note" maxlength="240" placeholder="e.g. Tidied cables, dropped off recycling..." />
      </div>

      <div style="display:flex;justify-content:flex-end;gap:8px;">
        <button type="button" class="btn" onclick="closeModal()">Cancel</button>
        <button type="submit" class="btn btn-primary">✓ Yes, Complete Quest!</button>
      </div>
    </form>
  `);
}

async function confirmCompleteTodo(eOrId, maybeTodoId) {
  let todoId = maybeTodoId;
  let note = '';
  let completedByUserId = null;
  if (eOrId && typeof eOrId === 'object' && typeof eOrId.preventDefault === 'function') {
    eOrId.preventDefault();
    const fd = new FormData(eOrId.target);
    note = String(fd.get('note') || '').trim();
    if (fd.get('completed_by_user_id')) completedByUserId = Number(fd.get('completed_by_user_id'));
  } else {
    todoId = eOrId;
  }
  try {
    const payload = { note };
    if (completedByUserId) payload.completed_by_user_id = completedByUserId;
    const res = await api(`/api/todos/${todoId}/complete`, {
      method: 'POST',
      body: JSON.stringify(payload),
    });
    closeModal();
    pulseCoins();
    const whoPrefix = isHouseholdAccount() && res.completed_by ? `${res.completed_by.avatar} ${res.completed_by.name}: ` : '';
    toast(`${whoPrefix}Quest complete! +${gbp(res.coins_earned)} & +${res.xp_earned} XP`, 'gold');
    if (res.leveled_up) toast(`🎉 LEVEL UP! ${whoPrefix}Reached Level ${res.new_level}!`, 'gold');
    celebrateUnlockedAchievements(res.unlocked_achievements);
    await refreshAll();
  } catch (err) {
    toast(err.message, 'error');
  }
}

async function deleteTodo(todoId, skipConfirm = false) {
  if (!isAdmin()) return toast('Admin only', 'error');
  if (!skipConfirm) {
    const td = (state.data?.todos || []).find(t => Number(t.id) === Number(todoId));
    const label = td ? `"${td.title}"` : 'this quest';
    if (!confirm(`Delete ${label}?`)) return;
  }
  try {
    await api(`/api/todos/${todoId}`, { method: 'DELETE' });
    toast('Quest deleted.');
    await refreshAll();
  } catch (err) {
    toast(err.message, 'error');
  }
}

// ============================================================================
// SYNTHESIZED SOUND ENGINE (Zero External Audio Files)
// ============================================================================
let _audioCtx = null;
function getAudioCtx() {
  if (state.muted) return null;
  try {
    if (!_audioCtx) {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (AC) _audioCtx = new AC();
    }
    if (_audioCtx && _audioCtx.state === 'suspended') _audioCtx.resume();
    return _audioCtx;
  } catch {
    return null;
  }
}

function playRipSound(kind) {
  const ctx = getAudioCtx();
  if (!ctx) return;
  const now = ctx.currentTime;

  const tone = (freq, start, dur, type = 'triangle', gainVal = 0.08) => {
    const osc = ctx.createOscillator();
    const g = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, now + start);
    g.gain.setValueAtTime(0.0001, now + start);
    g.gain.exponentialRampToValueAtTime(gainVal, now + start + 0.02);
    g.gain.exponentialRampToValueAtTime(0.0001, now + start + dur);
    osc.connect(g);
    g.connect(ctx.destination);
    osc.start(now + start);
    osc.stop(now + start + dur + 0.02);
  };

  if (kind === 'pick') {
    tone(520, 0, 0.06, 'sine', 0.05);
  } else if (kind === 'tear') {
    // Crisp white-noise foil tear burst
    const bufSize = Math.floor(ctx.sampleRate * 0.28);
    const buffer = ctx.createBuffer(1, bufSize, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < bufSize; i++) {
      data[i] = (Math.random() * 2 - 1) * Math.exp(-i / (bufSize * 0.45));
    }
    const noise = ctx.createBufferSource();
    noise.buffer = buffer;
    const filter = ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.setValueAtTime(2400, now);
    filter.frequency.exponentialRampToValueAtTime(5200, now + 0.25);
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.14, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.28);
    noise.connect(filter);
    filter.connect(g);
    g.connect(ctx.destination);
    noise.start(now);
  } else if (kind === 'floor' || kind === 'sub') {
    tone(392, 0, 0.16, 'sine', 0.06);
    tone(493.88, 0.09, 0.2, 'sine', 0.06);
  } else if (kind === 'breakeven') {
    tone(523.25, 0, 0.18, 'triangle', 0.08);
    tone(659.25, 0.09, 0.26, 'triangle', 0.08);
  } else if (kind === 'hit') {
    [523.25, 659.25, 783.99, 1046.5].forEach((f, i) => tone(f, i * 0.075, 0.34, 'triangle', 0.09));
  } else if (kind === 'chase') {
    tone(110, 0, 0.45, 'sawtooth', 0.09);
    [523.25, 659.25, 783.99, 987.77, 1318.5].forEach((f, i) => tone(f, 0.06 + i * 0.08, 0.45, 'triangle', 0.1));
  } else if (kind === 'grail') {
    tone(98, 0, 0.7, 'sawtooth', 0.11);
    tone(146.83, 0.12, 0.65, 'sawtooth', 0.09);
    [523.25, 659.25, 783.99, 1046.5, 1318.5, 1567.98, 2093].forEach((f, i) =>
      tone(f, 0.1 + i * 0.085, 0.65, 'triangle', 0.11)
    );
  }
}

function toggleMuteSound() {
  state.muted = !state.muted;
  localStorage.setItem('hq_muted', state.muted ? '1' : '0');
  const btn = document.getElementById('sound-toggle-btn');
  if (btn) btn.textContent = state.muted ? '🔇' : '🔊';
}

// ============================================================================
// CROWNCARDS 3D CIRCULAR 20-PACK CAROUSEL + FOIL TEAR + TIERED DRAMATIC REVEAL
// ============================================================================
const CAROUSEL_COUNT = 20;
const CAROUSEL_STEP = 360 / CAROUSEL_COUNT; // 18 deg per pack

let _carouselInertiaRaf = null;
let _carouselLuckyTimer = null;
let _carouselDragCleanup = null;

function stopCarouselMotion() {
  if (_carouselInertiaRaf) {
    cancelAnimationFrame(_carouselInertiaRaf);
    _carouselInertiaRaf = null;
  }
  if (_carouselLuckyTimer) {
    clearTimeout(_carouselLuckyTimer);
    _carouselLuckyTimer = null;
  }
}

function stopCarouselAnimations() {
  stopCarouselMotion();
  if (_carouselDragCleanup) {
    _carouselDragCleanup();
    _carouselDragCleanup = null;
  }
}

function getCarouselRadius() {
  return window.innerWidth < 680 ? 590 : 760;
}

function openPackCarousel(packId, count = 1, isDemo = false) {
  stopCarouselAnimations();
  const pack = state.data.packs.find(p => p.id === packId);
  if (!pack) return;
  const u = activeUser();
  if (!isDemo && u.coins_pence < pack.price_pence * count) {
    toast(`Not enough coins! Need ${gbp(pack.price_pence * count)}.`, 'error');
    return;
  }

  // All 20 packs are visually identical — user picks by spinning the 3D circle or clicking Lucky Pick!
  state.carousel = {
    pack,
    count,
    isDemo: Boolean(isDemo),
    rotationY: 0,
    selectedIndices: [0], // Front-facing pack selected by default for 1x; for 3x pick 2 more or Lucky Pick
    luckySpinning: false,
  };
  if (count === 3) {
    state.carousel.selectedIndices = [];
  }

  renderPackCarouselModal();
}

function updateCarouselRingVisuals(transitionClass = '') {
  const c = state.carousel;
  const ring = document.getElementById('carousel-3d-ring');
  if (!c || !ring) return;

  ring.classList.remove('smooth-spin', 'lucky-spin');
  if (transitionClass) ring.classList.add(transitionClass);

  const radius = getCarouselRadius();
  // Translate ring back by -radius so the front-facing card sits cleanly in perspective focus
  ring.style.transform = `translateZ(${-radius + 115}px) rotateY(${c.rotationY}deg)`;

  // Depth-shade each pack in the 3D circle so back packs naturally recede into shadow
  const cards = ring.children;
  for (let i = 0; i < cards.length; i++) {
    const worldAngle = (i * CAROUSEL_STEP + c.rotationY) % 360;
    const rad = (worldAngle * Math.PI) / 180;
    const frontness = Math.cos(rad); // +1 at front center, -1 at back center
    const isSelected = c.selectedIndices.includes(i);
    const liftY = isSelected ? -16 : 0;
    const scale = isSelected ? 1.05 : 1.0;

    cards[i].style.transform = `rotateY(${i * CAROUSEL_STEP}deg) translateZ(${radius}px) translateY(${liftY}px) scale(${scale})`;
    cards[i].style.opacity = String(Math.max(0.28, 0.36 + (frontness + 1) * 0.32));
    cards[i].style.filter = `brightness(${(0.42 + (frontness + 1) * 0.31).toFixed(2)})`;
    cards[i].style.zIndex = String(Math.round((frontness + 1) * 100));
    cards[i].classList.toggle('selected', isSelected);

    const badge = cards[i].querySelector('.carousel-pack-selected-badge');
    if (badge) badge.style.visibility = isSelected ? 'visible' : 'hidden';
  }
}

function updateCarouselFooter() {
  const c = state.carousel;
  if (!c) return;
  const btn = document.getElementById('carousel-tear-btn');
  const statusEl = document.getElementById('carousel-selection-status');
  const ready = c.selectedIndices.length === c.count && !c.luckySpinning;
  const totalCost = c.pack.price_pence * c.count;

  if (btn) {
    btn.disabled = !ready;
    btn.className = c.isDemo ? 'btn btn-fun' : 'btn btn-gold';
    if (c.isDemo) {
      btn.textContent = c.count > 1
        ? `🎮 Tear Open ${c.count} Packs 4 Fun (Free)`
        : `🎮 Tear Open 4 Fun (Free)`;
    } else {
      btn.textContent = c.count > 1
        ? `✂️ Tear Open ${c.count} Packs (${gbp(totalCost)})`
        : `✂️ Tear Open Pack (${gbp(totalCost)})`;
    }
  }
  if (statusEl) {
    statusEl.innerHTML = c.count > 1
      ? `Selected: <strong class="mono" style="color:var(--text-gold);">${c.selectedIndices.length} / ${c.count}</strong> packs`
      : c.selectedIndices.length === 1
      ? `<span style="color:var(--text-green);font-weight:700;">✓ Pack selected</span> — ready to tear!`
      : `Click a pack or press <strong>Lucky Pick</strong>`;
  }
}

function rotateCarouselToIndex(index, transitionClass = 'smooth-spin', extraTurns = 0) {
  const c = state.carousel;
  if (!c) return;
  const desiredMod = ((-index * CAROUSEL_STEP) % 360 + 360) % 360;
  const currentMod = ((c.rotationY % 360) + 360) % 360;
  let delta = desiredMod - currentMod;
  if (extraTurns === 0) {
    // Shortest angular path around the circle
    if (delta > 180) delta -= 360;
    if (delta < -180) delta += 360;
  } else {
    // Always spin smoothly forward by extra full 360° revolutions!
    if (delta > 0) delta -= 360;
    delta -= extraTurns * 360;
  }
  c.rotationY += delta;
  updateCarouselRingVisuals(transitionClass);
}

function stepCarousel3D(dir) {
  const c = state.carousel;
  if (!c || c.luckySpinning) return;
  stopCarouselMotion();
  playRipSound('pick');
  c.rotationY -= dir * CAROUSEL_STEP;
  // Auto-select the newly centered pack in 1x mode
  if (c.count === 1) {
    const frontIdx = ((Math.round(-c.rotationY / CAROUSEL_STEP) % CAROUSEL_COUNT) + CAROUSEL_COUNT) % CAROUSEL_COUNT;
    c.selectedIndices = [frontIdx];
  }
  updateCarouselRingVisuals('smooth-spin');
  updateCarouselFooter();
}

function clickCarouselPack3D(index) {
  const c = state.carousel;
  if (!c || c.luckySpinning) return;
  stopCarouselMotion();
  playRipSound('pick');

  if (c.count === 1) {
    c.selectedIndices = [index];
  } else {
    const pos = c.selectedIndices.indexOf(index);
    if (pos !== -1) {
      c.selectedIndices.splice(pos, 1);
    } else {
      if (c.selectedIndices.length >= c.count) c.selectedIndices.shift();
      c.selectedIndices.push(index);
    }
  }
  rotateCarouselToIndex(index, 'smooth-spin', 0);
  updateCarouselFooter();
}

function luckyPickCarousel() {
  const c = state.carousel;
  if (!c || c.luckySpinning) return;
  stopCarouselMotion();
  c.luckySpinning = true;
  c.selectedIndices = [];
  updateCarouselRingVisuals('');
  updateCarouselFooter();
  playRipSound('pick');

  const picks = [];
  while (picks.length < c.count) {
    const idx = Math.floor(Math.random() * CAROUSEL_COUNT);
    if (!picks.includes(idx)) picks.push(idx);
  }

  // Spin the 3D circle 2 full revolutions and land directly on the chosen pack!
  rotateCarouselToIndex(picks[0], 'lucky-spin', 2);

  _carouselLuckyTimer = setTimeout(() => {
    if (!state.carousel) return;
    state.carousel.luckySpinning = false;
    state.carousel.selectedIndices = picks;
    playRipSound('breakeven');
    updateCarouselRingVisuals('smooth-spin');
    updateCarouselFooter();
  }, 1680);
}

function attach3DCarouselDrag() {
  const viewport = document.getElementById('carousel-3d-viewport');
  if (!viewport) return;

  let isDown = false;
  let hasDragged = false;
  let startX = 0;
  let lastX = 0;
  let lastTime = 0;
  let velocity = 0; // deg per frame

  const onDown = (e) => {
    if (e.target.closest('.carousel-arrow') || state.carousel?.luckySpinning) return;
    stopCarouselMotion();
    isDown = true;
    hasDragged = false;
    startX = e.clientX;
    lastX = e.clientX;
    lastTime = performance.now();
    velocity = 0;
    viewport.classList.add('dragging');
    const ring = document.getElementById('carousel-3d-ring');
    if (ring) ring.classList.remove('smooth-spin', 'lucky-spin');
  };

  const onMove = (e) => {
    if (!isDown || !state.carousel) return;
    const dx = e.clientX - lastX;
    const now = performance.now();
    const dt = Math.max(8, now - lastTime);
    if (Math.abs(e.clientX - startX) > 6) hasDragged = true;

    const deltaDeg = dx * 0.28;
    state.carousel.rotationY += deltaDeg;
    velocity = (deltaDeg / dt) * 16;
    lastX = e.clientX;
    lastTime = now;

    if (state.carousel.count === 1 && hasDragged) {
      const frontIdx = ((Math.round(-state.carousel.rotationY / CAROUSEL_STEP) % CAROUSEL_COUNT) + CAROUSEL_COUNT) % CAROUSEL_COUNT;
      state.carousel.selectedIndices = [frontIdx];
      updateCarouselFooter();
    }
    updateCarouselRingVisuals('');
  };

  const onUp = () => {
    if (!isDown) return;
    isDown = false;
    viewport.classList.remove('dragging');
    if (!state.carousel) return;

    if (!hasDragged) return;

    // Smooth circular inertia glide, then snap cleanly to nearest pack!
    const glide = () => {
      if (!state.carousel) return;
      velocity *= 0.92;
      state.carousel.rotationY += velocity;
      if (state.carousel.count === 1) {
        const frontIdx = ((Math.round(-state.carousel.rotationY / CAROUSEL_STEP) % CAROUSEL_COUNT) + CAROUSEL_COUNT) % CAROUSEL_COUNT;
        state.carousel.selectedIndices = [frontIdx];
        updateCarouselFooter();
      }
      updateCarouselRingVisuals('');
      if (Math.abs(velocity) > 0.14) {
        _carouselInertiaRaf = requestAnimationFrame(glide);
      } else {
        _carouselInertiaRaf = null;
        const nearestIdx = ((Math.round(-state.carousel.rotationY / CAROUSEL_STEP) % CAROUSEL_COUNT) + CAROUSEL_COUNT) % CAROUSEL_COUNT;
        if (state.carousel.count === 1) state.carousel.selectedIndices = [nearestIdx];
        rotateCarouselToIndex(nearestIdx, 'smooth-spin', 0);
        updateCarouselFooter();
      }
    };
    _carouselInertiaRaf = requestAnimationFrame(glide);
  };

  viewport.addEventListener('pointerdown', onDown);
  window.addEventListener('pointermove', onMove);
  window.addEventListener('pointerup', onUp);

  _carouselDragCleanup = () => {
    window.removeEventListener('pointermove', onMove);
    window.removeEventListener('pointerup', onUp);
  };

  // Prevent accidental pack click right after a drag gesture
  viewport.addEventListener('click', (e) => {
    if (hasDragged) {
      e.stopPropagation();
      hasDragged = false;
    }
  }, true);

  // Wheel scroll spins the 3D ring smoothly too
  viewport.addEventListener('wheel', (e) => {
    if (!state.carousel || state.carousel.luckySpinning) return;
    e.preventDefault();
    stopCarouselMotion();
    const delta = Math.abs(e.deltaX) > Math.abs(e.deltaY) ? e.deltaX : e.deltaY;
    state.carousel.rotationY -= delta * 0.12;
    if (state.carousel.count === 1) {
      const frontIdx = ((Math.round(-state.carousel.rotationY / CAROUSEL_STEP) % CAROUSEL_COUNT) + CAROUSEL_COUNT) % CAROUSEL_COUNT;
      state.carousel.selectedIndices = [frontIdx];
      updateCarouselFooter();
    }
    updateCarouselRingVisuals('');
  }, { passive: false });
}

function renderPackCarouselModal() {
  const c = state.carousel;
  if (!c) return;
  const { pack, count, isDemo } = c;

  // 20 completely identical crinkled foil booster packs around the 3D circle
  let packsHtml = '';
  for (let i = 0; i < CAROUSEL_COUNT; i++) {
    packsHtml += `
      <div class="carousel-pack-3d is-booster" onclick="clickCarouselPack3D(${i})">
        ${renderBoosterPackVisual(pack, { showSelectedBadge: true, compact: true })}
      </div>`;
  }

  openModal(`
    <div class="carousel-stage-head">
      <div>
        <div style="display:flex;align-items:center;gap:8px;flex-wrap:wrap;">
          <h2 style="font-family:'Space Grotesk',sans-serif;font-size:1.38rem;">
            ${pack.icon} ${esc(pack.name)} — Pick ${count > 1 ? `${count} Packs` : 'a Pack'}
          </h2>
          ${isDemo ? `<span class="fun-mode-pill">🎮 Open 4 Fun • Free Preview</span>` : ''}
        </div>
        <div class="muted-xs" style="margin-top:3px;">
          ${isDemo
            ? `Free preview — no coins spent &amp; pulled card is not saved • Volatility: <strong style="color:var(--text-gold);">${esc(state.volatility.toUpperCase())}</strong>`
            : `20 sealed mystery packs • Drag the ring in 3D to choose • Volatility: <strong style="color:var(--text-gold);">${esc(state.volatility.toUpperCase())}</strong>`}
        </div>
      </div>
      <div style="display:flex;gap:6px;align-items:center;">
        <button id="sound-toggle-btn" class="btn btn-xs" title="Toggle Sound" onclick="toggleMuteSound()">${state.muted ? '🔇' : '🔊'}</button>
        <button class="btn btn-xs" onclick="closeModal()">✕</button>
      </div>
    </div>

    <div id="carousel-3d-viewport" class="carousel-3d-viewport">
      <div class="carousel-3d-floor"></div>
      <button class="carousel-arrow left" onclick="stepCarousel3D(-1)" aria-label="Spin left">‹</button>
      <div id="carousel-3d-ring" class="carousel-3d-ring">${packsHtml}</div>
      <button class="carousel-arrow right" onclick="stepCarousel3D(1)" aria-label="Spin right">›</button>
      <div class="carousel-drag-hint">↔ Drag anywhere to spin the 3D pack ring</div>
    </div>

    <div style="display:flex;justify-content:space-between;align-items:center;gap:12px;flex-wrap:wrap;padding-top:10px;border-top:1px solid var(--border);">
      <div style="display:flex;gap:10px;flex-wrap:wrap;align-items:center;">
        <button class="btn btn-primary btn-sm" onclick="luckyPickCarousel()">🎲 Lucky Pick</button>
        <span id="carousel-selection-status" class="muted-xs"></span>
      </div>
      <div style="display:flex;gap:8px;">
        <button class="btn" onclick="closeModal()">Cancel</button>
        <button id="carousel-tear-btn" class="btn btn-gold" onclick="enterTearStage()"></button>
      </div>
    </div>
  `, false, true);

  updateCarouselRingVisuals('');
  updateCarouselFooter();
  attach3DCarouselDrag();
}

// ============================================================================
// INTERACTIVE FOIL TEAR-OPEN STAGE + TIERED RARITY DRAMA
// ============================================================================
const BAND_RANK = { floor: 1, sub: 2, breakeven: 3, hit: 4, chase: 5, grail: 6 };

const BAND_DRAMA = {
  floor:     { color: '#94a3b8', delayMs: 420,  shake: '',                  confetti: 0,  banner: '' },
  sub:       { color: '#38bdf8', delayMs: 620,  shake: '',                  confetti: 10, banner: '' },
  breakeven: { color: '#22c55e', delayMs: 820,  shake: '',                  confetti: 18, banner: '' },
  hit:       { color: '#a855f7', delayMs: 1200, shake: 'stage-shake-hit',   confetti: 32, banner: '✨ BIG HIT INCOMING! ✨' },
  chase:     { color: '#f59e0b', delayMs: 1650, shake: 'stage-shake-chase', confetti: 52, banner: '🔥 CHASE CARD DETECTED!! 🔥' },
  grail:     { color: '#ec4899', delayMs: 2200, shake: 'stage-shake-grail', confetti: 85, banner: '👑 GRAIL PULL DETECTED!! 👑' },
};

function enterTearStage() {
  const c = state.carousel;
  if (!c || c.selectedIndices.length !== c.count || c.luckySpinning) return;
  stopCarouselAnimations();
  const { pack, count, isDemo } = c;
  const styleId = getCurrentPackStyleId();
  const stMeta = getPackStyleMeta(styleId);

  state.modalLocked = true; // prevent accidental dismiss mid-tear

  openModal(`
    <div id="tear-stage-root" class="tear-stage">
      <div style="position:absolute;top:0;right:0;display:flex;gap:6px;">
        <button id="sound-toggle-btn" class="btn btn-xs" onclick="toggleMuteSound()">${state.muted ? '🔇' : '🔊'}</button>
      </div>
      <div id="tear-hype-slot"></div>
      ${isDemo ? `<div class="fun-mode-pill" style="margin-bottom:6px;">🎮 OPEN 4 FUN — FREE PREVIEW (NOT SAVED)</div>` : ''}
      <h2 style="font-family:'Space Grotesk',sans-serif;font-size:1.35rem;">
        ${count > 1 ? `${count}x ` : ''}${esc(pack.name)}
      </h2>
      <div id="tear-instruction" class="muted-xs" style="margin-top:4px;">
        Swipe across or click the top serrated foil crimp to tear open!
      </div>

      <div id="rarity-burst-ring" class="rarity-burst-ring"></div>

      <div class="tear-pack-wrapper is-booster-tear pack-style-${esc(styleId)}">
        <div id="tear-top-strip" class="tear-top-strip is-booster-top" style="background:${pack.gradient};">
          <div class="booster-crimp"></div>
          <div class="booster-pillow"></div>
          <div class="booster-style-layer"></div>
          <div class="booster-crinkle"></div>
          <div class="booster-glare"></div>
          <div class="tear-strip-label">✂️ TEAR OPEN ➔</div>
          <div id="tear-progress-bar" class="tear-progress-bar"></div>
        </div>
        <div id="tear-pack-body" class="tear-pack-body is-booster-body" style="background:${pack.gradient};">
          ${renderBoosterArtSvg(styleId)}
          <div class="booster-style-layer"></div>
          <div class="booster-pillow"></div>
          <div class="booster-crinkle"></div>
          <div class="booster-glare"></div>
          <div class="booster-content" style="padding:12px 14px 10px;">
            <span class="booster-brand-bar">${esc(stMeta.brand)}</span>
            <div class="booster-medallion" style="width:76px;height:76px;font-size:2.6rem;"><span>${pack.icon}</span></div>
            <div class="booster-title-plate" style="padding:7px 8px;">
              <div class="booster-pack-name" style="font-size:1.12rem;">${esc(pack.name)}</div>
            </div>
            <span class="pack-price-badge" style="font-size:0.88rem;padding:4px 12px;">${gbp(pack.price_pence)}</span>
          </div>
          <div class="booster-crimp is-bottom"></div>
        </div>
      </div>

      <button id="quick-tear-btn" class="btn btn-gold" onclick="executeTearOpen()">
        ✂️ Tear Pack Open
      </button>
    </div>
  `, false, true);

  attachTearSwipeGesture();
}

function attachTearSwipeGesture() {
  const strip = document.getElementById('tear-top-strip');
  const bar = document.getElementById('tear-progress-bar');
  if (!strip) return;

  let dragging = false;
  let startX = 0;
  let torn = false;

  const startDrag = (clientX) => {
    if (torn) return;
    dragging = true;
    startX = clientX;
  };

  const moveDrag = (clientX) => {
    if (!dragging || torn) return;
    const dx = Math.max(0, clientX - startX);
    const pct = Math.min(100, Math.round((dx / 120) * 100));
    if (bar) bar.style.width = `${pct}%`;
    strip.style.transform = `translateX(${Math.min(26, dx * 0.22)}px) rotate(${Math.min(5, dx * 0.04)}deg)`;
    if (pct >= 75) {
      torn = true;
      dragging = false;
      executeTearOpen();
    }
  };

  const endDrag = () => {
    if (!dragging || torn) return;
    dragging = false;
    // A quick click/tap on the top strip also tears open!
    torn = true;
    if (bar) bar.style.width = '100%';
    executeTearOpen();
  };

  strip.addEventListener('pointerdown', (e) => {
    strip.setPointerCapture?.(e.pointerId);
    startDrag(e.clientX);
  });
  strip.addEventListener('pointermove', (e) => moveDrag(e.clientX));
  strip.addEventListener('pointerup', endDrag);
}

let _tearInFlight = false;
async function executeTearOpen() {
  if (_tearInFlight || !state.carousel) return;
  _tearInFlight = true;

  const { pack, count, isDemo } = state.carousel;
  const strip = document.getElementById('tear-top-strip');
  const body = document.getElementById('tear-pack-body');
  const btn = document.getElementById('quick-tear-btn');
  const instr = document.getElementById('tear-instruction');

  if (btn) btn.disabled = true;
  if (strip) strip.classList.add('torn');
  playRipSound('tear');
  if (instr) instr.textContent = isDemo ? 'Revealing preview pull...' : 'Revealing pull...';

  try {
    const res = await api('/api/packs/open', {
      method: 'POST',
      body: JSON.stringify({ pack_id: pack.id, volatility: state.volatility, count, demo: Boolean(isDemo) }),
    });

    // Determine highest-rated pull to scale the dramatic animation!
    let topBand = 'floor';
    for (const p of res.pulls) {
      if ((BAND_RANK[p.band] || 1) > (BAND_RANK[topBand] || 1)) {
        topBand = p.band;
      }
    }

    const drama = BAND_DRAMA[topBand] || BAND_DRAMA.floor;
    const stageEl = document.getElementById('tear-stage-root');
    const burstEl = document.getElementById('rarity-burst-ring');
    const hypeSlot = document.getElementById('tear-hype-slot');

    if (body) body.classList.add('opening');

    // Fire rarity glow burst & drama based on card rating!
    if (burstEl) {
      burstEl.style.background =
        topBand === 'grail'
          ? 'radial-gradient(circle, #ffffff 0%, #fde047 25%, #ec4899 55%, #a855f7 80%, transparent 100%)'
          : `radial-gradient(circle, #ffffff 0%, ${drama.color} 45%, transparent 78%)`;
      burstEl.classList.add('active');
    }

    if (drama.shake && stageEl) {
      stageEl.classList.add(drama.shake);
    }

    if (drama.banner && hypeSlot) {
      hypeSlot.innerHTML = `<div class="hype-banner hype-${topBand}">${drama.banner}</div>`;
    }

    if (drama.confetti > 0 && stageEl) {
      spawnConfetti(stageEl, drama.confetti, topBand);
    }

    playRipSound(topBand);

    await new Promise(r => setTimeout(r, drama.delayMs));
    if (!isDemo) {
      await refreshAll(true);
      pulseCoins();
      celebrateUnlockedAchievements(res.unlocked_achievements);
    }

    _tearInFlight = false;
    showRipRevealModal(res.pack, res.pulls, false, Boolean(isDemo));
  } catch (err) {
    _tearInFlight = false;
    state.modalLocked = false;
    closeModal();
    toast(err.message, 'error');
  }
}

function spawnConfetti(container, count, band) {
  const layer = document.createElement('div');
  layer.className = 'confetti-layer';
  const palettes = {
    sub: ['#38bdf8', '#bae6fd', '#ffffff'],
    breakeven: ['#22c55e', '#86efac', '#fde047'],
    hit: ['#a855f7', '#e879f9', '#38bdf8', '#ffffff'],
    chase: ['#f59e0b', '#fde047', '#fb923c', '#ffffff'],
    grail: ['#ec4899', '#fde047', '#a855f7', '#38bdf8', '#22c55e', '#ffffff'],
  };
  const colors = palettes[band] || palettes.hit;

  for (let i = 0; i < count; i++) {
    const p = document.createElement('div');
    p.className = 'confetti-piece';
    const angle = Math.random() * Math.PI * 2;
    const dist = 120 + Math.random() * 290;
    const tx = Math.round(Math.cos(angle) * dist);
    const ty = Math.round(Math.sin(angle) * dist - 40);
    const rot = Math.round((Math.random() - 0.5) * 900);
    const dur = (0.9 + Math.random() * 0.9).toFixed(2);
    p.style.background = colors[i % colors.length];
    p.style.setProperty('--tx', `${tx}px`);
    p.style.setProperty('--ty', `${ty}px`);
    p.style.setProperty('--rot', `${rot}deg`);
    p.style.setProperty('--dur', `${dur}s`);
    layer.appendChild(p);
  }
  container.appendChild(layer);
}

// ============================================================================
// REVEAL SCREEN WITH EXPLICIT SELL / VAULT -> THEN CLOSE
// ============================================================================
function showRipRevealModal(pack, pulls, isFreeReward = false, isDemo = false) {
  state.ripSession = {
    pack,
    count: pulls.length,
    isFreeReward,
    isDemo: Boolean(isDemo),
    pulls: pulls.map(p => ({ ...p, decision: isDemo ? 'demo' : 'pending', is_locked: false })),
  };
  state.modalLocked = !isDemo; // Must choose Sell or Vault for real pulls; Open 4 Fun can close immediately!
  renderRipRevealModal(true);
}

function renderRipRevealModal(isInitialReveal = false) {
  const sess = state.ripSession;
  if (!sess) return;
  const { pack, pulls, isFreeReward, isDemo } = sess;

  const totalMarket = pulls.reduce((s, p) => s + p.market_value_pence, 0);
  const pendingPulls = isDemo ? [] : pulls.filter(p => p.decision === 'pending');
  const pendingSellTotal = pendingPulls.reduce((s, p) => s + p.sell_value_pence, 0);
  const allDecided = isDemo || pendingPulls.length === 0;
  state.modalLocked = !allDecided;

  let topBand = 'floor';
  for (const p of pulls) {
    if ((BAND_RANK[p.band] || 1) > (BAND_RANK[topBand] || 1)) topBand = p.band;
  }

  const heading = isDemo
    ? (topBand === 'grail'
        ? '👑 YOU COULD HAVE PULLED A GRAIL!!'
        : topBand === 'chase'
        ? '🔥 YOU COULD HAVE HIT A CHASE CARD!'
        : topBand === 'hit'
        ? '✨ YOU COULD HAVE PULLED A BIG HIT!'
        : `🎮 ${esc(pack.name)} — What You Could Have Pulled`)
    : (topBand === 'grail'
        ? '👑 MASSIVE GRAIL PULL!!'
        : topBand === 'chase'
        ? '🔥 CHASE HIT UNLOCKED!'
        : topBand === 'hit'
        ? '✨ BIG HIT PULLED!'
        : isFreeReward
        ? `🎁 Free ${esc(pack.name)} Reveal!`
        : `🎴 ${esc(pack.name)} Reveal`);

  const cardsHtml = pulls
    .map((p, idx) => {
      let actionHtml = '';
      if (isDemo) {
        const diff = p.market_value_pence - pack.price_pence;
        actionHtml = `
          <div style="margin-top:8px;padding:7px 9px;border-radius:9px;background:var(--surface-inset);border:1px dashed var(--border-strong);font-size:0.76rem;text-align:center;">
            <div style="font-weight:800;color:var(--text-blue);">🎮 Open 4 Fun — Not Saved</div>
            <div class="muted-xs" style="margin-top:2px;">
              If bought for ${gbp(pack.price_pence)}: <strong class="mono" style="color:${diff >= 0 ? 'var(--text-green)' : 'var(--text-red)'};">${diff >= 0 ? '+' : ''}${gbp(diff)}</strong>
            </div>
          </div>`;
      } else if (p.decision === 'pending') {
        actionHtml = `
          <div class="decision-btn-row">
            <button class="btn btn-gold btn-sm" onclick="decideRipCard(${p.vault_id}, 'sell')">
              💰 Sell (${gbp(p.sell_value_pence)})
            </button>
            <button class="btn btn-green btn-sm" onclick="decideRipCard(${p.vault_id}, 'vault')">
              💎 Vault
            </button>
          </div>`;
      } else if (p.decision === 'sold') {
        actionHtml = `<div class="decision-done-pill decision-done-sold">✓ Sold for ${gbp(p.sold_pence || p.sell_value_pence)}</div>`;
      } else {
        actionHtml = `
          <div style="display:flex;gap:6px;align-items:center;margin-top:10px;">
            <div class="decision-done-pill decision-done-vaulted" style="margin-top:0;flex:1;">✓ Kept in Vault</div>
            <button class="btn btn-xs" title="Lock card in Vault" onclick="lockCard(${p.vault_id}, true)">
              ${p.is_locked ? '🔒' : '🔓'}
            </button>
          </div>`;
      }

      const dramaClass = isInitialReveal ? `drama-${p.band}` : '';
      return `
        <div class="pull-reveal-card band-${p.band} ${dramaClass}" style="animation-delay:${isInitialReveal ? idx * 0.14 : 0}s">
          ${renderCardVisual(p)}
          <div style="margin-top:10px;">
            <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:5px;">
              <span class="band-pill band-bg-${p.band}">${esc(p.band_label || p.band)}</span>
              <span class="muted-xs mono">${esc(p.grade)}</span>
            </div>
            <div style="font-weight:800;font-size:0.96rem;">${esc(p.card_name)}</div>
            <div class="muted-xs">${esc(p.set_name)} • ${esc(p.rarity)}</div>
            <div style="margin-top:8px;display:flex;justify-content:space-between;align-items:baseline;">
              <span class="muted-xs">Market Value</span>
              <span class="mono" style="font-size:1.12rem;font-weight:800;color:var(--text-gold);">${gbp(p.market_value_pence)}</span>
            </div>
            ${actionHtml}
          </div>
        </div>`;
    })
    .join('');

  const u = activeUser();
  const canBuyReal = u && !isHouseholdAccount() && u.coins_pence >= pack.price_pence;
  const canPickAnother = !isFreeReward && !isDemo && u && u.coins_pence >= pack.price_pence * sess.count;

  let footerHtml = '';
  if (isDemo) {
    footerHtml = `
      <div style="display:flex;justify-content:center;gap:10px;flex-wrap:wrap;margin-top:14px;">
        <button class="btn btn-fun" onclick="openPackCarousel('${esc(pack.id)}', 1, true)">
          🎮 Open Another 4 Fun (Free)
        </button>
        ${
          canBuyReal
            ? `<button class="btn btn-gold" onclick="openPackCarousel('${esc(pack.id)}', 1, false)">
                 🎴 Buy &amp; Rip for Real (${gbp(pack.price_pence)})
               </button>`
            : ''
        }
        <button class="btn" onclick="finishRipSession()">Close</button>
      </div>`;
  } else if (!allDecided) {
    footerHtml = `
      <div style="margin-top:12px;">
        <div class="muted-xs" style="margin-bottom:10px;">
          Choose <strong>Sell</strong> or <strong>Vault</strong> ${pulls.length > 1 ? 'for each card' : 'for your card'} to continue
        </div>
        ${
          pendingPulls.length > 1
            ? `<div style="display:flex;justify-content:center;gap:10px;flex-wrap:wrap;">
                 <button class="btn btn-gold" onclick="decideAllRipCards('sell')">💰 Sell All Remaining (${gbp(pendingSellTotal)})</button>
                 <button class="btn btn-green" onclick="decideAllRipCards('vault')">💎 Vault All Remaining</button>
               </div>`
            : ''
        }
      </div>`;
  } else {
    footerHtml = `
      <div style="display:flex;justify-content:center;gap:10px;flex-wrap:wrap;margin-top:14px;">
        ${
          canPickAnother
            ? `<button class="btn btn-primary" onclick="openPackCarousel('${pack.id}', ${sess.count}, false)">
                 🎴 Pick Another Pack (${gbp(pack.price_pence * sess.count)})
               </button>`
            : ''
        }
        <button class="btn btn-gold" onclick="finishRipSession()">Close</button>
      </div>`;
  }

  openModal(`
    <div id="reveal-stage-root" class="rip-stage" style="position:relative;overflow:hidden;">
      ${isDemo ? `<div class="fun-mode-pill" style="margin-bottom:8px;">🎮 OPEN 4 FUN PREVIEW — NO COINS SPENT • CARD NOT SAVED</div>` : ''}
      ${topBand === 'grail' || topBand === 'chase' || topBand === 'hit' ? `<div class="hype-banner hype-${topBand}">${heading}</div>` : `<h2 style="font-family:'Space Grotesk',sans-serif;font-size:1.45rem;">${heading}</h2>`}
      <div class="muted-xs" style="margin-top:4px;">
        ${isDemo
          ? `Preview Card Value: <strong class="mono" style="color:var(--text-gold);">${gbp(totalMarket)}</strong> • Pack Price: <strong class="mono">${gbp(pack.price_pence)}</strong> (Not Charged)`
          : `Total Pull Value: <strong class="mono" style="color:var(--text-gold);">${gbp(totalMarket)}</strong> • Your Balance: <strong class="mono" style="color:var(--text-green);">${gbp(u?.coins_pence || 0)}</strong>`}
      </div>
      <div class="pulls-reveal-grid">${cardsHtml}</div>
      ${footerHtml}
    </div>
  `, false, true);

  if (isInitialReveal && (topBand === 'hit' || topBand === 'chase' || topBand === 'grail')) {
    const revRoot = document.getElementById('reveal-stage-root');
    if (revRoot) spawnConfetti(revRoot, topBand === 'grail' ? 75 : topBand === 'chase' ? 45 : 22, topBand);
  }
}

async function decideRipCard(vaultId, action) {
  const sess = state.ripSession;
  if (!sess) return;
  const card = sess.pulls.find(p => p.vault_id === vaultId);
  if (!card || card.decision !== 'pending') return;

  if (action === 'sell') {
    try {
      const res = await api(`/api/vault/${vaultId}/sell`, { method: 'POST', body: '{}' });
      card.decision = 'sold';
      card.sold_pence = res.sold_pence;
      pulseCoins();
      toast(`Sold ${card.card_name} for +${gbp(res.sold_pence)}!`, 'gold');
      await refreshAll(true);
      renderRipRevealModal(false);
    } catch (err) {
      toast(err.message, 'error');
    }
  } else {
    card.decision = 'vaulted';
    try {
      const res = await api(`/api/vault/${vaultId}/confirm-vault`, { method: 'POST', body: '{}' });
      celebrateUnlockedAchievements(res.unlocked_achievements);
    } catch {}
    toast(`💎 Vaulted ${card.card_name}!`, 'success');
    await refreshAll(true);
    renderRipRevealModal(false);
  }
}

async function decideAllRipCards(action) {
  const sess = state.ripSession;
  if (!sess) return;
  const pending = sess.pulls.filter(p => p.decision === 'pending');
  for (const card of pending) {
    await decideRipCard(card.vault_id, action);
  }
}

function finishRipSession() {
  state.ripSession = null;
  state.modalLocked = false;
  closeModal();
}

function sellVaultCard(vaultId) {
  const card = (state.vaultCards || []).find(c => Number(c.id) === Number(vaultId));
  if (!card) {
    confirmSellVaultCard(vaultId);
    return;
  }
  const sellRate = Number(state.vaultMeta?.sell_back_rate || 0.85);
  const marketPence = Number(card.market_value_pence ?? card.value_pence ?? 0);
  const estSell = Number(card.sell_value_pence ?? Math.round(marketPence * sellRate));
  openModal(`
    <h2 style="font-family:'Space Grotesk',sans-serif;margin-bottom:8px;">💰 Confirm Card Sale</h2>
    <p class="muted-xs" style="margin-bottom:14px;">Are you sure you want to sell this card from your Vault?</p>
    <div class="card" style="padding:14px;margin-bottom:14px;background:var(--surface-inset);">
      <div style="font-weight:800;font-size:1rem;">${esc(card.card_name)}</div>
      <div class="muted-xs" style="margin-top:3px;">${esc(card.set_name || '')}${card.grade && card.grade !== 'Raw' ? ` • ${esc(card.grade)}` : ''}</div>
      <div style="margin-top:10px;display:flex;gap:8px;align-items:center;">
        <span class="reward-chip mono">Sell Value: +${gbp(estSell)}</span>
        <span class="muted-xs">(Est. Market: ${gbp(marketPence)})</span>
      </div>
    </div>
    <div style="display:flex;justify-content:flex-end;gap:8px;">
      <button type="button" class="btn" onclick="closeModal()">Cancel</button>
      <button type="button" class="btn btn-gold" onclick="confirmSellVaultCard(${card.id})">💰 Confirm Sell (+${gbp(estSell)})</button>
    </div>
  `);
}

async function confirmSellVaultCard(vaultId) {
  try {
    const res = await api(`/api/vault/${vaultId}/sell`, { method: 'POST', body: '{}' });
    pulseCoins();
    toast(`Card sold for +${gbp(res.sold_pence)}!`, 'gold');
    closeModal();
    await refreshAll(true);
  } catch (err) {
    toast(err.message, 'error');
  }
}

async function lockCard(vaultId, silentClose = false) {
  try {
    const res = await api(`/api/vault/${vaultId}/lock`, { method: 'POST', body: '{}' });
    toast(res.is_locked ? '🔒 Card locked in Vault' : '🔓 Card unlocked');
    if (state.ripSession) {
      const c = state.ripSession.pulls.find(p => p.vault_id === vaultId);
      if (c) {
        c.is_locked = res.is_locked;
        renderRipRevealModal(false);
      }
    }
    if (!silentClose) {
      await fetchVault();
      openCardInspector(vaultId);
    }
    renderCurrentTab();
  } catch (err) {
    toast(err.message, 'error');
  }
}

async function bulkSell(mode, maxPence = 200) {
  const labels = {
    low_bands: 'all unlocked Floor & Sub-Break cards',
    duplicates: 'all unlocked duplicate copies (keeping highest-value copy of each)',
    under_pence: `all unlocked cards valued at ${gbp(maxPence)} or less`,
  };
  if (!confirm(`Instant-sell ${labels[mode]}? Locked cards are always protected.`)) return;

  try {
    const res = await api('/api/vault/bulk-sell', {
      method: 'POST',
      body: JSON.stringify({ mode, max_pence: maxPence }),
    });
    if (res.sold_count === 0) {
      toast('No unlocked cards matched that rule.', 'error');
      return;
    }
    pulseCoins();
    toast(`Sold ${res.sold_count} cards for +${gbp(res.total_sold_pence)}!`, 'gold');
    await refreshAll(true);
  } catch (err) {
    toast(err.message, 'error');
  }
}

// === DAILY WHEEL & FREE PACK ===
async function triggerDailySpin() {
  if (state.wheelSpinning) return;
  const btn = document.getElementById('spin-btn');
  if (btn) btn.disabled = true;
  state.wheelSpinning = true;

  try {
    const res = await api('/api/rewards/daily-spin', { method: 'POST', body: '{}' });
    const n = res.segments.length;
    const step = 360 / n;
    const targetMod = (360 - (res.segment_index * step + step / 2)) % 360;
    const currentMod = state.wheelAngle % 360;
    const delta = ((targetMod - currentMod) + 360) % 360;
    state.wheelAngle += 360 * 5 + delta;

    const svg = document.getElementById('daily-wheel-svg');
    if (svg) svg.style.transform = `rotate(${state.wheelAngle}deg)`;

    setTimeout(async () => {
      state.wheelSpinning = false;
      pulseCoins();
      toast(`🎡 Wheel landed on: ${res.segment.label}!`, 'gold');
      await refreshAll(true);
      if (res.bonus_pulls && res.bonus_pulls.length > 0 && res.bonus_pack) {
        showRipRevealModal(res.bonus_pack, res.bonus_pulls, true);
      }
    }, 4350);
  } catch (err) {
    state.wheelSpinning = false;
    if (btn) btn.disabled = false;
    toast(err.message, 'error');
  }
}

async function claimDailyFreePack() {
  try {
    const res = await api('/api/rewards/daily-free-pack', {
      method: 'POST',
      body: JSON.stringify({ volatility: state.volatility }),
    });
    state.lastRipContext = { packId: res.pack.id, count: 1, pulls: res.pulls };
    await refreshAll(true);
    showRipRevealModal(res.pack, res.pulls, true);
  } catch (err) {
    toast(err.message, 'error');
  }
}

// === REAL-LIFE REWARD SHOP ACTIONS ===
function openRedeemModal(rewardId) {
  const rw = (state.data.shop_rewards || []).find(x => x.id === rewardId);
  if (!rw) return;
  const today = isoDateOffset(0);
  const tomorrow = isoDateOffset(1);
  openModal(`
    <h2 style="font-family:'Space Grotesk',sans-serif;margin-bottom:6px;">${esc(rw.icon)} Redeem "${esc(rw.title)}"</h2>
    <p class="muted-xs" style="margin-bottom:12px;">Cost: <strong class="mono" style="color:var(--text-gold);">${gbp(rw.cost_pence)}</strong></p>
    ${
      rw.protects_streak
        ? `<div class="dayoff-callout">
             <strong>🛡️ No-Chore / Day Off Protection:</strong> On your chosen date, your daily chore streak will NOT break and active Monthly Co-Op Goals are shielded from failing!
           </div>`
        : ''
    }
    <form onsubmit="submitRedeemReward(event, ${rw.id})">
      <div class="form-group">
        <label>When do you want to use this reward? *</label>
        <input type="hidden" id="redeem-mode-input" name="when_mode" value="today" />
        <div class="redeem-when-pills">
          <button type="button" class="redeem-when-btn active" data-when="today" onclick="setRedeemWhenMode('today', '${today}')">Today</button>
          <button type="button" class="redeem-when-btn" data-when="tomorrow" onclick="setRedeemWhenMode('tomorrow', '${tomorrow}')">Tomorrow</button>
          <button type="button" class="redeem-when-btn" data-when="custom" onclick="setRedeemWhenMode('custom', '')">Pick Date</button>
          <button type="button" class="redeem-when-btn" data-when="later" onclick="setRedeemWhenMode('later', '')">Save Later</button>
        </div>
        <div id="redeem-date-picker-container">
          ${renderDatePickerField({ name: 'scheduled_date', id: 'redeem-date-input', value: today, min: today, required: true })}
        </div>
        <div id="redeem-later-hint" class="muted-xs hidden" style="margin-top:5px;">
          📦 Saved in your Reward Passes — you can choose the date whenever you're ready to activate it!
        </div>
      </div>
      <div class="form-group">
        <label>Note / Request Details (optional)</label>
        <input name="note" placeholder="e.g. Friday night Thai takeaway or Sunday rest day!" />
      </div>
      <div style="display:flex;justify-content:flex-end;gap:8px;">
        <button type="button" class="btn" onclick="closeModal()">Cancel</button>
        <button type="submit" class="btn btn-gold">Confirm Redeem (${gbp(rw.cost_pence)})</button>
      </div>
    </form>
  `);
}

function setRedeemWhenMode(mode, presetDate) {
  const modeInput = document.getElementById('redeem-mode-input');
  const pickerBox = document.getElementById('redeem-date-picker-container');
  const laterHint = document.getElementById('redeem-later-hint');
  if (modeInput) modeInput.value = mode;
  document.querySelectorAll('.redeem-when-btn').forEach(b => {
    b.classList.toggle('active', b.dataset.when === mode);
  });
  if (!pickerBox) return;
  if (mode === 'later') {
    pickerBox.classList.add('hidden');
    closeAllPickers();
    if (laterHint) laterHint.classList.remove('hidden');
  } else {
    pickerBox.classList.remove('hidden');
    if (laterHint) laterHint.classList.add('hidden');
    if (presetDate) {
      setDatePickerValue('redeem-date-input', presetDate);
      closeAllPickers();
    } else if (mode === 'custom') {
      toggleDatePicker('redeem-date-input', true);
    }
  }
}

async function submitRedeemReward(e, rewardId) {
  e.preventDefault();
  const fd = new FormData(e.target);
  const mode = fd.get('when_mode');
  const useLater = mode === 'later';
  const scheduledDate = useLater ? null : String(fd.get('scheduled_date') || '').trim();
  try {
    const res = await api(`/api/rewards/shop/${rewardId}/redeem`, {
      method: 'POST',
      body: JSON.stringify({
        note: fd.get('note'),
        use_later: useLater,
        scheduled_date: scheduledDate,
      }),
    });
    closeModal();
    pulseCoins();
    if (res.protects_streak && res.scheduled_date) {
      toast(`🛡️ Day Off Pass scheduled for ${formatFriendlyDate(res.scheduled_date)} — streak & goals protected!`, 'gold');
    } else if (res.scheduled_date) {
      toast(`🎁 Reward scheduled for ${formatFriendlyDate(res.scheduled_date)}!`, 'gold');
    } else {
      toast('📦 Reward saved! Pick a date whenever you want to use it.', 'gold');
    }
    celebrateUnlockedAchievements(res.unlocked_achievements);
    await refreshAll(true);
  } catch (err) {
    toast(err.message, 'error');
  }
}

function openScheduleRedemptionModal(redemptionId) {
  const r = (state.data.redemptions || []).find(x => x.id === redemptionId);
  const fallback = r || null;
  const today = isoDateOffset(0);
  const currentVal = fallback?.scheduled_date || today;
  openModal(`
    <h2 style="font-family:'Space Grotesk',sans-serif;margin-bottom:8px;">📅 Schedule Reward Pass</h2>
    <p class="muted-xs" style="margin-bottom:12px;">
      ${fallback ? `${esc(fallback.reward_icon)} <strong>${esc(fallback.reward_title)}</strong>` : 'Choose when to use this reward pass.'}
    </p>
    ${
      fallback?.protects_streak
        ? `<div class="dayoff-callout">🛡️ Choosing a date activates Day Off streak &amp; Monthly Co-Op Goal protection on that day and displays it on the Calendar!</div>`
        : ''
    }
    <form onsubmit="submitScheduleRedemption(event, ${redemptionId})">
      <div class="form-group">
        <label>Date to Use Reward</label>
        ${renderDatePickerField({ name: 'scheduled_date', id: 'reschedule-date-input', value: currentVal, min: today, required: true })}
      </div>
      <div style="display:flex;justify-content:flex-end;gap:8px;">
        <button type="button" class="btn" onclick="closeModal()">Cancel</button>
        <button type="submit" class="btn btn-gold">Save Date</button>
      </div>
    </form>
  `);
}

async function submitScheduleRedemption(e, redemptionId) {
  e.preventDefault();
  const fd = new FormData(e.target);
  const scheduledDate = String(fd.get('scheduled_date') || '').trim();
  try {
    await api(`/api/rewards/redemptions/${redemptionId}/schedule`, {
      method: 'PATCH',
      body: JSON.stringify({ scheduled_date: scheduledDate }),
    });
    closeModal();
    toast(`📅 Scheduled for ${formatFriendlyDate(scheduledDate)}!`, 'gold');
    await refreshAll(true);
  } catch (err) {
    toast(err.message, 'error');
  }
}

async function resolveRedemption(id, action) {
  try {
    await api(`/api/admin/rewards/redemptions/${id}/resolve`, {
      method: 'POST',
      body: JSON.stringify({ action }),
    });
    toast(action === 'refund' ? 'Redemption refunded to member' : 'Reward marked as fulfilled!');
    await refreshAll(true);
  } catch (err) {
    toast(err.message, 'error');
  }
}

function openAddShopRewardModal() {
  openModal(`
    <h2 style="font-family:'Space Grotesk',sans-serif;margin-bottom:14px;">🎁 Add Household Reward</h2>
    <form onsubmit="submitNewShopReward(event)">
      <div class="form-row">
        <div class="form-group">
          <label>Title</label>
          <input name="title" placeholder="e.g. Pick A Takeaway" required />
        </div>
        <div class="form-group">
          <label>Emoji Icon</label>
          ${renderEmojiPickerField('icon', '🍕', 'rewards')}
        </div>
      </div>
      <div class="form-group">
        <label>Description</label>
        <input name="description" placeholder="What does this reward include?" />
      </div>
      <div class="form-group">
        <label>Cost (£ GBP)</label>
        <input name="cost_gbp" type="number" step="0.01" min="0.01" value="5.00" required />
      </div>
      <div class="form-group">
        <label style="display:flex;align-items:center;gap:8px;cursor:pointer;color:var(--text);">
          <input type="checkbox" name="protects_streak" value="1" style="width:auto;" />
          <span>🛡️ No-Chore / Day Off Pass (protects daily streak &amp; Monthly Co-Op Goals on chosen date)</span>
        </label>
      </div>
      <div style="display:flex;justify-content:flex-end;gap:8px;">
        <button type="button" class="btn" onclick="closeModal()">Cancel</button>
        <button type="submit" class="btn btn-primary">Create Reward</button>
      </div>
    </form>
  `);
}

async function submitNewShopReward(e) {
  e.preventDefault();
  const fd = new FormData(e.target);
  try {
    await api('/api/admin/rewards/shop', {
      method: 'POST',
      body: JSON.stringify({
        title: fd.get('title'),
        icon: fd.get('icon'),
        description: fd.get('description'),
        cost_pence: Math.round(Number(fd.get('cost_gbp')) * 100),
        protects_streak: fd.get('protects_streak') === '1',
      }),
    });
    closeModal();
    toast('Reward added to shop!');
    await refreshAll(true);
  } catch (err) {
    toast(err.message, 'error');
  }
}

function openEditShopRewardModal(id) {
  const rw = (state.data.shop_rewards || []).find(x => x.id === id);
  if (!rw) return;
  openModal(`
    <h2 style="font-family:'Space Grotesk',sans-serif;margin-bottom:14px;">✏️ Edit Reward</h2>
    <form onsubmit="submitEditShopReward(event, ${rw.id})">
      <div class="form-row">
        <div class="form-group">
          <label>Title</label>
          <input name="title" value="${esc(rw.title)}" required />
        </div>
        <div class="form-group">
          <label>Emoji Icon</label>
          ${renderEmojiPickerField('icon', rw.icon, 'rewards')}
        </div>
      </div>
      <div class="form-group">
        <label>Description</label>
        <input name="description" value="${esc(rw.description || '')}" />
      </div>
      <div class="form-row">
        <div class="form-group">
          <label>Cost (£ GBP)</label>
          <input name="cost_gbp" type="number" step="0.01" min="0.01" value="${(rw.cost_pence / 100).toFixed(2)}" required />
        </div>
        <div class="form-group">
          <label>Active in Shop</label>
          <select name="is_active">
            <option value="1" ${rw.is_active ? 'selected' : ''}>Visible</option>
            <option value="0" ${!rw.is_active ? 'selected' : ''}>Hidden</option>
          </select>
        </div>
      </div>
      <div class="form-group">
        <label style="display:flex;align-items:center;gap:8px;cursor:pointer;color:var(--text);">
          <input type="checkbox" name="protects_streak" value="1" ${rw.protects_streak ? 'checked' : ''} style="width:auto;" />
          <span>🛡️ No-Chore / Day Off Pass (protects daily streak &amp; Monthly Co-Op Goals on chosen date)</span>
        </label>
      </div>
      <div style="display:flex;justify-content:space-between;align-items:center;margin-top:14px;">
        <button type="button" class="btn btn-danger btn-sm" onclick="deleteShopReward(${rw.id})">Delete</button>
        <div style="display:flex;gap:8px;">
          <button type="button" class="btn" onclick="closeModal()">Cancel</button>
          <button type="submit" class="btn btn-primary">Save</button>
        </div>
      </div>
    </form>
  `);
}

async function submitEditShopReward(e, id) {
  e.preventDefault();
  const fd = new FormData(e.target);
  try {
    await api(`/api/admin/rewards/shop/${id}`, {
      method: 'PATCH',
      body: JSON.stringify({
        title: fd.get('title'),
        icon: fd.get('icon'),
        description: fd.get('description'),
        cost_pence: Math.round(Number(fd.get('cost_gbp')) * 100),
        is_active: fd.get('is_active') === '1',
        protects_streak: fd.get('protects_streak') === '1',
      }),
    });
    closeModal();
    toast('Reward updated!');
    await refreshAll(true);
  } catch (err) {
    toast(err.message, 'error');
  }
}

async function deleteShopReward(id) {
  if (!confirm('Delete this reward?')) return;
  try {
    await api(`/api/admin/rewards/shop/${id}`, { method: 'DELETE' });
    closeModal();
    toast('Reward deleted');
    await refreshAll(true);
  } catch (err) {
    toast(err.message, 'error');
  }
}

// === ADMIN PACK & CUSTOM PULL EDITOR ===
function buildPoolFilterOptions(currentVal) {
  const series = state.data.series_list || [];
  const sets = (state.data.synced_sets || []).slice(0, 140);

  return `
    <optgroup label="Value-Capped Custom Pools (Recommended)">
      <option value="tier:basic" ${currentVal === 'tier:basic' ? 'selected' : ''}>Basic Pool (Commons / Uncommons / Entry Holos ≤ £3.50)</option>
      <option value="tier:standard" ${currentVal === 'tier:standard' ? 'selected' : ''}>Standard Pool (Up to EX / Full Arts ≤ £18)</option>
      <option value="tier:mid" ${currentVal === 'tier:mid' ? 'selected' : ''}>Mid Pool (Adds IRs, SIRs &amp; Vintage Holos ≤ £85)</option>
      <option value="tier:premium" ${currentVal === 'tier:premium' ? 'selected' : ''}>Premium Pool (Holos, Alt Arts &amp; Chases £0.80–£450)</option>
      <option value="tier:grail" ${currentVal === 'tier:grail' ? 'selected' : ''}>Grail Vault Pool (High-End Chases, Gold Stars &amp; 1st Ed)</option>
    </optgroup>
    <optgroup label="General / Era Pools">
      <option value="ALL" ${currentVal === 'ALL' ? 'selected' : ''}>All Pokémon Cards (${state.data.catalog_count.toLocaleString()})</option>
      <option value="modern" ${currentVal === 'modern' ? 'selected' : ''}>Modern Eras Only (SWSH / SV / Mega)</option>
      <option value="vintage" ${currentVal === 'vintage' ? 'selected' : ''}>Vintage Eras Only (Base / Gym / Neo / EX)</option>
      <option value="CUSTOM_ONLY" ${currentVal === 'CUSTOM_ONLY' ? 'selected' : ''}>Pinned Custom Cards ONLY</option>
    </optgroup>
    <optgroup label="By Series / Era">
      ${series.map(s => `<option value="series:${esc(s.series_id)}" ${currentVal === `series:${s.series_id}` ? 'selected' : ''}>Era: ${esc(s.series_name)} (${s.card_count} cards)</option>`).join('')}
    </optgroup>
    <optgroup label="By Specific Set">
      ${sets.map(s => `<option value="set:${esc(s.set_id)}" ${currentVal === `set:${s.set_id}` ? 'selected' : ''}>Set: ${esc(s.set_name)} [${esc(s.set_id)}] (${s.card_count})</option>`).join('')}
    </optgroup>
  `;
}

function buildPullTierOptions(currentVal) {
  const tiers = state.data.pull_tier_profiles || [
    { id: 'basic', label: 'Basic Grind (Low Tier)' },
    { id: 'mid', label: 'Mid-Tier Chases' },
    { id: 'high', label: 'High-Roller Vault' },
    { id: 'sovereign', label: 'Sovereign Museum Grail' },
  ];
  return tiers
    .map(t => `<option value="${esc(t.id)}" ${currentVal === t.id ? 'selected' : ''}>${esc(t.label)}</option>`)
    .join('');
}

function openEditPackModal(packId) {
  const p = state.adminPacks.find(x => x.id === packId);
  if (!p) return;
  state.editingPackCustomCards = [...(p.custom_cards || [])];

  openModal(`
    <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:12px;">
      <h2 style="font-family:'Space Grotesk',sans-serif;">✏️ Edit Pack: ${esc(p.name)}</h2>
      <button class="btn btn-xs" onclick="closeModal()">✕</button>
    </div>
    <form onsubmit="submitEditPack(event, '${esc(p.id)}')">
      <div class="form-row">
        <div class="form-group">
          <label>Pack Name</label>
          <input name="name" value="${esc(p.name)}" required />
        </div>
        <div class="form-group">
          <label>Price (£ GBP)</label>
          <input name="price_gbp" type="number" step="0.01" min="0.01" value="${(p.price_pence / 100).toFixed(2)}" required />
        </div>
      </div>
      <div class="form-group">
        <label>Subtitle</label>
        <input name="subtitle" value="${esc(p.subtitle || '')}" />
      </div>
      <div class="form-row">
        <div class="form-group">
          <label>Emoji Icon</label>
          ${renderEmojiPickerField('icon', p.icon, 'badges')}
        </div>
        <div class="form-group">
          <label>Featured Tagline</label>
          <input name="featured_card" value="${esc(p.featured_card || '')}" />
        </div>
      </div>
      <div class="form-row">
        <div class="form-group">
          <label>Graded Slab Boost (0% – 100%)</label>
          <input name="slab_pct" type="number" min="0" max="100" value="${Math.round((p.slab_chance_boost || 0) * 100)}" />
        </div>
        <div class="form-group">
          <label>Status</label>
          <select name="is_active">
            <option value="1" ${p.is_active ? 'selected' : ''}>Active in Arena</option>
            <option value="0" ${!p.is_active ? 'selected' : ''}>Disabled</option>
          </select>
        </div>
      </div>
      <div class="form-row">
        <div class="form-group">
          <label>Pull Tier Curve (Hit Rarity &amp; Ceiling)</label>
          <select name="pull_tier">${buildPullTierOptions(p.pull_tier || 'basic')}</select>
        </div>
        <div class="form-group">
          <label>Card Pull Pool Filter</label>
          <select name="pool_filter">${buildPoolFilterOptions(p.pool_filter || 'tier:basic')}</select>
        </div>
      </div>

      <div class="form-group" style="padding:12px;border-radius:12px;background:rgba(8,12,20,0.55);border:1px solid var(--border);">
        <label>Pinned Custom Pull / Chase Cards (optional)</label>
        <div class="muted-xs" style="margin-bottom:8px;">Search across all ${state.data.catalog_count.toLocaleString()} Pokémon cards to pin specific chase pulls into this pack!</div>
        <div style="display:flex;gap:6px;">
          <input id="pack-card-search-input" type="text" placeholder="Search e.g. Charizard, Moonbreon, Pikachu, sv03.5..." onkeydown="if(event.key==='Enter'){event.preventDefault();searchCardsForPack();}" />
          <button type="button" class="btn btn-sm" onclick="searchCardsForPack()">Search</button>
        </div>
        <div id="pinned-cards-chips" class="pinned-chips">${renderPinnedCardsChips()}</div>
        <div id="pack-card-search-results" class="search-results-list"></div>
      </div>

      <div style="display:flex;justify-content:flex-end;gap:8px;margin-top:14px;">
        <button type="button" class="btn" onclick="closeModal()">Cancel</button>
        <button type="submit" class="btn btn-gold">💾 Save Pack</button>
      </div>
    </form>
  `, true);
}

function renderPinnedCardsChips() {
  if (!state.editingPackCustomCards.length) {
    return `<span class="muted-xs">No pinned cards yet (uses pool filter automatically).</span>`;
  }
  return state.editingPackCustomCards
    .map(
      c => `
      <span class="pinned-chip">
        ${esc(c.name)} (${esc(c.set_name)})
        <button type="button" style="background:none;border:none;color:var(--text-purple);cursor:pointer;font-weight:800;" onclick="removePinnedCard(${c.id})">✕</button>
      </span>`
    )
    .join('');
}

async function searchCardsForPack() {
  const q = document.getElementById('pack-card-search-input')?.value?.trim() || '';
  const resultsEl = document.getElementById('pack-card-search-results');
  if (!resultsEl) return;
  resultsEl.innerHTML = `<div class="muted-xs">Searching ${state.data.catalog_count.toLocaleString()} cards...</div>`;
  try {
    const res = await api(`/api/admin/cards/search?q=${encodeURIComponent(q)}`);
    const cards = res.cards || [];
    if (!cards.length) {
      resultsEl.innerHTML = `<div class="muted-xs">No matching cards found.</div>`;
      return;
    }
    resultsEl.innerHTML = cards
      .map(
        c => `
        <div class="search-card-row">
          <img src="${esc(c.image_url)}" alt="${esc(c.name)}" loading="lazy" />
          <div style="flex:1;min-width:0;">
            <div style="font-weight:700;font-size:0.84rem;">${esc(c.name)}</div>
            <div class="muted-xs">${esc(c.set_name)} • ${esc(c.rarity)} • Est ${gbp(c.base_value_pence)}</div>
          </div>
          <button type="button" class="btn btn-xs btn-primary" onclick='addPinnedCard(${JSON.stringify({
            id: c.id,
            name: c.name,
            set_name: c.set_name,
            image_url: c.image_url,
            base_value_pence: c.base_value_pence,
          })})'>+ Pin</button>
        </div>`
      )
      .join('');
  } catch (err) {
    resultsEl.innerHTML = `<div class="muted-xs">${esc(err.message)}</div>`;
  }
}

function addPinnedCard(card) {
  if (!state.editingPackCustomCards.some(x => x.id === card.id)) {
    state.editingPackCustomCards.push(card);
    const el = document.getElementById('pinned-cards-chips');
    if (el) el.innerHTML = renderPinnedCardsChips();
  }
}

function removePinnedCard(id) {
  state.editingPackCustomCards = state.editingPackCustomCards.filter(x => x.id !== id);
  const el = document.getElementById('pinned-cards-chips');
  if (el) el.innerHTML = renderPinnedCardsChips();
}

async function submitEditPack(e, packId) {
  e.preventDefault();
  const fd = new FormData(e.target);
  try {
    await api(`/api/admin/packs/${packId}`, {
      method: 'PATCH',
      body: JSON.stringify({
        name: fd.get('name'),
        subtitle: fd.get('subtitle'),
        price_pence: Math.round(Number(fd.get('price_gbp')) * 100),
        icon: fd.get('icon'),
        featured_card: fd.get('featured_card'),
        slab_chance_boost: Math.max(0, Math.min(1, Number(fd.get('slab_pct')) / 100)),
        pull_tier: fd.get('pull_tier'),
        pool_filter: fd.get('pool_filter'),
        custom_card_ids: state.editingPackCustomCards.map(c => c.id),
        is_active: fd.get('is_active') === '1',
      }),
    });
    closeModal();
    toast('Pack updated!', 'gold');
    await refreshAll(true);
  } catch (err) {
    toast(err.message, 'error');
  }
}

function openCreatePackModal() {
  openModal(`
    <h2 style="font-family:'Space Grotesk',sans-serif;margin-bottom:14px;">🎴 Create Custom Pack</h2>
    <form onsubmit="submitCreatePack(event)">
      <div class="form-row">
        <div class="form-group">
          <label>Pack Name</label>
          <input name="name" placeholder="e.g. 151 God Pack" required />
        </div>
        <div class="form-group">
          <label>Price (£ GBP)</label>
          <input name="price_gbp" type="number" step="0.01" min="0.01" value="15.00" required />
        </div>
      </div>
      <div class="form-group">
        <label>Subtitle</label>
        <input name="subtitle" placeholder="Short description of this pack" />
      </div>
      <div class="form-row">
        <div class="form-group">
          <label>Emoji Icon</label>
          ${renderEmojiPickerField('icon', '🌟', 'badges')}
        </div>
        <div class="form-group">
          <label>Accent Color</label>
          <input name="accent" type="color" value="#a855f7" style="height:42px;padding:4px;" />
        </div>
      </div>
      <div class="form-row">
        <div class="form-group">
          <label>Pull Tier Curve</label>
          <select name="pull_tier">${buildPullTierOptions('basic')}</select>
        </div>
        <div class="form-group">
          <label>Card Pull Pool</label>
          <select name="pool_filter">${buildPoolFilterOptions('tier:basic')}</select>
        </div>
      </div>
      <div style="display:flex;justify-content:flex-end;gap:8px;">
        <button type="button" class="btn" onclick="closeModal()">Cancel</button>
        <button type="submit" class="btn btn-gold">Create Pack</button>
      </div>
    </form>
  `);
}

async function submitCreatePack(e) {
  e.preventDefault();
  const fd = new FormData(e.target);
  try {
    await api('/api/admin/packs', {
      method: 'POST',
      body: JSON.stringify({
        name: fd.get('name'),
        subtitle: fd.get('subtitle'),
        price_pence: Math.round(Number(fd.get('price_gbp')) * 100),
        icon: fd.get('icon'),
        accent: fd.get('accent'),
        pull_tier: fd.get('pull_tier'),
        pool_filter: fd.get('pool_filter'),
      }),
    });
    closeModal();
    toast('Custom pack created!', 'gold');
    await refreshAll(true);
  } catch (err) {
    toast(err.message, 'error');
  }
}

async function deletePack(packId) {
  if (!confirm('Delete this pack?')) return;
  try {
    await api(`/api/admin/packs/${packId}`, { method: 'DELETE' });
    toast('Pack deleted');
    await refreshAll(true);
  } catch (err) {
    toast(err.message, 'error');
  }
}

async function resetPackDefaults() {
  if (!confirm('Reset all packs and pull rates back to HouseQuest defaults?')) return;
  try {
    await api('/api/admin/packs/reset-defaults', { method: 'POST', body: '{}' });
    toast('Packs and pull rates reset to defaults!', 'gold');
    await refreshAll(true);
  } catch (err) {
    toast(err.message, 'error');
  }
}

// === TIDYQUEST IMPORTER ===
async function submitTidyQuestImport(e) {
  e.preventDefault();
  const fileInput = document.getElementById('tq-file-input');
  const file = fileInput?.files?.[0];
  if (!file) return toast('Please choose a TidyQuest .json or .db file', 'error');

  const btn = document.getElementById('tq-import-btn');
  const origText = btn.textContent;
  btn.disabled = true;
  btn.textContent = 'Importing TidyQuest setup...';

  const fd = new FormData(e.target);
  const pencePerCoin = Number(fd.get('pence_per_tq_coin')) || 10;
  const defaultPassword = String(fd.get('default_member_password') || 'housequest');
  const replaceExisting = document.getElementById('tq-replace')?.checked !== false;

  try {
    let res;
    if (file.name.toLowerCase().endsWith('.json')) {
      const text = await file.text();
      const parsed = JSON.parse(text);
      res = await api('/api/admin/import/tidyquest-json', {
        method: 'POST',
        body: JSON.stringify({
          backup: parsed,
          pence_per_tq_coin: pencePerCoin,
          default_member_password: defaultPassword,
          replace_existing: replaceExisting,
        }),
      });
    } else {
      const buf = await file.arrayBuffer();
      const bytes = new Uint8Array(buf);
      let binary = '';
      const chunk = 0x8000;
      for (let i = 0; i < bytes.length; i += chunk) {
        binary += String.fromCharCode(...bytes.subarray(i, i + chunk));
      }
      const b64 = btoa(binary);
      res = await api('/api/admin/import/tidyquest-db', {
        method: 'POST',
        body: JSON.stringify({
          db_base64: b64,
          pence_per_tq_coin: pencePerCoin,
          default_member_password: defaultPassword,
          replace_existing: replaceExisting,
        }),
      });
    }

    toast(
      `Imported TidyQuest! ${res.imported_rooms} rooms, ${res.imported_chores} chores, ${res.imported_todos} to-dos, ${res.imported_rewards} rewards, ${res.imported_users} new accounts!`,
      'gold'
    );
    await refreshAll(false);
    switchTab('quests');
  } catch (err) {
    toast(`Import failed: ${err.message}`, 'error');
    btn.disabled = false;
    btn.textContent = origText;
  }
}

// === FULL CARD CATALOG SYNC ===
async function syncAllPokemonCatalog(btnEl) {
  const orig = btnEl.textContent;
  btnEl.disabled = true;
  btnEl.textContent = 'Syncing 22,000+ cards from TCGdex API...';
  try {
    const res = await api('/api/admin/cards/sync-all', { method: 'POST', body: '{}' });
    toast(`Catalog synced! ${res.total_cards.toLocaleString()} cards across ${res.total_sets} sets (+${res.newly_added} new)!`, 'gold');
    await refreshAll(true);
  } catch (err) {
    toast(`Sync failed: ${err.message}`, 'error');
    btnEl.disabled = false;
    btnEl.textContent = orig;
  }
}

async function toggleRegistration(enable) {
  try {
    await api('/api/settings', {
      method: 'PATCH',
      body: JSON.stringify({ registration_enabled: enable }),
    });
    toast(enable ? 'Self-registration enabled' : 'Self-registration disabled');
    await refreshAll(true);
  } catch (err) {
    toast(err.message, 'error');
  }
}

// ============================================================================
// MODALS (ACCOUNT, ODDS, CARD INSPECTOR, CHORES, TODOS, ROOMS, USERS)
// ============================================================================
function openModal(html, wide = false, arenaWide = false) {
  const root = document.getElementById('modal-root');
  const cls = arenaWide ? 'arena-wide' : wide ? 'wide' : '';
  root.innerHTML = `<div class="modal-box ${cls}">${html}</div>`;
  root.classList.remove('hidden');
}

function onModalBackdropClick(event) {
  if (event.target !== event.currentTarget) return;
  if (state.modalLocked) return;
  closeModal();
}

function closeModal() {
  if (state.modalLocked) return;
  stopCarouselAnimations();
  const root = document.getElementById('modal-root');
  root.classList.add('hidden');
  root.innerHTML = '';
}

function openAccountModal() {
  const u = activeUser();
  if (!u) return;
  const curTheme = getCurrentThemeId();
  const curPackStyle = getCurrentPackStyleId();
  const generalThemes = THEMES.filter(t => t.group === 'general');
  const pkmThemes = THEMES.filter(t => t.group === 'pokemon');

  openModal(`
    <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:12px;">
      <h2 style="font-family:'Space Grotesk',sans-serif;">${esc(u.avatar)} ${esc(u.name)} <span class="muted-xs" style="font-weight:600;">(@${esc(u.username)})</span></h2>
      <button class="btn btn-xs" onclick="closeModal()">✕</button>
    </div>

    <form onsubmit="submitMyProfile(event)" style="margin-bottom:16px;">
      <h3 style="font-size:0.95rem;margin-bottom:10px;">👤 Profile &amp; Defaults</h3>
      <div class="form-row">
        <div class="form-group">
          <label>Display Name</label>
          <input name="name" value="${esc(u.name)}" maxlength="32" required />
        </div>
        <div class="form-group">
          <label>Account Emoji</label>
          ${renderEmojiPickerField('avatar', u.avatar || '⚡', 'avatars')}
        </div>
      </div>

      <div class="form-row">
        <div class="form-group">
          <label style="display:flex;justify-content:space-between;align-items:center;">
            <span>Default App Theme</span>
            <button type="button" class="btn btn-xs" style="padding:2px 6px;font-size:0.68rem;" onclick="openThemeModal()">Swatches</button>
          </label>
          <select name="theme" onchange="applyTheme(this.value)">
            <optgroup label="General Themes">
              ${generalThemes.map(t => `<option value="${t.id}" ${curTheme === t.id ? 'selected' : ''}>${t.icon} ${esc(t.name)} (${t.mode})</option>`).join('')}
            </optgroup>
            <optgroup label="Pokémon Themes">
              ${pkmThemes.map(t => `<option value="${t.id}" ${curTheme === t.id ? 'selected' : ''}>${t.icon} ${esc(t.name)} (${t.mode})</option>`).join('')}
            </optgroup>
          </select>
        </div>

        ${isPackArenaEnabled() ? `
        <div class="form-group">
          <label style="display:flex;justify-content:space-between;align-items:center;">
            <span>Default Pack Theme</span>
            <button type="button" class="btn btn-xs" style="padding:2px 6px;font-size:0.68rem;" onclick="openPackStyleModal()">Preview</button>
          </label>
          <select name="pack_style">
            ${PACK_STYLES.map(st => `<option value="${st.id}" ${curPackStyle === st.id ? 'selected' : ''}>${st.icon} ${esc(st.name)}${st.id === 'classic' ? ' (Default)' : ''}</option>`).join('')}
          </select>
        </div>
        ` : ''}
      </div>

      ${typeof renderProfileSeasonalSelectHtml === 'function' ? renderProfileSeasonalSelectHtml(u) : ''}

      <label style="display:flex;align-items:center;gap:8px;font-size:0.86rem;font-weight:700;margin-bottom:12px;cursor:pointer;">
        <input type="checkbox" name="kid_mode" value="1" ${u.kid_mode ? 'checked' : ''} style="width:auto;" />
        👶 Simplified Kid Mode (larger buttons &amp; bigger text)
      </label>

      <button type="submit" class="btn btn-primary btn-sm">💾 Save Profile &amp; Preferences</button>
    </form>

    <div style="border-top:1px solid var(--border);padding:12px 0;margin-bottom:12px;display:flex;justify-content:space-between;align-items:center;gap:8px;flex-wrap:wrap;">
      <div>
        <div style="font-weight:800;font-size:0.88rem;">📱 Phone / Browser Push Alerts (No App Needed)</div>
        <div class="muted-xs">Active devices on your account: <strong>${Number(state.data?.push_devices_count || 0)}</strong></div>
      </div>
      <div style="display:flex;gap:6px;flex-wrap:wrap;">
        <button type="button" class="btn btn-primary btn-xs" onclick="openNotificationsModal()">🔔 Manage Alerts</button>
      </div>
    </div>

    <details style="border-top:1px solid var(--border);padding-top:12px;margin-bottom:14px;" ${u.must_change_password ? 'open' : ''}>
      <summary style="cursor:pointer;font-weight:800;font-size:0.92rem;list-style:none;display:flex;align-items:center;justify-content:space-between;">
        <span>🔐 Change Password</span>
        <span class="muted-xs">Click to expand</span>
      </summary>
      <form onsubmit="submitChangePassword(event)" style="margin-top:12px;">
        <div class="form-row">
          <div class="form-group">
            <label>Current Password</label>
            <input name="current_password" type="password" required />
          </div>
          <div class="form-group">
            <label>New Password (min 4 chars)</label>
            <input name="new_password" type="password" minlength="4" required />
          </div>
        </div>
        <button type="submit" class="btn btn-gold btn-sm">Update Password</button>
      </form>
    </details>

    <div style="border-top:1px solid var(--border);padding-top:14px;display:flex;justify-content:space-between;gap:8px;flex-wrap:wrap;">
      <button class="btn btn-sm" onclick="logoutOtherDevices()">Sign Out Other Devices</button>
      <button class="btn btn-danger btn-sm" onclick="logout()">Sign Out Here</button>
    </div>
  `);
}

async function submitMyProfile(e) {
  e.preventDefault();
  const u = activeUser();
  if (!u) return;
  const fd = new FormData(e.target);
  const name = String(fd.get('name') || '').trim();
  const avatar = String(fd.get('avatar') || u.avatar || '⚡').trim();
  const theme = String(fd.get('theme') || getCurrentThemeId());
  const packStyle = String(fd.get('pack_style') || getCurrentPackStyleId());
  if (!name) return toast('Display name is required', 'error');

  try {
    await api(`/api/users/${u.id}`, {
      method: 'PATCH',
      body: JSON.stringify({
        name,
        avatar,
        theme,
        pack_style: packStyle,
        seasonal_effect: fd.get('seasonal_effect') || undefined,
        kid_mode: fd.get('kid_mode') === '1',
      }),
    });
    applyTheme(theme);
    applyPackStyle(packStyle);
    closeModal();
    toast(`Profile updated! ${avatar} ${name}`, 'gold');
    await refreshAll();
  } catch (err) {
    toast(err.message, 'error');
  }
}

async function submitChangePassword(e) {
  e.preventDefault();
  const fd = new FormData(e.target);
  try {
    await api('/api/auth/change-password', {
      method: 'POST',
      body: JSON.stringify({
        current_password: fd.get('current_password'),
        new_password: fd.get('new_password'),
      }),
    });
    closeModal();
    toast('Password updated!', 'gold');
    await refreshAll(true);
  } catch (err) {
    toast(err.message, 'error');
  }
}

async function logoutOtherDevices() {
  try {
    await api('/api/auth/logout-others', { method: 'POST', body: '{}' });
    toast('Signed out all other devices!');
  } catch (err) {
    toast(err.message, 'error');
  }
}

async function openOddsModal(packId) {
  const u = activeUser();
  const pack = state.data.packs.find(p => p.id === packId);
  if (!pack) return;
  try {
    const odds = await api(`/api/packs/odds?packId=${packId}&volatility=${state.volatility}&level=${u.level}`);
    const rows = odds.bands
      .map(
        b => `
        <tr>
          <td><span class="band-pill band-bg-${b.id}">${esc(b.label)}</span></td>
          <td class="mono">${gbp(b.min_pence)} – ${gbp(b.max_pence)}</td>
          <td class="mono" style="font-weight:800;color:${b.color};">${b.probability.toFixed(2)}%</td>
        </tr>`
      )
      .join('');

    openModal(`
      <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:8px;">
        <h2 style="font-family:'Space Grotesk',sans-serif;">${pack.icon} ${esc(pack.name)} Odds</h2>
        <button class="btn btn-xs" onclick="closeModal()">✕</button>
      </div>
      <div class="muted-xs" style="margin-bottom:12px;line-height:1.5;">
        Pack Cost: <strong class="mono">${gbp(pack.price_pence)}</strong> •
        Tier: <strong>${esc(odds.pull_tier_label || odds.pull_tier)}</strong> •
        Mode: <strong>${esc(state.volatility.toUpperCase())}</strong>
      </div>
      <table class="odds-table">
        <thead>
          <tr><th>Value Band</th><th>Card Value Range</th><th>Pull Chance</th></tr>
        </thead>
        <tbody>${rows}</tbody>
      </table>
      <div style="margin-top:16px;display:flex;justify-content:flex-end;gap:8px;">
        <button class="btn" onclick="closeModal()">Close</button>
        <button class="btn btn-gold" ${u.coins_pence >= pack.price_pence ? '' : 'disabled'} onclick="openPackCarousel('${pack.id}', 1)">
          Choose Pack (${gbp(pack.price_pence)})
        </button>
      </div>
    `);
  } catch (err) {
    toast(err.message, 'error');
  }
}

function openCardInspector(vaultId) {
  const card =
    state.vaultCards.find(c => c.id === vaultId) ||
    state.householdVaultCards.find(c => c.id === vaultId);
  if (!card) return;
  const u = activeUser();
  const isOwner = card.user_id === u.id;

  openModal(`
    <div class="inspector-grid">
      <div>${renderCardVisual(card)}</div>
      <div>
        <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:8px;">
          <span class="band-pill band-bg-${card.band}">${esc(card.band)}</span>
          <button class="btn btn-xs" onclick="closeModal()">✕</button>
        </div>
        <h2 style="font-family:'Space Grotesk',sans-serif;font-size:1.3rem;">${esc(card.card_name)}</h2>
        <div class="muted-xs" style="margin-top:2px;">${esc(card.set_name)} • ${esc(card.rarity)}</div>

        <div class="stats-row" style="grid-template-columns:1fr 1fr;margin:16px 0;">
          <div class="stat-tile">
            <div class="stat-tile-label">Market Value</div>
            <div class="stat-tile-val mono" style="font-size:1.2rem;color:var(--text-gold);">${gbp(card.market_value_pence)}</div>
          </div>
          <div class="stat-tile">
            <div class="stat-tile-label">Grade</div>
            <div class="stat-tile-val mono" style="font-size:1.2rem;">${esc(card.grade)}</div>
          </div>
        </div>

        <div class="muted-xs" style="margin-bottom:16px;">
          Owner: ${esc(card.owner_avatar)} <strong>${esc(card.owner_name)}</strong><br/>
          Pulled from pack: <code>${esc(card.pack_id)}</code> (Cost ${gbp(card.pack_cost_pence)})
        </div>

        ${
          isOwner
            ? `<div style="display:flex;gap:8px;flex-wrap:wrap;">
                 <button class="btn" onclick="lockCard(${card.id})">${card.is_locked ? '🔓 Unlock' : '🔒 Lock Card'}</button>
                 <button class="btn btn-gold" ${card.is_locked ? 'disabled' : ''} onclick="sellVaultCard(${card.id})">
                   💰 Instant Sell (${gbp(card.sell_value_pence)})
                 </button>
               </div>`
            : ''
        }
      </div>
    </div>
  `, true);
}

function renderChoreScheduleEditorHtml(prefix, chore = null) {
  const sType = chore?.schedule_type || 'interval';
  const sDays = String(chore?.schedule_days || '');
  const selectedWeekdays = sType === 'weekdays'
    ? sDays.split(',').map(s => Number(s.trim())).filter(n => !Number.isNaN(n))
    : [1, 4];
  const mParts = sType === 'monthly_nth' ? sDays.split(':') : ['1', '6'];
  const mNth = mParts[0] || '1';
  const mDay = mParts[1] ?? '6';
  const dayNames = [
    { d: 1, lbl: 'Mon' }, { d: 2, lbl: 'Tue' }, { d: 3, lbl: 'Wed' },
    { d: 4, lbl: 'Thu' }, { d: 5, lbl: 'Fri' }, { d: 6, lbl: 'Sat' }, { d: 0, lbl: 'Sun' },
  ];

  return `
    <div class="form-group">
      <label>Schedule Type</label>
      <select name="schedule_type" id="${prefix}-sched-type" onchange="toggleChoreScheduleFields('${prefix}')">
        <option value="interval" ${sType === 'interval' ? 'selected' : ''}>⏱️ Rolling Interval (Hours / Days)</option>
        <option value="weekdays" ${sType === 'weekdays' ? 'selected' : ''}>📅 Specific Weekdays (e.g. Mon &amp; Thu)</option>
        <option value="monthly_nth" ${sType === 'monthly_nth' ? 'selected' : ''}>🗓️ Monthly Pattern (e.g. 1st Saturday)</option>
      </select>
    </div>

    <div id="${prefix}-sched-interval" style="${sType === 'interval' ? '' : 'display:none;'}">
      <div class="form-group">
        <label>Decay Interval (Hours until 0% HP)</label>
        <input id="${prefix}-chore-interval" name="interval_hours" type="number" min="1" max="8760" value="${chore ? chore.interval_hours : 72}" required />
        <div class="interval-presets">
          <button type="button" class="btn btn-xs" onclick="document.getElementById('${prefix}-chore-interval').value='24'">Daily (24h)</button>
          <button type="button" class="btn btn-xs" onclick="document.getElementById('${prefix}-chore-interval').value='48'">2 Days</button>
          <button type="button" class="btn btn-xs" onclick="document.getElementById('${prefix}-chore-interval').value='72'">3 Days</button>
          <button type="button" class="btn btn-xs" onclick="document.getElementById('${prefix}-chore-interval').value='168'">Weekly</button>
          <button type="button" class="btn btn-xs" onclick="document.getElementById('${prefix}-chore-interval').value='336'">2 Weeks</button>
          <button type="button" class="btn btn-xs" onclick="document.getElementById('${prefix}-chore-interval').value='720'">Monthly</button>
          <button type="button" class="btn btn-xs" onclick="document.getElementById('${prefix}-chore-interval').value='2160'">3 Months</button>
          <button type="button" class="btn btn-xs" onclick="document.getElementById('${prefix}-chore-interval').value='4320'">6 Months</button>
        </div>
      </div>
    </div>

    <div id="${prefix}-sched-weekdays" class="form-group" style="${sType === 'weekdays' ? '' : 'display:none;'}">
      <label>Pick Weekdays This Chore Is Due</label>
      <div class="weekday-chip-row">
        ${dayNames.map(x => `
          <label class="weekday-chip ${selectedWeekdays.includes(x.d) ? 'active' : ''}" onclick="this.classList.toggle('active', this.querySelector('input').checked)">
            <input type="checkbox" name="sched_weekday" value="${x.d}" ${selectedWeekdays.includes(x.d) ? 'checked' : ''} style="display:none;" />
            ${x.lbl}
          </label>
        `).join('')}
      </div>
    </div>

    <div id="${prefix}-sched-monthly" class="form-row" style="${sType === 'monthly_nth' ? '' : 'display:none;'}">
      <div class="form-group">
        <label>Which Week of the Month</label>
        <select name="sched_monthly_nth">
          <option value="1" ${mNth === '1' ? 'selected' : ''}>1st</option>
          <option value="2" ${mNth === '2' ? 'selected' : ''}>2nd</option>
          <option value="3" ${mNth === '3' ? 'selected' : ''}>3rd</option>
          <option value="4" ${mNth === '4' ? 'selected' : ''}>4th</option>
          <option value="last" ${mNth === 'last' ? 'selected' : ''}>Last</option>
        </select>
      </div>
      <div class="form-group">
        <label>Day of Week</label>
        <select name="sched_monthly_day">
          ${dayNames.map(x => `<option value="${x.d}" ${String(mDay) === String(x.d) ? 'selected' : ''}>${x.lbl}</option>`).join('')}
        </select>
      </div>
    </div>

    <label style="display:flex;align-items:center;gap:8px;font-size:0.84rem;font-weight:700;margin:6px 0 10px;cursor:pointer;">
      <input type="checkbox" name="require_approval" value="1" ${Number(chore?.require_approval) === 1 ? 'checked' : ''} style="width:auto;" />
      🛡️ Require Admin Approval before payout (Strict Mode)
    </label>
  `;
}

function toggleChoreScheduleFields(prefix) {
  const val = document.getElementById(`${prefix}-sched-type`)?.value || 'interval';
  const iEl = document.getElementById(`${prefix}-sched-interval`);
  const wEl = document.getElementById(`${prefix}-sched-weekdays`);
  const mEl = document.getElementById(`${prefix}-sched-monthly`);
  if (iEl) iEl.style.display = val === 'interval' ? '' : 'none';
  if (wEl) wEl.style.display = val === 'weekdays' ? '' : 'none';
  if (mEl) mEl.style.display = val === 'monthly_nth' ? '' : 'none';
}

function extractChoreScheduleFromForm(formEl, fd) {
  const schedule_type = String(fd.get('schedule_type') || 'interval');
  let schedule_days = '';
  if (schedule_type === 'weekdays') {
    const checked = [...formEl.querySelectorAll('input[name="sched_weekday"]:checked')].map(el => el.value);
    schedule_days = checked.length ? checked.join(',') : '1,4';
  } else if (schedule_type === 'monthly_nth') {
    schedule_days = `${fd.get('sched_monthly_nth') || '1'}:${fd.get('sched_monthly_day') ?? '6'}`;
  }
  return {
    schedule_type,
    schedule_days,
    require_approval: fd.get('require_approval') === '1',
  };
}

function openEditChoreModal(choreId) {
  if (!isAdmin()) return;
  const found = findChoreById(choreId);
  if (!found) return;
  const { chore } = found;
  const roomsOpts = (state.data?.rooms || [])
    .map(r => `<option value="${r.id}" ${r.id === chore.room_id ? 'selected' : ''}>${esc(r.icon)} ${esc(r.name)}</option>`)
    .join('');
  const usersOpts = (state.data?.users || [])
    .map(u => `<option value="${u.id}" ${Number(chore.assigned_to) === u.id ? 'selected' : ''}>${esc(u.avatar)} ${esc(u.name)}</option>`)
    .join('');

  openModal(`
    <div style="display:flex;justify-content:space-between;align-items:center;gap:8px;margin-bottom:14px;">
      <h2 style="font-family:'Space Grotesk',sans-serif;margin:0;">✏️ Edit Chore</h2>
      <button type="button" class="btn btn-gold btn-xs" onclick="openChoreQrModal(${chore.id})">🏷️ QR / NFC Sticker</button>
    </div>
    <form onsubmit="submitEditChore(event, ${chore.id})">
      <div class="form-row">
        <div class="form-group">
          <label>Room</label>
          <select name="room_id" required>${roomsOpts}</select>
        </div>
        <div class="form-group">
          <label>Assigned To (optional)</label>
          <select name="assigned_to">
            <option value="">Anyone in Household</option>
            ${usersOpts}
          </select>
        </div>
      </div>
      <div class="form-group">
        <label>Chore Title *</label>
        <input name="title" value="${esc(chore.title)}" required />
      </div>
      <div class="form-group">
        <label>Description</label>
        <input name="description" value="${esc(chore.description || '')}" placeholder="Quick details or checklist" />
      </div>
      <div class="form-row">
        <div class="form-group">
          <label>Reward (£ GBP)</label>
          <input name="reward_gbp" type="number" step="0.01" min="0.01" value="${(chore.reward_pence / 100).toFixed(2)}" required />
        </div>
        <div class="form-group">
          <label>XP Reward</label>
          <input name="xp_reward" type="number" min="5" value="${chore.xp_reward}" required />
        </div>
      </div>
      ${renderChoreScheduleEditorHtml('edit', chore)}
      <div style="display:flex;justify-content:space-between;align-items:center;gap:8px;margin-top:16px;flex-wrap:wrap;">
        <button type="button" class="btn btn-danger btn-sm" onclick="closeModal(); deleteChore(${chore.id})">🗑️ Delete Chore</button>
        <div style="display:flex;gap:8px;">
          <button type="button" class="btn" onclick="closeModal()">Cancel</button>
          <button type="submit" class="btn btn-primary">Save Changes</button>
        </div>
      </div>
    </form>
  `);
}

function formatIntervalLabel(hours) {
  const h = Number(hours) || 24;
  if (h === 24) return 'Daily';
  if (h === 168) return 'Weekly';
  if (h === 336) return 'Every 2 Weeks';
  if (h === 720) return 'Monthly (30d)';
  if (h === 2160) return 'Every 3 Months';
  if (h === 4320) return 'Every 6 Months';
  if (h % 24 === 0) return `Every ${h / 24} Days`;
  return `Every ${h}h`;
}

function setEditChoreInterval(hours) {
  const el = document.getElementById('edit-chore-interval');
  if (el) el.value = String(hours);
}

async function submitEditChore(e, choreId) {
  e.preventDefault();
  const fd = new FormData(e.target);
  const sched = extractChoreScheduleFromForm(e.target, fd);
  try {
    await api(`/api/chores/${choreId}`, {
      method: 'PATCH',
      body: JSON.stringify({
        room_id: Number(fd.get('room_id')),
        assigned_to: fd.get('assigned_to') ? Number(fd.get('assigned_to')) : null,
        title: fd.get('title'),
        description: fd.get('description'),
        reward_pence: Math.round(Number(fd.get('reward_gbp')) * 100),
        xp_reward: Number(fd.get('xp_reward')),
        interval_hours: Number(fd.get('interval_hours') || 24),
        ...sched,
      }),
    });
    closeModal();
    toast('✏️ Chore updated!');
    await refreshAll();
  } catch (err) {
    toast(err.message, 'error');
  }
}

function openAddChoreModal(defaultRoomId = null) {
  if (!isAdmin()) return toast('Admin only', 'error');
  const roomsOpts = state.data.rooms
    .map(r => `<option value="${r.id}" ${r.id === defaultRoomId ? 'selected' : ''}>${esc(r.icon)} ${esc(r.name)}</option>`)
    .join('');

  openModal(`
    <h2 style="font-family:'Space Grotesk',sans-serif;margin-bottom:14px;">🧹 Add Room Chore</h2>
    <form onsubmit="submitNewChore(event)">
      <div class="form-group">
        <label>Room</label>
        <select name="room_id" required>${roomsOpts}</select>
      </div>
      <div class="form-group">
        <label>Chore Title</label>
        <input name="title" placeholder="e.g. Put Bins Out, Mop Kitchen Floor" required />
      </div>
      <div class="form-group">
        <label>Description (optional)</label>
        <input name="description" placeholder="Quick details or checklist" />
      </div>
      <div class="form-row">
        <div class="form-group">
          <label>Reward (£ GBP)</label>
          <input name="reward_gbp" type="number" step="0.01" min="0.01" value="1.20" required />
        </div>
        <div class="form-group">
          <label>XP Reward</label>
          <input name="xp_reward" type="number" min="5" value="45" required />
        </div>
      </div>
      ${renderChoreScheduleEditorHtml('add', null)}
      <div style="display:flex;justify-content:flex-end;gap:8px;margin-top:14px;">
        <button type="button" class="btn" onclick="closeModal()">Cancel</button>
        <button type="submit" class="btn btn-primary">Save Chore</button>
      </div>
    </form>
  `);
}

async function submitNewChore(e) {
  e.preventDefault();
  const fd = new FormData(e.target);
  const sched = extractChoreScheduleFromForm(e.target, fd);
  try {
    await api('/api/chores', {
      method: 'POST',
      body: JSON.stringify({
        room_id: Number(fd.get('room_id')),
        title: fd.get('title'),
        description: fd.get('description'),
        reward_pence: Math.round(Number(fd.get('reward_gbp')) * 100),
        xp_reward: Number(fd.get('xp_reward')),
        interval_hours: Number(fd.get('interval_hours') || 72),
        ...sched,
      }),
    });
    closeModal();
    toast('Chore added!');
    await refreshAll();
  } catch (err) {
    toast(err.message, 'error');
  }
}

function formatQuestCategoryLabel(cat) {
  const labels = {
    one_off: 'One-Off',
    daily: 'Daily',
    weekly: 'Weekly',
    biweekly: '2 Weeks',
    monthly: 'Monthly',
    quarterly: 'Quarterly',
    biannual: '6 Months',
    yearly: 'Yearly',
  };
  return labels[cat] || String(cat || 'One-Off').replace('_', ' ');
}

function openAddTodoModal() {
  if (!isAdmin()) return toast('Admin only', 'error');
  openModal(`
    <h2 style="font-family:'Space Grotesk',sans-serif;margin-bottom:14px;">📋 Add To-Do / Quest</h2>
    <form onsubmit="submitNewTodo(event)">
      <div class="form-group">
        <label>Quest Title</label>
        <input name="title" placeholder="e.g. Organise garage shelf" required />
      </div>
      <div class="form-group">
        <label>Notes (optional)</label>
        <input name="notes" placeholder="Extra details..." />
      </div>
      <div class="form-row">
        <div class="form-group">
          <label>Quest Type</label>
          <select name="category">
            <option value="one_off">One-Off To-Do</option>
            <option value="daily">Daily Quest (resets each day)</option>
            <option value="weekly">Weekly Quest (resets every 7 days)</option>
            <option value="biweekly">2-Week Quest (resets every 14 days)</option>
            <option value="monthly">Monthly Quest (resets every 30 days)</option>
            <option value="quarterly">Quarterly Quest (resets every 3 months)</option>
            <option value="biannual">6-Month Quest (resets every 6 months)</option>
            <option value="yearly">Yearly Quest (resets every 12 months)</option>
          </select>
        </div>
        <div class="form-group">
          <label>Due Date (optional — shows on Calendar)</label>
          ${renderDatePickerField({ name: 'due_date', id: 'todo-due-date-input', value: '', placeholder: 'Optional due date...' })}
        </div>
      </div>
      <div class="form-row">
        <div class="form-group">
          <label>Reward (£ GBP)</label>
          <input name="reward_gbp" type="number" step="0.01" min="0.01" value="1.50" required />
        </div>
        <div class="form-group">
          <label>XP Reward</label>
          <input name="xp_reward" type="number" min="5" value="60" required />
        </div>
      </div>
      <div style="display:flex;justify-content:flex-end;gap:8px;margin-top:14px;">
        <button type="button" class="btn" onclick="closeModal()">Cancel</button>
        <button type="submit" class="btn btn-primary">Add Quest</button>
      </div>
    </form>
  `);
}

async function submitNewTodo(e) {
  e.preventDefault();
  const fd = new FormData(e.target);
  try {
    await api('/api/todos', {
      method: 'POST',
      body: JSON.stringify({
        title: fd.get('title'),
        notes: fd.get('notes'),
        category: fd.get('category'),
        due_date: fd.get('due_date') || null,
        reward_pence: Math.round(Number(fd.get('reward_gbp')) * 100),
        xp_reward: Number(fd.get('xp_reward')),
      }),
    });
    closeModal();
    toast('Quest created!');
    await refreshAll();
  } catch (err) {
    toast(err.message, 'error');
  }
}

function openEditTodoModal(todoId) {
  if (!isAdmin()) return toast('Admin only', 'error');
  const td = (state.data?.todos || []).find(t => Number(t.id) === Number(todoId));
  if (!td) return toast('Quest not found', 'error');

  const userOpts = [
    `<option value="">Anyone</option>`,
    ...(state.data?.users || []).map(u => `<option value="${u.id}" ${Number(td.assigned_to) === Number(u.id) ? 'selected' : ''}>${esc(u.avatar)} ${esc(u.name)}</option>`),
  ].join('');

  openModal(`
    <h2 style="font-family:'Space Grotesk',sans-serif;margin-bottom:14px;">✏️ Edit To-Do / Quest</h2>
    <form onsubmit="submitEditTodo(event, ${td.id})">
      <div class="form-group">
        <label>Quest Title</label>
        <input name="title" value="${esc(td.title)}" maxlength="100" required />
      </div>
      <div class="form-group">
        <label>Notes (optional)</label>
        <input name="notes" value="${esc(td.notes || '')}" maxlength="250" placeholder="Extra details..." />
      </div>
      <div class="form-row">
        <div class="form-group">
          <label>Quest Type</label>
          <select name="category">
            <option value="one_off" ${td.category === 'one_off' ? 'selected' : ''}>One-Off To-Do</option>
            <option value="daily" ${td.category === 'daily' ? 'selected' : ''}>Daily Quest (resets each day)</option>
            <option value="weekly" ${td.category === 'weekly' ? 'selected' : ''}>Weekly Quest (resets every 7 days)</option>
            <option value="biweekly" ${td.category === 'biweekly' ? 'selected' : ''}>2-Week Quest (resets every 14 days)</option>
            <option value="monthly" ${td.category === 'monthly' ? 'selected' : ''}>Monthly Quest (resets every 30 days)</option>
            <option value="quarterly" ${td.category === 'quarterly' ? 'selected' : ''}>Quarterly Quest (resets every 3 months)</option>
            <option value="biannual" ${td.category === 'biannual' ? 'selected' : ''}>6-Month Quest (resets every 6 months)</option>
            <option value="yearly" ${td.category === 'yearly' ? 'selected' : ''}>Yearly Quest (resets every 12 months)</option>
          </select>
        </div>
        <div class="form-group">
          <label>Due Date (optional — shows on Calendar)</label>
          ${renderDatePickerField({ name: 'due_date', id: 'edit-todo-due-date-input', value: td.due_date || '', placeholder: 'Optional due date...' })}
        </div>
      </div>
      <div class="form-row">
        <div class="form-group">
          <label>Reward (£ GBP)</label>
          <input name="reward_gbp" type="number" step="0.01" min="0.01" value="${(Number(td.reward_pence || 100) / 100).toFixed(2)}" required />
        </div>
        <div class="form-group">
          <label>XP Reward</label>
          <input name="xp_reward" type="number" min="5" value="${Number(td.xp_reward || 60)}" required />
        </div>
      </div>
      <div class="form-group">
        <label>Assigned Player (optional)</label>
        <select name="assigned_to">${userOpts}</select>
      </div>
      ${
        td.completed_at
          ? `<label style="display:flex;align-items:center;gap:8px;font-size:0.84rem;margin:10px 0;cursor:pointer;">
               <input type="checkbox" name="reset_completion" value="1" style="width:auto;" />
               Reopen this quest (mark as not yet completed)
             </label>`
          : ''
      }
      <div style="display:flex;justify-content:space-between;align-items:center;gap:8px;margin-top:16px;flex-wrap:wrap;">
        <button type="button" class="btn btn-danger btn-sm" onclick="if(confirm('Delete this quest?')){ closeModal(); deleteTodo(${td.id}, true); }">🗑️ Delete</button>
        <div style="display:flex;gap:8px;">
          <button type="button" class="btn" onclick="closeModal()">Cancel</button>
          <button type="submit" class="btn btn-primary">Save Changes</button>
        </div>
      </div>
    </form>
  `);
}

async function submitEditTodo(e, todoId) {
  e.preventDefault();
  const fd = new FormData(e.target);
  try {
    await api(`/api/todos/${todoId}`, {
      method: 'PATCH',
      body: JSON.stringify({
        title: fd.get('title'),
        notes: fd.get('notes'),
        category: fd.get('category'),
        due_date: fd.get('due_date') || null,
        reward_pence: Math.round(Number(fd.get('reward_gbp')) * 100),
        xp_reward: Number(fd.get('xp_reward')),
        assigned_to: fd.get('assigned_to') ? Number(fd.get('assigned_to')) : null,
        reset_completion: fd.get('reset_completion') === '1',
      }),
    });
    closeModal();
    toast('Quest updated!');
    await refreshAll();
  } catch (err) {
    toast(err.message, 'error');
  }
}

function openAddRoomModal() {
  if (!isAdmin()) return toast('Admin only', 'error');
  openModal(`
    <h2 style="font-family:'Space Grotesk',sans-serif;margin-bottom:14px;">🏠 Add Room</h2>
    <form onsubmit="submitNewRoom(event)">
      <div class="form-row">
        <div class="form-group">
          <label>Room Name</label>
          <input name="name" placeholder="e.g. Office, Garden" required />
        </div>
        <div class="form-group">
          <label>Emoji Icon</label>
          ${renderEmojiPickerField('icon', '🌿', 'rooms')}
        </div>
      </div>
      <div class="form-group">
        <label>Zone / Floor (optional)</label>
        <input name="zone" list="hq-zone-presets" placeholder="e.g. Downstairs, Upstairs, Outdoors" maxlength="32" />
        <datalist id="hq-zone-presets">
          <option value="Downstairs"></option>
          <option value="Upstairs"></option>
          <option value="Outdoors"></option>
          <option value="Utility"></option>
        </datalist>
      </div>
      <div style="display:flex;justify-content:flex-end;gap:8px;margin-top:14px;">
        <button type="button" class="btn" onclick="closeModal()">Cancel</button>
        <button type="submit" class="btn btn-primary">Create Room</button>
      </div>
    </form>
  `);
}

async function submitNewRoom(e) {
  e.preventDefault();
  const fd = new FormData(e.target);
  try {
    await api('/api/rooms', {
      method: 'POST',
      body: JSON.stringify({ name: fd.get('name'), icon: fd.get('icon'), zone: fd.get('zone') || '' }),
    });
    closeModal();
    toast('Room added!');
    await refreshAll();
  } catch (err) {
    toast(err.message, 'error');
  }
}

function openEditRoomModal(roomId) {
  if (!isAdmin()) return toast('Admin only', 'error');
  const room = (state.data?.rooms || []).find(r => Number(r.id) === Number(roomId));
  if (!room) return toast('Room not found', 'error');

  openModal(`
    <h2 style="font-family:'Space Grotesk',sans-serif;margin-bottom:14px;">✏️ Edit Room</h2>
    <form onsubmit="submitEditRoom(event, ${room.id})">
      <div class="form-row">
        <div class="form-group">
          <label>Room Name</label>
          <input name="name" value="${esc(room.name)}" maxlength="40" required />
        </div>
        <div class="form-group">
          <label>Emoji Icon</label>
          ${renderEmojiPickerField('icon', room.icon || '🏠', 'rooms')}
        </div>
      </div>
      <div class="form-group">
        <label>Zone / Floor (optional)</label>
        <input name="zone" list="hq-zone-presets-edit" value="${esc(room.zone || '')}" placeholder="e.g. Downstairs, Upstairs, Outdoors" maxlength="32" />
        <datalist id="hq-zone-presets-edit">
          <option value="Downstairs"></option>
          <option value="Upstairs"></option>
          <option value="Outdoors"></option>
          <option value="Utility"></option>
        </datalist>
      </div>
      <div style="display:flex;justify-content:space-between;align-items:center;gap:8px;margin-top:16px;flex-wrap:wrap;">
        ${
          isAdmin()
            ? `<button type="button" class="btn btn-danger btn-sm" onclick="deleteRoomById(${room.id})">🗑️ Delete Room</button>`
            : '<span></span>'
        }
        <div style="display:flex;gap:8px;">
          <button type="button" class="btn" onclick="closeModal()">Cancel</button>
          <button type="submit" class="btn btn-primary">Save Changes</button>
        </div>
      </div>
    </form>
  `);
}

async function submitEditRoom(e, roomId) {
  e.preventDefault();
  const fd = new FormData(e.target);
  try {
    await api(`/api/rooms/${roomId}`, {
      method: 'PATCH',
      body: JSON.stringify({
        name: fd.get('name'),
        icon: fd.get('icon'),
        zone: fd.get('zone') || '',
      }),
    });
    closeModal();
    toast('Room updated!');
    await refreshAll();
  } catch (err) {
    toast(err.message, 'error');
  }
}

async function deleteRoomById(roomId) {
  const room = (state.data?.rooms || []).find(r => Number(r.id) === Number(roomId));
  const label = room ? `"${room.name}"` : 'this room';
  const choreCount = room?.chores?.length || 0;
  const warn = choreCount > 0
    ? `Delete ${label} and its ${choreCount} chore${choreCount === 1 ? '' : 's'}? This cannot be undone.`
    : `Delete ${label}? This cannot be undone.`;
  if (!confirm(warn)) return;
  try {
    await api(`/api/rooms/${roomId}`, { method: 'DELETE' });
    closeModal();
    toast('Room deleted.');
    await refreshAll();
  } catch (err) {
    toast(err.message, 'error');
  }
}

function openAddUserModal(presetHousehold = false) {
  openModal(`
    <h2 style="font-family:'Space Grotesk',sans-serif;margin-bottom:8px;">${presetHousehold ? '🏠 Create Shared Household Login' : '👤 Create Household Account'}</h2>
    ${
      presetHousehold
        ? `<p class="muted-xs" style="margin-bottom:12px;">A Shared Household login lets everyone share one tablet/wall screen or phone login — tap <strong>✓ Done</strong> to pick who finished a task, or <strong>🤝 Split All</strong> to auto-split evenly across everyone!</p>`
        : ''
    }
    <form onsubmit="submitNewUser(event)">
      <div class="form-row">
        <div class="form-group">
          <label>Display Name</label>
          <input name="name" value="${presetHousehold ? 'Shared Household' : ''}" placeholder="e.g. Alex" required />
        </div>
        <div class="form-group">
          <label>Login Username</label>
          <input name="username" value="${presetHousehold ? 'household' : ''}" placeholder="e.g. alex" required />
        </div>
      </div>
      <div class="form-row">
        <div class="form-group">
          <label>Initial Password</label>
          <input name="password" type="text" value="housequest" minlength="4" required />
        </div>
        <div class="form-group">
          <label>Role</label>
          <select name="role">
            <option value="member" ${!presetHousehold ? 'selected' : ''}>Member</option>
            <option value="child">Child</option>
            <option value="admin">Admin (Parent)</option>
            <option value="household" ${presetHousehold ? 'selected' : ''}>🏠 Shared Household (Kiosk)</option>
          </select>
        </div>
      </div>
      <div class="form-row">
        <div class="form-group">
          <label>Avatar Emoji</label>
          ${renderEmojiPickerField('avatar', presetHousehold ? '🏠' : '🦊', presetHousehold ? 'rooms' : 'avatars')}
        </div>
        <div class="form-group">
          <label>Starting Coins (£ GBP)</label>
          <input name="coins_gbp" type="number" step="0.01" min="0" value="${presetHousehold ? '0.00' : '2.40'}" />
        </div>
      </div>
      <div style="display:flex;justify-content:flex-end;gap:8px;margin-top:14px;">
        <button type="button" class="btn" onclick="closeModal()">Cancel</button>
        <button type="submit" class="btn btn-primary">${presetHousehold ? '🏠 Create Shared Login' : 'Create Account'}</button>
      </div>
    </form>
  `);
}

async function submitNewUser(e) {
  e.preventDefault();
  const fd = new FormData(e.target);
  try {
    await api('/api/users', {
      method: 'POST',
      body: JSON.stringify({
        name: fd.get('name'),
        username: fd.get('username'),
        password: fd.get('password'),
        role: fd.get('role'),
        avatar: fd.get('avatar'),
        coins_pence: Math.round(Number(fd.get('coins_gbp')) * 100),
      }),
    });
    closeModal();
    toast('Account created!');
    await refreshAll();
  } catch (err) {
    toast(err.message, 'error');
  }
}

function openEditUserModal(userId) {
  const usr = state.data.users.find(x => x.id === userId);
  if (!usr) return;
  openModal(`
    <h2 style="font-family:'Space Grotesk',sans-serif;margin-bottom:14px;">✏️ Edit Account: @${esc(usr.username)}</h2>
    <form onsubmit="submitEditUser(event, ${usr.id})">
      <div class="form-row">
        <div class="form-group">
          <label>Display Name</label>
          <input name="name" value="${esc(usr.name)}" required />
        </div>
        <div class="form-group">
          <label>Role</label>
          <select name="role">
            <option value="admin" ${usr.role === 'admin' ? 'selected' : ''}>Admin</option>
            <option value="member" ${usr.role === 'member' ? 'selected' : ''}>Member</option>
            <option value="child" ${usr.role === 'child' ? 'selected' : ''}>Child</option>
            <option value="household" ${usr.role === 'household' ? 'selected' : ''}>🏠 Shared Household (Kiosk)</option>
          </select>
        </div>
      </div>
      <div class="form-row">
        <div class="form-group">
          <label>Avatar Emoji</label>
          ${renderEmojiPickerField('avatar', usr.avatar, 'avatars')}
        </div>
        <div class="form-group">
          <label>Coin Balance (£ GBP)</label>
          <input name="coins_gbp" type="number" step="0.01" min="0" value="${(usr.coins_pence / 100).toFixed(2)}" required />
        </div>
      </div>
      <div class="form-group">
        <label>Reset Password (leave blank to keep current)</label>
        <input name="new_password" type="text" placeholder="Enter new password (min 4 chars)" />
      </div>
      <div style="display:flex;justify-content:space-between;align-items:center;margin-top:16px;">
        <button type="button" class="btn btn-danger btn-sm" onclick="deleteUserProfile(${usr.id})">Delete Account</button>
        <div style="display:flex;gap:8px;">
          <button type="button" class="btn" onclick="closeModal()">Cancel</button>
          <button type="submit" class="btn btn-primary">Save Changes</button>
        </div>
      </div>
    </form>
  `);
}

async function submitEditUser(e, userId) {
  e.preventDefault();
  const fd = new FormData(e.target);
  const payload = {
    name: fd.get('name'),
    role: fd.get('role'),
    avatar: fd.get('avatar'),
    coins_pence: Math.round(Number(fd.get('coins_gbp')) * 100),
  };
  if (fd.get('new_password')) payload.new_password = fd.get('new_password');

  try {
    await api(`/api/users/${userId}`, {
      method: 'PATCH',
      body: JSON.stringify(payload),
    });
    closeModal();
    toast('Account updated!');
    await refreshAll();
  } catch (err) {
    toast(err.message, 'error');
  }
}

async function deleteUserProfile(userId) {
  if (!confirm('Delete this household account and their vault?')) return;
  try {
    await api(`/api/users/${userId}`, { method: 'DELETE' });
    closeModal();
    toast('Account deleted');
    await refreshAll();
  } catch (err) {
    toast(err.message, 'error');
  }
}

function openRenameHouseholdModal() {
  openModal(`
    <h2 style="font-family:'Space Grotesk',sans-serif;margin-bottom:14px;">🏠 Rename Household</h2>
    <form onsubmit="submitRenameHousehold(event)">
      <div class="form-group">
        <label>Household Name</label>
        <input name="household_name" value="${esc(state.data.household_name)}" required />
      </div>
      <div style="display:flex;justify-content:flex-end;gap:8px;margin-top:14px;">
        <button type="button" class="btn" onclick="closeModal()">Cancel</button>
        <button type="submit" class="btn btn-primary">Save</button>
      </div>
    </form>
  `);
}

async function submitRenameHousehold(e) {
  e.preventDefault();
  const fd = new FormData(e.target);
  try {
    await api('/api/settings', {
      method: 'PATCH',
      body: JSON.stringify({ household_name: fd.get('household_name') }),
    });
    closeModal();
    toast('Household renamed!');
    await refreshAll();
  } catch (err) {
    toast(err.message, 'error');
  }
}

// ============================================================================
// INIT
// ============================================================================
window.addEventListener('keydown', (e) => {
  if (e.key === 'Escape') {
    closeMobileNav();
    if (!state.modalLocked) closeModal();
  }
});

(async function bootApp() {
  try {
    const params = new URLSearchParams(window.location.search);
    const hSlug = String(params.get('h') || '').trim().toLowerCase();
    if (hSlug) {
      const cookieMatch = document.cookie.match(/(?:^|;\s*)hq_household=([^;]+)/);
      const curCookieSlug = cookieMatch ? decodeURIComponent(cookieMatch[1]).toLowerCase() : 'default';
      if (curCookieSlug !== hSlug) {
        await api('/api/households/select', {
          method: 'POST',
          body: JSON.stringify({ slug: hSlug }),
        }).catch(() => {});
      }
      params.delete('h');
      const qs = params.toString();
      window.history.replaceState({}, '', window.location.pathname + (qs ? `?${qs}` : '') + window.location.hash);
    }
  } catch {}
  refreshAll(false).catch(err => {
    toast(err.message, 'error');
  });
})();
