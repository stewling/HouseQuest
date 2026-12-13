'use strict';

const { db } = require('./db');

// Popular Pokémon TCG sets available on TCGdex API v2 (free public API, no key required)
const POPULAR_SETS = [
  { id: 'sv03.5', name: 'Scarlet & Violet 151', series: 'sv' },
  { id: 'swsh7', name: 'Evolving Skies', series: 'swsh' },
  { id: 'swsh12.5', name: 'Crown Zenith', series: 'swsh' },
  { id: 'base1', name: 'Base Set (1999)', series: 'base' },
  { id: 'sv08', name: 'Surging Sparks', series: 'sv' },
  { id: 'sv08.5', name: 'Prismatic Evolutions', series: 'sv' },
  { id: 'swsh11', name: 'Lost Origin', series: 'swsh' },
  { id: 'neo1', name: 'Neo Genesis', series: 'neo' },
];

const VINTAGE_SERIES = new Set(['base', 'gym', 'neo', 'lc', 'ecard', 'ex', 'pop']);
const MID_ERA_SERIES = new Set(['dp', 'pl', 'hgss', 'col', 'bw', 'xy', 'sm']);

async function fetchJsonWithTimeout(url, timeoutMs = 25000) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const res = await fetch(url, {
      signal: controller.signal,
      headers: { Accept: 'application/json', 'User-Agent': 'HouseQuest/2.0' },
    });
    if (!res.ok) throw new Error(`TCGdex returned HTTP ${res.status} for ${url}`);
    return await res.json();
  } finally {
    clearTimeout(timer);
  }
}

function inferSeriesFromImageOrSet(setId, imageUrl) {
  // https://assets.tcgdex.net/en/{series}/{set}/{localId}
  const m = String(imageUrl || '').match(/assets\.tcgdex\.net\/en\/([^/]+)\//);
  if (m) return m[1];
  const prefix = String(setId || '').replace(/[0-9.].*$/, '');
  return prefix || 'other';
}

function estimateCardFields(card, setMeta, seriesId) {
  const localStr = String(card.localId || '');
  const num = parseInt(localStr, 10);
  const name = String(card.name || '');
  const lower = name.toLowerCase();
  const totalOfficial = setMeta?.officialCount || setMeta?.cardCount || 0;

  const isSecret = !Number.isNaN(num) && totalOfficial > 20 && num > totalOfficial;
  const isGallery = /^(gg|tg|sv|sh|rc|sl)/i.test(localStr);
  const isVintage = VINTAGE_SERIES.has(seriesId);
  const isMidEra = MID_ERA_SERIES.has(seriesId);

  const isUltraIcon =
    /\b(charizard|umbreon|rayquaza|gengar|lugia|mew|pikachu|giratina|espeon|sylveon|mewtwo|blastoise|venusaur|dragonite|ho-oh|latias|latios|eevee)\b/.test(lower);
  const isSpecialMechanic =
    /\b(vmax|vstar|gx|ex|v|lv\.x|prime|legend|break|prism|radiant|shining|gold star|★|mega|m )\b/i.test(name);

  let rarity = 'Common / Uncommon';
  let basePence = 30;

  if (/★|gold star/i.test(name)) {
    rarity = 'Gold Star Grail';
    basePence = 65000;
  } else if (/shining /i.test(name)) {
    rarity = 'Shining Vintage Rare';
    basePence = 28000;
  } else if (isVintage) {
    const vintageScale = seriesId === 'base' || seriesId === 'neo' ? 2.8 : 1.8;
    if (!Number.isNaN(num) && num <= 18) {
      rarity = 'Vintage Rare Holo';
      basePence = Math.round(1600 * vintageScale);
    } else if (!Number.isNaN(num) && num <= 35) {
      rarity = 'Vintage Rare';
      basePence = Math.round(350 * vintageScale);
    } else {
      rarity = 'Vintage Common / Uncommon';
      basePence = Math.round(65 * Math.min(2.5, vintageScale));
    }
  } else if (isSecret) {
    rarity = 'Secret / Special Illustration Rare';
    basePence = isUltraIcon ? 8500 : isSpecialMechanic ? 3200 : 1400;
  } else if (isGallery) {
    rarity = 'Trainer / Galarian Gallery';
    basePence = isUltraIcon ? 3600 : 850;
  } else if (isSpecialMechanic) {
    rarity = isMidEra ? 'Ultra Rare (EX / GX)' : 'Double / Ultra Rare';
    basePence = isUltraIcon ? 1400 : 320;
  } else if (!Number.isNaN(num) && num <= 15) {
    rarity = 'Rare Holo';
    basePence = isUltraIcon ? 420 : 95;
  } else {
    rarity = 'Common / Uncommon';
    basePence = isUltraIcon ? 90 : 25;
  }

  if (isUltraIcon && rarity !== 'Gold Star Grail') {
    basePence = Math.round(basePence * 1.9);
  }

  basePence = Math.max(15, Math.round(basePence / 5) * 5);
  return { rarity, basePence };
}

function importCardsArrayIntoDb(cardsArray, setsById, seriesById) {
  const insertStmt = db.prepare(`
    INSERT OR IGNORE INTO cards_catalog
      (tcgdex_id, name, set_id, set_name, series_id, series_name, local_id, rarity, image_url, base_value_pence, is_curated)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 0)
  `);

  let added = 0;
  let skippedNoImg = 0;

  db.exec('BEGIN');
  try {
    for (const c of cardsArray) {
      if (!c || !c.id || !c.name || !c.image) {
        skippedNoImg++;
        continue;
      }
      const idStr = String(c.id);
      const dashIdx = idStr.lastIndexOf('-');
      const setId = c.set_id || (dashIdx > 0 ? idStr.slice(0, dashIdx) : idStr);
      const localId = String(c.localId || (dashIdx > 0 ? idStr.slice(dashIdx + 1) : '1'));

      const setMeta = setsById.get(setId);
      const seriesId = setMeta?.seriesId || inferSeriesFromImageOrSet(setId, c.image);
      const seriesName = setMeta?.seriesName || seriesById.get(seriesId) || seriesId.toUpperCase();
      const setName = c.set_name || setMeta?.name || setId.toUpperCase();

      const imageUrl =
        String(c.image).endsWith('.webp') || String(c.image).endsWith('.png') || String(c.image).endsWith('.jpg')
          ? String(c.image)
          : `${c.image}/high.webp`;

      const { rarity, basePence } = estimateCardFields({ ...c, localId }, setMeta, seriesId);

      const res = insertStmt.run(
        idStr,
        String(c.name).trim(),
        setId,
        setName,
        seriesId,
        seriesName,
        localId,
        c.rarity || rarity,
        imageUrl,
        c.base_value_pence || basePence
      );
      if (res.changes > 0) added++;
    }
    db.exec('COMMIT');
  } catch (err) {
    db.exec('ROLLBACK');
    throw err;
  }

  return { added, skippedNoImg };
}

// Sync a single expansion directly from TCGdex API v2
async function syncSetFromTcgdex(setId) {
  const safeSetId = String(setId || '').replace(/[^a-zA-Z0-9._-]/g, '');
  if (!safeSetId) throw new Error('Invalid set ID');

  const data = await fetchJsonWithTimeout(
    `https://api.tcgdex.net/v2/en/sets/${encodeURIComponent(safeSetId)}`,
    15000
  );

  const cards = Array.isArray(data.cards) ? data.cards : [];
  const seriesId = data.serie?.id || inferSeriesFromImageOrSet(safeSetId, cards[0]?.image || '');
  const seriesName = data.serie?.name || seriesId.toUpperCase();
  const setName = data.name || safeSetId;

  const setsById = new Map([
    [
      safeSetId,
      {
        id: safeSetId,
        name: setName,
        seriesId,
        seriesName,
        officialCount: data.cardCount?.official || 0,
        cardCount: data.cardCount?.total || cards.length,
      },
    ],
  ]);
  const seriesById = new Map([[seriesId, seriesName]]);

  const enriched = cards.map(c => ({ ...c, set_id: safeSetId, set_name: setName }));
  const { added } = importCardsArrayIntoDb(enriched, setsById, seriesById);

  const totalCatalog = db.prepare('SELECT COUNT(*) AS cnt FROM cards_catalog').get().cnt;
  return {
    set_id: safeSetId,
    set_name: setName,
    cards_in_set: cards.length,
    newly_added: added,
    total_catalog: totalCatalog,
  };
}

// Sync ALL available English Pokémon cards, sets, and eras directly from TCGdex API v2
async function syncAllPokemonCards() {
  const [seriesList, setsList, allCards] = await Promise.all([
    fetchJsonWithTimeout('https://api.tcgdex.net/v2/en/series', 20000).catch(() => []),
    fetchJsonWithTimeout('https://api.tcgdex.net/v2/en/sets', 20000).catch(() => []),
    fetchJsonWithTimeout('https://api.tcgdex.net/v2/en/cards', 35000),
  ]);

  if (!Array.isArray(allCards) || allCards.length === 0) {
    throw new Error('TCGdex API returned an empty card list');
  }

  const seriesById = new Map();
  for (const s of Array.isArray(seriesList) ? seriesList : []) {
    if (s && s.id) seriesById.set(s.id, s.name || s.id.toUpperCase());
  }

  const setsById = new Map();
  for (const s of Array.isArray(setsList) ? setsList : []) {
    if (!s || !s.id) continue;
    const inferredSeries = inferSeriesFromImageOrSet(s.id, s.logo || s.symbol || '');
    setsById.set(s.id, {
      id: s.id,
      name: s.name || s.id.toUpperCase(),
      seriesId: inferredSeries,
      seriesName: seriesById.get(inferredSeries) || '',
      officialCount: s.cardCount?.official || 0,
      cardCount: s.cardCount?.total || 0,
    });
  }

  const res = importCardsArrayIntoDb(allCards, setsById, seriesById);

  const stats = db.prepare(`
    SELECT COUNT(*) AS total_cards, COUNT(DISTINCT set_id) AS total_sets, COUNT(DISTINCT series_id) AS total_series
    FROM cards_catalog
  `).get();

  db.prepare(`INSERT OR REPLACE INTO settings (key, value) VALUES ('last_full_card_sync', ?)`).run(
    new Date().toISOString()
  );

  return {
    newly_added: res.added,
    total_cards: stats.total_cards,
    total_sets: stats.total_sets,
    total_series: stats.total_series,
  };
}

module.exports = {
  POPULAR_SETS,
  syncSetFromTcgdex,
  syncAllPokemonCards,
};
