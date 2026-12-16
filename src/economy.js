'use strict';

// ============================================================================
// HouseQuest Economy Engine (v2 — DB-Driven Packs, Pull Rates & 22k+ Card Pool)
// ============================================================================

const BAND_ORDER = ['floor', 'sub', 'breakeven', 'hit', 'chase', 'grail'];

// Distinct custom pull profiles by pack tier so lower packs stay basic & higher packs unlock bigger ceilings gradually
const PULL_TIER_PROFILES = {
  basic: {
    id: 'basic',
    label: 'Basic Grind (Low Tier)',
    desc: 'Mostly basic Commons/Uncommons/Holos, tighter hit ceilings, rarer chases',
    // Reduces upper-band odds on cheap packs (excess flows into Floor!)
    weightScale: { hit: 0.72, chase: 0.55, grail: 0.45 },
    multScale:   { floor: 1.0, sub: 1.0, breakeven: 1.0, hit: 1.0, chase: 1.0, grail: 1.0 },
  },
  mid: {
    id: 'mid',
    label: 'Mid-Tier Chases',
    desc: 'Unlocks IRs, Full Arts & occasional PSA 9/10 slabs with slightly taller chase ceiling',
    weightScale: { hit: 0.92, chase: 0.85, grail: 0.75 },
    multScale:   { floor: 1.0, sub: 1.0, breakeven: 1.02, hit: 1.12, chase: 1.25, grail: 1.25 },
  },
  high: {
    id: 'high',
    label: 'High-Roller Vault',
    desc: 'Includes Alt Arts, SIRs & PSA 10 slabs — steep floor, bigger chase spikes',
    weightScale: { hit: 1.0, chase: 1.0, grail: 0.95 },
    multScale:   { floor: 1.0, sub: 1.0, breakeven: 1.05, hit: 1.20, chase: 1.45, grail: 1.55 },
  },
  sovereign: {
    id: 'sovereign',
    label: 'Sovereign Museum Grail',
    desc: 'Unlocks 1st Ed Holos, Gold Stars & BGS 10 Black Labels with full grail ceiling',
    weightScale: { hit: 1.05, chase: 1.05, grail: 1.05 },
    multScale:   { floor: 1.0, sub: 1.0, breakeven: 1.06, hit: 1.25, chase: 1.65, grail: 1.85 },
  },
};

const GRADE_MULTIPLIERS = {
  'RAW': 1.0,
  'PSA 9': 2.2,
  'PSA 10': 4.8,
  'BGS 10': 9.5,
};

function getPacksFromDb(db, includeInactive = false) {
  const sql = includeInactive
    ? 'SELECT * FROM pack_configs ORDER BY sort_order ASC, price_pence ASC'
    : 'SELECT * FROM pack_configs WHERE is_active = 1 ORDER BY sort_order ASC, price_pence ASC';
  return db.prepare(sql).all().map(row => ({
    ...row,
    is_active: Boolean(row.is_active),
    custom_card_ids: safeParseJson(row.custom_card_ids_json, []),
  }));
}

function getPackById(db, packId) {
  const row = db.prepare('SELECT * FROM pack_configs WHERE id = ?').get(packId);
  if (!row) return null;
  return {
    ...row,
    is_active: Boolean(row.is_active),
    custom_card_ids: safeParseJson(row.custom_card_ids_json, []),
  };
}

function getVolatilitiesFromDb(db) {
  const rows = db.prepare('SELECT * FROM volatility_configs').all();
  const order = { normal: 1, high: 2, ultra: 3 };
  rows.sort((a, b) => (order[a.id] || 99) - (order[b.id] || 99));
  return rows.map(r => ({
    id: r.id,
    name: r.name,
    tagline: r.tagline,
    weights: safeParseJson(r.weights_json, {}),
    multipliers: safeParseJson(r.multipliers_json, {}),
  }));
}

function getVolatilityById(db, volId) {
  const vols = getVolatilitiesFromDb(db);
  return vols.find(v => v.id === volId) || vols[0];
}

function safeParseJson(str, fallback) {
  try {
    return JSON.parse(str);
  } catch {
    return fallback;
  }
}

// Long-grind RPG XP curve (Lv 2: 200, Lv 3: 530, Lv 5: 1,440, Lv 10: 4,760, Lv 20: 15,200)
function xpForLevel(level) {
  if (level <= 1) return 0;
  return Math.floor(140 * Math.pow(level - 1, 1.55) + 60 * (level - 1));
}

function getLevelFromXp(xp) {
  let lvl = 1;
  while (lvl < 100 && xp >= xpForLevel(lvl + 1)) {
    lvl++;
  }
  return lvl;
}

function getMilestonesFromDb(db) {
  return db.prepare('SELECT * FROM level_milestones ORDER BY level ASC').all();
}

function getLevelPerks(level, packs = [], milestones = null) {
  // Casino vig buyback: starts at 78% and caps at 86% max so selling cards always has a house spread
  const sellBackRate = Math.min(0.86, 0.78 + Math.floor((level - 1) / 4) * 0.01);
  // Subtle luck bonus (+0.10% per level, capped at +1.8%) — house edge always stays firmly negative
  const luckBonusPct = Math.min(1.8, Number(((level - 1) * 0.10).toFixed(2)));

  let spinTier = 0;
  let freePackCount = 0;

  if (Array.isArray(milestones) && milestones.length > 0) {
    // Dynamically respect Admin-configured level milestones!
    for (const m of milestones) {
      if (m.level <= level) {
        if (m.spin_tier != null && Number(m.spin_tier) > spinTier) {
          spinTier = Math.min(4, Number(m.spin_tier));
        }
        if (m.free_pack_count != null && Number(m.free_pack_count) > freePackCount) {
          freePackCount = Math.min(10, Number(m.free_pack_count));
        }
      }
    }
  } else {
    if (level >= 20) spinTier = 4;
    else if (level >= 12) spinTier = 3;
    else if (level >= 6) spinTier = 2;
    else if (level >= 2) spinTier = 1;

    if (level >= 30) freePackCount = 5;
    else if (level >= 20) freePackCount = 4;
    else if (level >= 12) freePackCount = 3;
    else if (level >= 6) freePackCount = 2;
    else if (level >= 3) freePackCount = 1;
  }

  const spinLabels = [
    'Locked (Reach Wheel Milestone)',
    'Trainer Daily Wheel',
    'Gym Daily Wheel',
    'Elite Daily Wheel',
    'Master Daily Wheel',
  ];
  const spinLabel = spinLabels[spinTier] || spinLabels[0];

  const freePackId = freePackCount > 0 ? 'poke-penny' : null;
  const freePack = freePackId
    ? (packs.find(p => p.id === freePackId) || packs[0] || null)
    : null;

  return {
    level,
    current_level_xp: xpForLevel(level),
    next_level_xp: xpForLevel(level + 1),
    sell_back_rate: Number(sellBackRate.toFixed(2)),
    luck_bonus_pct: luckBonusPct,
    daily_spin_unlocked: spinTier >= 1,
    spin_tier: spinTier,
    spin_label: spinLabel,
    daily_free_pack_unlocked: Boolean(freePack && freePackCount > 0),
    free_pack_id: freePack ? freePack.id : null,
    free_pack_count: freePackCount,
    free_pack_name: freePack
      ? `${freePackCount}× ${freePack.name}`
      : 'Unlocks at Daily Pack Milestone',
    free_pack_value_pence: freePack ? freePack.price_pence * freePackCount : 0,
  };
}

const LEVEL_MILESTONES = [
  { level: 1,  title: 'Rookie Cleaner',     perk: '78% Instant Card Buyback • All Pack Tiers Unlocked' },
  { level: 2,  title: 'Daily Wheel',        perk: 'Unlocks Trainer Daily Wheel (Small coins, XP & low-tier packs)' },
  { level: 3,  title: 'Daily Ripper',       perk: 'Unlocks 1× Free £0.80 Poké Penny Pack daily' },
  { level: 6,  title: 'Gym Challenger',     perk: 'Upgrades to 2× Free £0.80 Packs daily + Gym Wheel + 79% Buyback' },
  { level: 12, title: 'Elite Cleaner',      perk: 'Upgrades to 3× Free £0.80 Packs daily + Elite Wheel + 80% Buyback' },
  { level: 16, title: 'Vault Grinder',      perk: '81% Card Buyback + +1.5% Luck Boost' },
  { level: 20, title: 'Pokémon Master',     perk: 'Upgrades to 4× Free £0.80 Packs daily + Master Wheel + 82% Buyback' },
  { level: 30, title: 'Household Sovereign', perk: 'Upgrades to 5× Free £0.80 Packs daily + 86% Max Buyback' },
];

function getEffectiveBandOdds(db, volatilityId, level = 1, pullTier = 'basic') {
  const profile = getVolatilityById(db, volatilityId);
  const tierCfg = PULL_TIER_PROFILES[pullTier] || PULL_TIER_PROFILES.basic;
  const perks = getLevelPerks(level);

  const weights = { ...profile.weights };
  const mults = profile.multipliers || {};

  // 1. Apply pack's pull_tier upper-band scaling (lower tiers pull fewer high-value hits; excess goes to Floor!)
  let removedFromUpper = 0;
  for (const bandKey of ['hit', 'chase', 'grail']) {
    const baseW = Number(weights[bandKey]) || 0;
    const scaled = Number((baseW * (tierCfg.weightScale[bandKey] ?? 1.0)).toFixed(3));
    removedFromUpper += baseW - scaled;
    weights[bandKey] = scaled;
  }
  weights.floor = Number(((Number(weights.floor) || 0) + removedFromUpper).toFixed(3));

  // 2. Apply subtle level luck bonus (never enough to turn EV positive!)
  const shift = perks.luck_bonus_pct;
  const floorW = Number(weights.floor) || 0;
  const actualShift = Math.min(shift, floorW * 0.25);

  weights.floor = Number(Math.max(0, floorW - actualShift).toFixed(2));
  weights.hit = Number(((Number(weights.hit) || 0) + actualShift * 0.65).toFixed(2));
  weights.chase = Number(((Number(weights.chase) || 0) + actualShift * 0.27).toFixed(2));
  weights.grail = Number(((Number(weights.grail) || 0) + actualShift * 0.08).toFixed(2));

  return BAND_ORDER.map(id => {
    const m = mults[id] || { label: id.toUpperCase(), color: '#94a3b8', minMult: 0.15, maxMult: 1.0 };
    const ms = tierCfg.multScale[id] ?? 1.0;
    const minMult = Number(((Number(m.minMult) || 0.15) * (id === 'floor' || id === 'sub' ? 1.0 : Math.sqrt(ms))).toFixed(2));
    const maxMult = Number(Math.max(minMult + 0.05, (Number(m.maxMult) || 1.0) * ms).toFixed(2));
    return {
      id,
      label: m.label || id,
      color: m.color || '#94a3b8',
      minMult,
      maxMult,
      probability: Math.max(0, Number(weights[id]) || 0),
    };
  });
}

function getPackOddsPreview(db, pack, volatilityId, level = 1) {
  const pullTier = pack.pull_tier || 'basic';
  const bands = getEffectiveBandOdds(db, volatilityId, level, pullTier);
  const price = pack.price_pence;
  const totalProb = bands.reduce((s, b) => s + b.probability, 0) || 100;
  let evPence = 0;

  const detailed = bands.map(b => {
    const normProb = Number(((b.probability / totalProb) * 100).toFixed(2));
    const minPence = Math.max(5, Math.round(price * b.minMult));
    const maxPence = Math.max(minPence + 5, Math.round(price * b.maxMult));
    // Skewed average matches actual roll distribution (E[u^1.65] ≈ 0.377)
    const expectedInBand = minPence + 0.38 * (maxPence - minPence);
    evPence += expectedInBand * (normProb / 100);
    return {
      ...b,
      probability: normProb,
      min_pence: minPence,
      max_pence: maxPence,
    };
  });

  const breakEvenChance = detailed
    .filter(b => ['breakeven', 'hit', 'chase', 'grail'].includes(b.id))
    .reduce((sum, b) => sum + b.probability, 0);

  const perks = getLevelPerks(level);
  const marketReturnPct = Number(((evPence / Math.max(1, price)) * 100).toFixed(1));
  const cashReturnPct = Number((marketReturnPct * perks.sell_back_rate).toFixed(1));

  return {
    pack_id: pack.id,
    pull_tier: pullTier,
    pull_tier_label: (PULL_TIER_PROFILES[pullTier] || PULL_TIER_PROFILES.basic).label,
    volatility: volatilityId,
    break_even_pct: Number(breakEvenChance.toFixed(1)),
    lose_chance_pct: Number((100 - breakEvenChance).toFixed(1)),
    expected_value_pence: Math.round(evPence),
    market_return_pct: marketReturnPct,
    cash_return_pct: cashReturnPct,
    house_edge_pct: Number(Math.max(0, 100 - marketReturnPct).toFixed(1)),
    bands: detailed,
  };
}

function chooseGrade(bandId, targetPence, pack) {
  const slabChance = Number(pack.slab_chance_boost) || 0;
  const r = Math.random();

  if (bandId === 'grail') {
    if (targetPence >= 50000 && r < 0.38) return 'BGS 10';
    if (targetPence >= 5000 || r < 0.65 + slabChance * 0.35) return 'PSA 10';
    return 'PSA 9';
  }
  if (bandId === 'chase') {
    if (targetPence >= 100000 && r < 0.20) return 'BGS 10';
    if (targetPence >= 3000 || r < 0.45 + slabChance * 0.45) return 'PSA 10';
    if (targetPence >= 800 || r < 0.70) return 'PSA 9';
    return 'RAW';
  }
  if (bandId === 'hit') {
    if (targetPence >= 25000 && r < 0.55) return 'PSA 10';
    if (targetPence >= 2000 || r < 0.25 + slabChance * 0.55) return 'PSA 9';
    return 'RAW';
  }
  if (bandId === 'breakeven') {
    if (targetPence >= 15000 && r < 0.5) return 'PSA 10';
    if (targetPence >= 3000 && r < 0.35 + slabChance * 0.4) return 'PSA 9';
    return 'RAW';
  }
  if (targetPence >= 10000) return r < 0.5 ? 'PSA 9' : 'PSA 10';
  if (targetPence >= 2500 && r < 0.35 + slabChance * 0.3) return 'PSA 9';
  return 'RAW';
}

// Fast SQLite indexed card selector across 22,000+ cards with optional Pack Pool Filter & Pinned Custom Cards!
function pickCatalogCard(db, pack, bandId, idealBase) {
  // 1. If admin pinned custom cards to this pack:
  //    - For hit/chase/grail pulls (or if pool_filter === 'CUSTOM_ONLY'), prioritize pinned cards!
  const customIds = Array.isArray(pack.custom_card_ids) ? pack.custom_card_ids.filter(Boolean) : [];
  if (customIds.length > 0 && (pack.pool_filter === 'CUSTOM_ONLY' || (['hit', 'chase', 'grail'].includes(bandId) && Math.random() < 0.65))) {
    const placeholders = customIds.map(() => '?').join(',');
    const customCards = db.prepare(`SELECT * FROM cards_catalog WHERE id IN (${placeholders})`).all(...customIds);
    if (customCards.length > 0) {
      // Pick closest in value among custom cards with slight variety
      customCards.sort(
        (a, b) =>
          Math.abs(Math.log2(Math.max(a.base_value_pence, 10) / Math.max(idealBase, 10))) -
          Math.abs(Math.log2(Math.max(b.base_value_pence, 10) / Math.max(idealBase, 10)))
      );
      const top = customCards.slice(0, Math.min(customCards.length, 4));
      return top[Math.floor(Math.random() * top.length)];
    }
  }

  // 2. Build WHERE filter based on pack.pool_filter (including custom value-tiered card pools!)
  let filterSql = '1=1';
  const filterParams = [];
  const pf = String(pack.pool_filter || 'ALL');
  if (pf === 'tier:basic') {
    // Low-tier packs: basic commons, uncommons & entry holos only (<= £3.50 raw)
    filterSql = 'base_value_pence <= 350';
  } else if (pf === 'tier:standard') {
    // Entry-mid packs: commons through Double Rares & entry Full Arts (<= £18 raw)
    filterSql = 'base_value_pence <= 1800';
  } else if (pf === 'tier:mid') {
    // Mid-tier packs: adds Illustration Rares, SIRs & mid Vintage Holos (<= £85 raw)
    filterSql = 'base_value_pence <= 8500';
  } else if (pf === 'tier:premium') {
    // High-tier packs: Holos through Alt Arts & high-value Vintage (80p .. £450 raw)
    filterSql = 'base_value_pence BETWEEN 80 AND 45000';
  } else if (pf === 'tier:grail') {
    // Top-tier packs: chases, Alt Arts, Gold Stars & Museum Grails (>= £2.50 raw)
    filterSql = 'base_value_pence >= 250';
  } else if (pf.startsWith('set:')) {
    filterSql = 'set_id = ?';
    filterParams.push(pf.slice(4));
  } else if (pf.startsWith('series:')) {
    filterSql = 'series_id = ?';
    filterParams.push(pf.slice(7));
  } else if (pf === 'vintage') {
    filterSql = `series_id IN ('base','gym','neo','lc','ecard','ex','pop')`;
  } else if (pf === 'modern') {
    filterSql = `series_id IN ('swsh','sv','me')`;
  }

  // 3. Query indexed value window around idealBase (0.45x .. 2.2x)
  const low = Math.max(10, Math.floor(idealBase * 0.45));
  const high = Math.max(low + 20, Math.ceil(idealBase * 2.25));

  let candidates = db.prepare(`
    SELECT * FROM cards_catalog
    WHERE ${filterSql} AND base_value_pence BETWEEN ? AND ?
    ORDER BY RANDOM()
    LIMIT 18
  `).all(...filterParams, low, high);

  // Fallback 1: nearest value within the pack's filter
  if (candidates.length === 0) {
    candidates = db.prepare(`
      SELECT * FROM cards_catalog
      WHERE ${filterSql}
      ORDER BY ABS(base_value_pence - ?) ASC
      LIMIT 12
    `).all(...filterParams, Math.round(idealBase));
  }

  // Fallback 2: global nearest value across entire catalog
  if (candidates.length === 0) {
    candidates = db.prepare(`
      SELECT * FROM cards_catalog
      ORDER BY ABS(base_value_pence - ?) ASC
      LIMIT 12
    `).all(Math.round(idealBase));
  }

  return candidates[Math.floor(Math.random() * candidates.length)];
}

function rollPackCardFromDb(db, pack, volatilityId, level) {
  const pullTier = pack.pull_tier || 'basic';
  const bands = getEffectiveBandOdds(db, volatilityId, level, pullTier);
  const totalWeight = bands.reduce((s, b) => s + b.probability, 0);
  let roll = Math.random() * totalWeight;
  let chosenBand = bands[0];

  for (const b of bands) {
    roll -= b.probability;
    if (roll <= 0) {
      chosenBand = b;
      break;
    }
  }

  // Skewed curve (u^1.65) so values lean toward the lower half of each band just like real gambling mystery packs
  const u = Math.pow(Math.random(), chosenBand.id === 'grail' ? 1.9 : 1.65);
  const mult = chosenBand.minMult + u * (chosenBand.maxMult - chosenBand.minMult);
  const targetPence = Math.max(5, Math.round(pack.price_pence * mult));
  const grade = chooseGrade(chosenBand.id, targetPence, pack);
  const gradeMult = GRADE_MULTIPLIERS[grade] || 1.0;
  const idealBase = targetPence / gradeMult;

  const selected = pickCatalogCard(db, pack, chosenBand.id, idealBase);

  let finalValuePence = targetPence;
  if (finalValuePence >= 10000) {
    finalValuePence = Math.round(finalValuePence / 100) * 100;
  } else if (finalValuePence >= 1000) {
    finalValuePence = Math.round(finalValuePence / 25) * 25;
  } else {
    finalValuePence = Math.max(5, Math.round(finalValuePence / 5) * 5);
  }

  return {
    catalog_id: selected.id,
    card_name: selected.name,
    set_name: selected.set_name,
    rarity: selected.rarity,
    image_url: selected.image_url,
    grade,
    band: chosenBand.id,
    band_label: chosenBand.label,
    band_color: chosenBand.color,
    market_value_pence: finalValuePence,
  };
}

// Casino-weighted 8-slice Daily Wheel: heavily skewed toward lowest-value slices & low-tier packs!
function getDailySpinSegments(spinTier, packArenaEnabled = true) {
  const tier = Math.max(1, Math.min(4, spinTier));
  const tables = {
    1: [ // Lv 2–5 (Avg cash EV ≈ £0.31)
      { id: 's1', label: '15p',      short: '15p',     type: 'coins', value: 15,                         weight: 34.0, color: '#1e293b' },
      { id: 's2', label: '+35 XP',   short: '+35 XP',  type: 'xp',    value: 35,                         weight: 18.0, color: '#312e81' },
      { id: 's3', label: '30p',      short: '30p',     type: 'coins', value: 30,                         weight: 18.0, color: '#1e3a5f' },
      { id: 's4', label: '50p',      short: '50p',     type: 'coins', value: 50,                         weight: 12.0, color: '#134e4a' },
      { id: 's5', label: '80p Pack', short: '80p Pack',type: 'pack',  pack_id: 'poke-penny', count: 1,   weight: 9.0,  color: '#14532d' },
      { id: 's6', label: '75p',      short: '75p',     type: 'coins', value: 75,                         weight: 5.0,  color: '#581c87' },
      { id: 's7', label: '2× 80p',   short: '2× 80p',  type: 'pack',  pack_id: 'poke-penny', count: 2,   weight: 2.5,  color: '#9a3412' },
      { id: 's8', label: '£2 Pack',  short: '★ £2',    type: 'pack',  pack_id: 'starter-booster', count: 1, weight: 1.5, color: '#b45309' },
    ],
    2: [ // Lv 6–11 (Avg cash EV ≈ £0.39)
      { id: 's1', label: '20p',      short: '20p',     type: 'coins', value: 20,                         weight: 34.0, color: '#1e293b' },
      { id: 's2', label: '+50 XP',   short: '+50 XP',  type: 'xp',    value: 50,                         weight: 18.0, color: '#312e81' },
      { id: 's3', label: '40p',      short: '40p',     type: 'coins', value: 40,                         weight: 18.0, color: '#1e3a5f' },
      { id: 's4', label: '65p',      short: '65p',     type: 'coins', value: 65,                         weight: 12.0, color: '#134e4a' },
      { id: 's5', label: '80p Pack', short: '80p Pack',type: 'pack',  pack_id: 'poke-penny', count: 1,   weight: 9.0,  color: '#14532d' },
      { id: 's6', label: '£1.00',    short: '£1.00',   type: 'coins', value: 100,                        weight: 5.0,  color: '#581c87' },
      { id: 's7', label: '2× 80p',   short: '2× 80p',  type: 'pack',  pack_id: 'poke-penny', count: 2,   weight: 2.5,  color: '#9a3412' },
      { id: 's8', label: '£2 Pack',  short: '★ £2',    type: 'pack',  pack_id: 'starter-booster', count: 1, weight: 1.5, color: '#b45309' },
    ],
    3: [ // Lv 12–19 (Avg cash EV ≈ £0.50)
      { id: 's1', label: '25p',      short: '25p',     type: 'coins', value: 25,                         weight: 35.0, color: '#1e293b' },
      { id: 's2', label: '+75 XP',   short: '+75 XP',  type: 'xp',    value: 75,                         weight: 17.0, color: '#312e81' },
      { id: 's3', label: '50p',      short: '50p',     type: 'coins', value: 50,                         weight: 18.0, color: '#1e3a5f' },
      { id: 's4', label: '80p',      short: '80p',     type: 'coins', value: 80,                         weight: 12.0, color: '#134e4a' },
      { id: 's5', label: '80p Pack', short: '80p Pack',type: 'pack',  pack_id: 'poke-penny', count: 1,   weight: 9.0,  color: '#14532d' },
      { id: 's6', label: '2× 80p',   short: '2× 80p',  type: 'pack',  pack_id: 'poke-penny', count: 2,   weight: 5.0,  color: '#581c87' },
      { id: 's7', label: '£1.50',    short: '£1.50',   type: 'coins', value: 150,                        weight: 2.5,  color: '#9a3412' },
      { id: 's8', label: '£5 Pack',  short: '★ £5',    type: 'pack',  pack_id: 'trainer-select', count: 1, weight: 1.5, color: '#b45309' },
    ],
    4: [ // Lv 20+ (Avg cash EV ≈ £0.66)
      { id: 's1', label: '30p',      short: '30p',     type: 'coins', value: 30,                         weight: 35.0, color: '#1e293b' },
      { id: 's2', label: '+100 XP',  short: '+100 XP', type: 'xp',    value: 100,                        weight: 16.0, color: '#312e81' },
      { id: 's3', label: '60p',      short: '60p',     type: 'coins', value: 60,                         weight: 18.0, color: '#1e3a5f' },
      { id: 's4', label: '£1.00',    short: '£1.00',   type: 'coins', value: 100,                        weight: 12.0, color: '#134e4a' },
      { id: 's5', label: '2× 80p',   short: '2× 80p',  type: 'pack',  pack_id: 'poke-penny', count: 2,   weight: 10.0, color: '#14532d' },
      { id: 's6', label: '3× 80p',   short: '3× 80p',  type: 'pack',  pack_id: 'poke-penny', count: 3,   weight: 5.0,  color: '#581c87' },
      { id: 's7', label: '£2 Pack',  short: '£2 Pack', type: 'pack',  pack_id: 'starter-booster', count: 1, weight: 2.5, color: '#9a3412' },
      { id: 's8', label: '£5 Pack',  short: '★ £5',    type: 'pack',  pack_id: 'trainer-select', count: 1, weight: 1.5, color: '#b45309' },
    ],
  };
  const base = tables[tier];
  if (packArenaEnabled) return base;
  // Chores-Only mode: convert pack slices to balanced modest coin rewards
  return base.map((seg, idx) => {
    if (seg.type !== 'pack') return seg;
    const coinVal = idx === 7 ? (tier >= 3 ? 200 : 120) : idx === 6 ? (tier >= 3 ? 120 : 85) : (tier >= 3 ? 90 : 60);
    const lbl = coinVal >= 100 ? `£${(coinVal / 100).toFixed(2)}` : `${coinVal}p`;
    return {
      ...seg,
      type: 'coins',
      value: coinVal,
      label: idx === 7 ? `★ ${lbl}` : lbl,
      short: idx === 7 ? `★ ${lbl}` : lbl,
    };
  });
}

function rollDailySpin(spinTier, packArenaEnabled = true) {
  const segments = getDailySpinSegments(spinTier, packArenaEnabled);
  const total = segments.reduce((s, seg) => s + seg.weight, 0);
  let r = Math.random() * total;
  for (let i = 0; i < segments.length; i++) {
    r -= segments[i].weight;
    if (r <= 0) return { index: i, segment: segments[i], segments };
  }
  return { index: 0, segment: segments[0], segments };
}

function mergeIntervals(intervals) {
  if (!intervals.length) return [];
  const sorted = [...intervals].sort((a, b) => a[0] - b[0]);
  const merged = [sorted[0].slice()];
  for (let i = 1; i < sorted.length; i++) {
    const prev = merged[merged.length - 1];
    const cur = sorted[i];
    if (cur[0] <= prev[1]) prev[1] = Math.max(prev[1], cur[1]);
    else merged.push(cur.slice());
  }
  return merged;
}

function getHolidayIntervalsMs(householdHolidays = []) {
  const raw = [];
  for (const h of householdHolidays) {
    if (!h.start_date || !h.end_date) continue;
    const s = Date.parse(`${String(h.start_date).slice(0, 10)}T00:00:00Z`);
    const e = Date.parse(`${String(h.end_date).slice(0, 10)}T23:59:59.999Z`);
    if (!Number.isNaN(s) && !Number.isNaN(e) && e >= s) raw.push([s, e]);
  }
  return mergeIntervals(raw);
}

// Computes exact milliseconds paused by whole-household holidays within [fromMs, toMs]
function computeHolidayPausedMs(fromMs, toMs, householdHolidays = []) {
  if (!householdHolidays || !householdHolidays.length || toMs <= fromMs) return 0;
  const merged = getHolidayIntervalsMs(householdHolidays);
  let paused = 0;
  for (const [s, e] of merged) {
    if (e <= fromMs) continue;
    if (s >= toMs) break;
    paused += Math.min(toMs, e) - Math.max(fromMs, s);
  }
  return Math.max(0, paused);
}

// Advances a timer from fromMs by activeDurationMs, skipping over whole-household holiday windows
function advanceSkippingHolidays(fromMs, activeDurationMs, householdHolidays = []) {
  if (!householdHolidays || !householdHolidays.length || activeDurationMs <= 0) {
    return fromMs + Math.max(0, activeDurationMs);
  }
  const merged = getHolidayIntervalsMs(householdHolidays);
  let cursor = fromMs;
  let remaining = activeDurationMs;
  for (const [s, e] of merged) {
    if (e <= cursor) continue;
    if (cursor >= s && cursor < e) {
      cursor = e + 1;
      continue;
    }
    const gap = s - cursor;
    if (remaining <= gap) return cursor + remaining;
    remaining -= gap;
    cursor = e + 1;
  }
  return cursor + remaining;
}

const WEEKDAY_SHORT = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
const ORDINAL_LABELS = { '1': '1st', '2': '2nd', '3': '3rd', '4': '4th', last: 'Last' };

function parseScheduleWeekdays(scheduleDays) {
  return [...new Set(
    String(scheduleDays || '')
      .split(',')
      .map(s => Number(s.trim()))
      .filter(n => Number.isInteger(n) && n >= 0 && n <= 6)
  )].sort((a, b) => a - b);
}

function getMonthlyNthDateUtc(year, monthIndex, nthToken, weekday) {
  if (nthToken === 'last') {
    const lastDay = new Date(Date.UTC(year, monthIndex + 1, 0));
    const diff = (lastDay.getUTCDay() - weekday + 7) % 7;
    lastDay.setUTCDate(lastDay.getUTCDate() - diff);
    return lastDay;
  }
  const nth = Math.max(1, Math.min(4, Number(nthToken) || 1));
  const firstDay = new Date(Date.UTC(year, monthIndex, 1));
  const offset = (weekday - firstDay.getUTCDay() + 7) % 7;
  const dayNum = 1 + offset + (nth - 1) * 7;
  const candidate = new Date(Date.UTC(year, monthIndex, dayNum));
  if (candidate.getUTCMonth() !== monthIndex) {
    return getMonthlyNthDateUtc(year, monthIndex, 'last', weekday);
  }
  return candidate;
}

function computeNextScheduledDueEndMs(chore, fromMs) {
  const sType = chore.schedule_type || 'interval';
  const fromDate = new Date(fromMs);

  if (sType === 'weekdays') {
    const days = parseScheduleWeekdays(chore.schedule_days);
    if (!days.length) return null;
    const cursor = new Date(Date.UTC(fromDate.getUTCFullYear(), fromDate.getUTCMonth(), fromDate.getUTCDate()));
    for (let add = 1; add <= 14; add++) {
      cursor.setUTCDate(cursor.getUTCDate() + 1);
      if (days.includes(cursor.getUTCDay())) {
        return Date.UTC(cursor.getUTCFullYear(), cursor.getUTCMonth(), cursor.getUTCDate(), 23, 59, 59, 999);
      }
    }
    return null;
  }

  if (sType === 'monthly_nth') {
    const parts = String(chore.schedule_days || '').split(':');
    const nthToken = parts[0] === 'last' ? 'last' : String(Math.max(1, Math.min(4, Number(parts[0]) || 1)));
    const weekday = Math.max(0, Math.min(6, Number(parts[1] ?? 6)));
    const fromDayStr = fromDate.toISOString().slice(0, 10);
    for (let mOff = 0; mOff <= 3; mOff++) {
      const y = fromDate.getUTCFullYear();
      const m = fromDate.getUTCMonth() + mOff;
      const d = getMonthlyNthDateUtc(y, m, nthToken, weekday);
      const dStr = d.toISOString().slice(0, 10);
      if (dStr > fromDayStr) {
        return Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate(), 23, 59, 59, 999);
      }
    }
    return null;
  }

  return null;
}

function formatChoreScheduleLabel(chore) {
  const sType = chore.schedule_type || 'interval';
  if (sType === 'weekdays') {
    const days = parseScheduleWeekdays(chore.schedule_days);
    if (days.length === 7) return 'Every Day';
    if (days.length) return `Every ${days.map(d => WEEKDAY_SHORT[d]).join(', ')}`;
  }
  if (sType === 'monthly_nth') {
    const parts = String(chore.schedule_days || '').split(':');
    const nthToken = parts[0] === 'last' ? 'last' : String(Math.max(1, Math.min(4, Number(parts[0]) || 1)));
    const weekday = Math.max(0, Math.min(6, Number(parts[1] ?? 6)));
    return `${ORDINAL_LABELS[nthToken] || '1st'} ${WEEKDAY_SHORT[weekday]} monthly`;
  }
  const h = Number(chore.interval_hours) || 24;
  if (h <= 24) return 'Daily';
  if (h === 48) return 'Every 2 Days';
  if (h === 72) return 'Every 3 Days';
  if (h === 168) return 'Weekly';
  if (h === 336) return 'Every 2 Weeks';
  if (h === 720) return 'Monthly';
  if (h === 2160) return 'Every 3 Months';
  if (h === 4320) return 'Every 6 Months';
  return h % 24 === 0 ? `Every ${h / 24} Days` : `Every ${h}h`;
}

function computeChoreHealth(chore, nowMs = Date.now(), householdHolidays = []) {
  const todayStr = new Date(nowMs).toISOString().slice(0, 10);
  const activeHolidayNow = (householdHolidays || []).some(
    h => h.start_date <= todayStr && h.end_date >= todayStr
  );
  const scheduleLabel = formatChoreScheduleLabel(chore);

  if (!chore.last_completed_at) {
    return {
      hp: 20,
      status: activeHolidayNow ? 'paused' : 'overdue',
      hours_elapsed: chore.interval_hours,
      rescue_bonus: !activeHolidayNow,
      paused: activeHolidayNow,
      schedule_label: scheduleLabel,
      next_due_at: null,
    };
  }
  const lastMs = Date.parse(chore.last_completed_at);
  const pausedMs = computeHolidayPausedMs(lastMs, nowMs, householdHolidays);
  const elapsedHours = Math.max(0, (nowMs - lastMs - pausedMs) / 3600000);

  let effectiveIntervalHours = Math.max(1, chore.interval_hours || 24);
  let nextDueAt = null;

  const sType = chore.schedule_type || 'interval';
  if (sType === 'weekdays' || sType === 'monthly_nth') {
    const nextDueEndMs = computeNextScheduledDueEndMs(chore, lastMs);
    if (nextDueEndMs) {
      effectiveIntervalHours = Math.max(12, (nextDueEndMs - lastMs) / 3600000);
      nextDueAt = new Date(nextDueEndMs).toISOString();
    }
  } else {
    nextDueAt = new Date(lastMs + effectiveIntervalHours * 3600000).toISOString();
  }

  const rawHp = Math.max(0, Math.min(100, Math.round(100 * (1 - elapsedHours / effectiveIntervalHours))));

  let status = 'healthy';
  if (rawHp <= 25) status = 'critical';
  else if (rawHp <= 60) status = 'warning';

  return {
    hp: rawHp,
    status,
    hours_elapsed: Number(elapsedHours.toFixed(1)),
    effective_interval_hours: Number(effectiveIntervalHours.toFixed(1)),
    rescue_bonus: rawHp <= 25,
    paused: activeHolidayNow,
    schedule_label: scheduleLabel,
    next_due_at: nextDueAt,
  };
}

// Modest streak bonus (+3% per day, max +25% — keeps chores rewarding without inflating economy)
function getStreakMultiplier(streakDays) {
  const bonus = Math.min(0.25, Math.max(0, (streakDays - 1) * 0.03));
  return Number((1 + bonus).toFixed(2));
}

function todayIsoDate() {
  return new Date().toISOString().slice(0, 10);
}

function yesterdayIsoDate() {
  return new Date(Date.now() - 86400000).toISOString().slice(0, 10);
}

function expandDateRange(startDate, endDate, maxDays = 180) {
  const out = [];
  if (!startDate || !endDate) return out;
  const s = new Date(`${String(startDate).slice(0, 10)}T00:00:00Z`);
  const e = new Date(`${String(endDate).slice(0, 10)}T00:00:00Z`);
  if (Number.isNaN(s.getTime()) || Number.isNaN(e.getTime()) || e < s) return out;
  const cursor = new Date(s.getTime());
  let count = 0;
  while (cursor <= e && count < maxDays) {
    out.push(cursor.toISOString().slice(0, 10));
    cursor.setUTCDate(cursor.getUTCDate() + 1);
    count++;
  }
  return out;
}

function getAllHolidays(db) {
  return db.prepare(`
    SELECT h.*, u.name AS user_name, u.avatar AS user_avatar, c.name AS created_by_name
    FROM holidays h
    LEFT JOIN users u ON u.id = h.user_id
    LEFT JOIN users c ON c.id = h.created_by
    ORDER BY h.start_date ASC, h.id ASC
  `).all();
}

function getHouseholdHolidays(db) {
  return db.prepare(`
    SELECT * FROM holidays WHERE scope = 'household' ORDER BY start_date ASC
  `).all();
}

function getActiveHolidayForUser(db, userId, todayStr = todayIsoDate()) {
  return db.prepare(`
    SELECT * FROM holidays
    WHERE start_date <= ? AND end_date >= ?
      AND (scope = 'household' OR (scope = 'user' AND user_id = ?))
    ORDER BY (scope = 'household') DESC, end_date DESC
    LIMIT 1
  `).get(todayStr, todayStr, userId) || null;
}

function getUserProtectedDates(db, userId) {
  const set = new Set();
  const rows = db.prepare(`
    SELECT DISTINCT scheduled_date
    FROM reward_redemptions
    WHERE user_id = ?
      AND protects_streak = 1
      AND status != 'refunded'
      AND scheduled_date IS NOT NULL
      AND scheduled_date != ''
  `).all(userId);
  for (const r of rows) set.add(String(r.scheduled_date).slice(0, 10));

  // Add all Whole-Household & Personal Holiday dates
  const holidays = db.prepare(`
    SELECT start_date, end_date
    FROM holidays
    WHERE scope = 'household' OR (scope = 'user' AND user_id = ?)
  `).all(userId);
  for (const h of holidays) {
    for (const ds of expandDateRange(h.start_date, h.end_date)) set.add(ds);
  }
  return set;
}

function getHouseholdProtectedDates(db) {
  const rows = db.prepare(`
    SELECT r.id, r.user_id, r.reward_title, r.reward_icon, r.scheduled_date, r.status,
           u.name AS user_name, u.avatar AS user_avatar
    FROM reward_redemptions r
    JOIN users u ON u.id = r.user_id
    WHERE r.protects_streak = 1
      AND r.status != 'refunded'
      AND r.scheduled_date IS NOT NULL
      AND r.scheduled_date != ''
  `).all();
  const map = new Map();
  for (const r of rows) {
    const ds = String(r.scheduled_date).slice(0, 10);
    if (!map.has(ds)) map.set(ds, []);
    map.get(ds).push({ ...r, kind: 'day_off' });
  }

  // Add all Whole-Household Holiday dates
  const holidays = getHouseholdHolidays(db);
  for (const h of holidays) {
    for (const ds of expandDateRange(h.start_date, h.end_date)) {
      if (!map.has(ds)) map.set(ds, []);
      map.get(ds).push({
        id: h.id,
        kind: 'holiday',
        reward_title: h.title,
        reward_icon: h.icon || '✈️',
        user_name: `Holiday (${h.title})`,
        user_avatar: h.icon || '✈️',
        start_date: h.start_date,
        end_date: h.end_date,
      });
    }
  }
  return map;
}

// Check whether every calendar day strictly between lastChoreDate and todayStr
// is covered by a No-Chore / Day Off pass or Holiday (max 120 days for long trips)
function isStreakBridgedByPasses(lastChoreDate, protectedDates, todayStr = todayIsoDate()) {
  if (!lastChoreDate) return false;
  if (lastChoreDate >= todayStr) return true;
  const start = new Date(`${lastChoreDate}T00:00:00Z`);
  const end = new Date(`${todayStr}T00:00:00Z`);
  if (Number.isNaN(start.getTime()) || Number.isNaN(end.getTime())) return false;
  const diffDays = Math.round((end.getTime() - start.getTime()) / 86400000);
  if (diffDays <= 1) return true; // today or yesterday — naturally alive
  if (diffDays > 120) return false;

  const cursor = new Date(start.getTime() + 86400000);
  while (cursor < end) {
    const ds = cursor.toISOString().slice(0, 10);
    if (!protectedDates || !protectedDates.has(ds)) return false;
    cursor.setUTCDate(cursor.getUTCDate() + 1);
  }
  return true;
}

function computeStreakState(user, protectedDates, todayStr = todayIsoDate()) {
  const lastDate = user.last_chore_date || '';
  const dayOffToday = Boolean(protectedDates && protectedDates.has(todayStr));
  const alive = isStreakBridgedByPasses(lastDate, protectedDates, todayStr);
  const yesterday = new Date(new Date(`${todayStr}T00:00:00Z`).getTime() - 86400000).toISOString().slice(0, 10);
  const bridgedByPastPass = alive && lastDate && lastDate < yesterday;
  return {
    effective_streak: alive ? (user.streak_days || 0) : 0,
    day_off_active_today: dayOffToday,
    streak_protected: dayOffToday || Boolean(bridgedByPastPass),
  };
}

function computeNextStreakOnActivity(user, protectedDates, todayStr = todayIsoDate()) {
  const lastDate = user.last_chore_date || '';
  if (lastDate === todayStr) return Math.max(1, user.streak_days || 0);
  if (isStreakBridgedByPasses(lastDate, protectedDates, todayStr)) {
    return (user.streak_days || 0) + 1;
  }
  return 1;
}

function formatGbp(pence) {
  const neg = pence < 0 ? '-' : '';
  const abs = Math.abs(pence);
  return `${neg}£${(abs / 100).toLocaleString('en-GB', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
}

module.exports = {
  BAND_ORDER,
  PULL_TIER_PROFILES,
  GRADE_MULTIPLIERS,
  LEVEL_MILESTONES,
  getPacksFromDb,
  getPackById,
  getVolatilitiesFromDb,
  getVolatilityById,
  getMilestonesFromDb,
  xpForLevel,
  getLevelFromXp,
  getLevelPerks,
  getEffectiveBandOdds,
  getPackOddsPreview,
  rollPackCardFromDb,
  getDailySpinSegments,
  rollDailySpin,
  computeHolidayPausedMs,
  advanceSkippingHolidays,
  computeChoreHealth,
  formatChoreScheduleLabel,
  getStreakMultiplier,
  todayIsoDate,
  yesterdayIsoDate,
  expandDateRange,
  getAllHolidays,
  getHouseholdHolidays,
  getActiveHolidayForUser,
  getUserProtectedDates,
  getHouseholdProtectedDates,
  isStreakBridgedByPasses,
  computeStreakState,
  computeNextStreakOnActivity,
  formatGbp,
};
