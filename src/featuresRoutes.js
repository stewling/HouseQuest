'use strict';

// ============================================================================
// HouseQuest Extended Features API Module:
// - Growing House Mascot (Pokémon Partner Evolution)
// - Monthly Pokémon Region Quest Trail (Co-Op Board Game)
// - Daily Spotlight Rescue Mission
// - Vault Card "Trade-Up Forge" (5 cards -> 1 house-edged mystery card)
// - Household Log Cheers
// - Strict Mode Approval Queue + Proof Photos
// - Household Insights & Slipping-Chore Analytics
// - Native PWA Web Push Subscription Management
// ============================================================================

const crypto = require('node:crypto');
const { computeChoreHealth, getHouseholdHolidays, todayIsoDate, formatGbp } = require('./economy');
const { recordPulldexEntry } = require('./extrasRoutes');
const { dispatchWebhookEvent } = require('./webhooks');
const { getOrCreateVapidKeys, broadcastWebPush } = require('./webpush');

const MASCOT_SPECIES = {
  // === POKEMON EGG PARTNER LINES (10) ===
  pikachu: {
    id: 'pikachu',
    category: 'pokemon',
    label: 'Electric Partner',
    accent: '#eab308',
    particles: ['⚡', '✨', '💛', '⭐'],
    cries: ['Pika-pi! ⚡', 'Chaaa~! 💛', 'Spark spark! ✨', 'Pika pika! 😄'],
    stages: [
      { min_xp: 0, name: 'Mystery Egg', icon: '🥚', title: 'Wiggling Egg', dex: null },
      { min_xp: 40, name: 'Pichu', icon: '⚡', title: 'Tiny Spark', dex: 172 },
      { min_xp: 150, name: 'Pikachu', icon: '⚡🐭', title: 'House Spark', dex: 25 },
      { min_xp: 380, name: 'Raichu', icon: '⚡👑', title: 'Thunder Guardian', dex: 26 },
    ],
  },
  charmander: {
    id: 'charmander',
    category: 'pokemon',
    label: 'Flame Partner',
    accent: '#f97316',
    particles: ['🔥', '✨', '🧡', '💥'],
    cries: ['Char-char! 🔥', 'Roaaar! 🧡', 'Warm & cozy! ✨', 'Fired up! 🔥'],
    stages: [
      { min_xp: 0, name: 'Ember Egg', icon: '🥚', title: 'Warm Egg', dex: null },
      { min_xp: 40, name: 'Charmander', icon: '🔥', title: 'Hearth Lizard', dex: 4 },
      { min_xp: 150, name: 'Charmeleon', icon: '🔥🦎', title: 'Blaze Keeper', dex: 5 },
      { min_xp: 380, name: 'Charizard', icon: '🐉🔥', title: 'Sky Flame Guardian', dex: 6 },
    ],
  },
  bulbasaur: {
    id: 'bulbasaur',
    category: 'pokemon',
    label: 'Sprout Partner',
    accent: '#22c55e',
    particles: ['🍃', '🌸', '💚', '✨'],
    cries: ['Bulba-saur! 🌱', 'Saur~! 💚', 'Fresh & clean! 🌿', 'Bloom! 🌸'],
    stages: [
      { min_xp: 0, name: 'Meadow Egg', icon: '🥚', title: 'Leafy Egg', dex: null },
      { min_xp: 40, name: 'Bulbasaur', icon: '🌱', title: 'Garden Sprout', dex: 1 },
      { min_xp: 150, name: 'Ivysaur', icon: '🌿', title: 'Bloom Keeper', dex: 2 },
      { min_xp: 380, name: 'Venusaur', icon: '🌺🌿', title: 'Verdant Guardian', dex: 3 },
    ],
  },
  squirtle: {
    id: 'squirtle',
    category: 'pokemon',
    label: 'Tide Partner',
    accent: '#38bdf8',
    particles: ['💧', '🫧', '💙', '✨'],
    cries: ['Squirtle! 💧', 'Splash~! 🫧', 'Squeaky clean! ✨', 'Bubble pop! 💙'],
    stages: [
      { min_xp: 0, name: 'Bubble Egg', icon: '🥚', title: 'Cool Egg', dex: null },
      { min_xp: 40, name: 'Squirtle', icon: '💧🐢', title: 'Bubble Cadet', dex: 7 },
      { min_xp: 150, name: 'Wartortle', icon: '🌊🐢', title: 'Wave Sweeper', dex: 8 },
      { min_xp: 380, name: 'Blastoise', icon: '🛡️🌊', title: 'Hydro Guardian', dex: 9 },
    ],
  },
  eevee: {
    id: 'eevee',
    category: 'pokemon',
    label: 'Starlight Partner',
    accent: '#a855f7',
    particles: ['✨', '🌙', '💜', '🎀'],
    cries: ['Vee-vee! ✨', 'Eeevee~! 💜', 'Starry eyes! 🌙', 'So sparkly! 🎀'],
    stages: [
      { min_xp: 0, name: 'Starlight Egg', icon: '🥚', title: 'Cozy Egg', dex: null },
      { min_xp: 40, name: 'Eevee', icon: '🦊', title: 'Curious Buddy', dex: 133 },
      { min_xp: 150, name: 'Umbreon', icon: '🌙🦊', title: 'Moonlit Keeper', dex: 197 },
      { min_xp: 380, name: 'Sylveon', icon: '✨🎀', title: 'Radiant Guardian', dex: 700 },
    ],
  },
  gastly: {
    id: 'gastly',
    category: 'pokemon',
    label: 'Shadow Partner',
    accent: '#8b5cf6',
    particles: ['👻', '💜', '✨', '🌙'],
    cries: ['Geng-geng! 👻', 'Heehee~! 💜', 'Boo! ✨', 'Spooky tidy! 🌙'],
    stages: [
      { min_xp: 0, name: 'Spooky Egg', icon: '🥚', title: 'Misty Egg', dex: null },
      { min_xp: 40, name: 'Gastly', icon: '👻', title: 'Playful Wisp', dex: 92 },
      { min_xp: 150, name: 'Haunter', icon: '👻💜', title: 'Midnight Helper', dex: 93 },
      { min_xp: 380, name: 'Gengar', icon: '😈👻', title: 'Shadow Guardian', dex: 94 },
    ],
  },
  dratini: {
    id: 'dratini',
    category: 'pokemon',
    label: 'Dragon Partner',
    accent: '#60a5fa',
    particles: ['🐉', '✨', '💙', '⭐'],
    cries: ['Dratini~! 💙', 'Soar high! ✨', 'Roar-happy! 🐉', 'Dragon pride! ⭐'],
    stages: [
      { min_xp: 0, name: 'Mystic Egg', icon: '🥚', title: 'Shimmering Egg', dex: null },
      { min_xp: 40, name: 'Dratini', icon: '🐉', title: 'River Wyrm', dex: 147 },
      { min_xp: 150, name: 'Dragonair', icon: '✨🐉', title: 'Sky Serpent', dex: 148 },
      { min_xp: 380, name: 'Dragonite', icon: '👑🐉', title: 'Cloud Guardian', dex: 149 },
    ],
  },
  togepi: {
    id: 'togepi',
    category: 'pokemon',
    label: 'Joy Partner',
    accent: '#f472b6',
    particles: ['🎀', '✨', '💖', '🌸'],
    cries: ['Toge-priii! 💖', 'Prii-prii! 🌸', 'Pure joy! ✨', 'Lucky charm! 🎀'],
    stages: [
      { min_xp: 0, name: 'Spotted Egg', icon: '🥚', title: 'Cheerful Egg', dex: null },
      { min_xp: 40, name: 'Togepi', icon: '🐣', title: 'Joy Hatchling', dex: 175 },
      { min_xp: 150, name: 'Togetic', icon: '🕊️✨', title: 'Happiness Keeper', dex: 176 },
      { min_xp: 380, name: 'Togekiss', icon: '💖🕊️', title: 'Jubilee Guardian', dex: 468 },
    ],
  },
  ralts: {
    id: 'ralts',
    category: 'pokemon',
    label: 'Psychic Partner',
    accent: '#34d399',
    particles: ['🔮', '✨', '💚', '💫'],
    cries: ['Ralts~! 💚', 'Peaceful vibes! ✨', 'Harmony! 💫', 'Radiant! 🔮'],
    stages: [
      { min_xp: 0, name: 'Dream Egg', icon: '🥚', title: 'Serene Egg', dex: null },
      { min_xp: 40, name: 'Ralts', icon: '💚', title: 'Empathy Sprite', dex: 280 },
      { min_xp: 150, name: 'Kirlia', icon: '💫💚', title: 'Graceful Keeper', dex: 281 },
      { min_xp: 380, name: 'Gardevoir', icon: '✨🔮', title: 'Astral Guardian', dex: 282 },
    ],
  },
  piplup: {
    id: 'piplup',
    category: 'pokemon',
    label: 'Frost Partner',
    accent: '#0ea5e9',
    particles: ['❄️', '💧', '💙', '✨'],
    cries: ['Pip-lup! 🐧', 'Chilly fresh! ❄️', 'Waddle proud! 💙', 'Sparkling ice! ✨'],
    stages: [
      { min_xp: 0, name: 'Glacier Egg', icon: '🥚', title: 'Frosty Egg', dex: null },
      { min_xp: 40, name: 'Piplup', icon: '🐧', title: 'Proud Chick', dex: 393 },
      { min_xp: 150, name: 'Prinplup', icon: '🐧💧', title: 'Tide Captain', dex: 394 },
      { min_xp: 380, name: 'Empoleon', icon: '👑🐧', title: 'Emperor Guardian', dex: 395 },
    ],
  },

  // === ORIGINAL TAMAGOTCHI-STYLE VIRTUAL PET LINES (5 — NON-POKEMON!) ===
  pet_tama: {
    id: 'pet_tama',
    category: 'pet',
    label: 'Tama Blob Pet',
    accent: '#38bdf8',
    particles: ['🎵', '✨', '💙', '⭐'],
    cries: ['Bloop-beep! 🎵', 'Pichi-pi! ✨', 'Bouncy happy! 💙', 'Yay yay! ⭐'],
    stages: [
      { min_xp: 0, name: 'Pixel Egg', icon: '🥚', title: 'Retro Pet Egg', dex: null, pet_sprite: null },
      { min_xp: 40, name: 'Bloop', icon: '🫧', title: 'Bouncy Baby', dex: null, pet_sprite: 'tama_1' },
      { min_xp: 150, name: 'Pipchi', icon: '🐾', title: 'Playful Tama', dex: null, pet_sprite: 'tama_2' },
      { min_xp: 380, name: 'Lumitchi', icon: '🌟', title: 'Starlight Tama', dex: null, pet_sprite: 'tama_3' },
    ],
  },
  pet_cat: {
    id: 'pet_cat',
    category: 'pet',
    label: 'Mochi Cat Pet',
    accent: '#f472b6',
    particles: ['🐾', '💖', '🐟', '✨'],
    cries: ['Mew~! 💖', 'Purrrrr! 🐾', 'Cozy nap time! ✨', 'Meow meow! 🐟'],
    stages: [
      { min_xp: 0, name: 'Cozy Egg', icon: '🥚', title: 'Warm Nest Egg', dex: null, pet_sprite: null },
      { min_xp: 40, name: 'Bean Kit', icon: '🐱', title: 'Tiny Kitten', dex: null, pet_sprite: 'cat_1' },
      { min_xp: 150, name: 'Mochi Tabby', icon: '🐈', title: 'Bell-Collar Cat', dex: null, pet_sprite: 'cat_2' },
      { min_xp: 380, name: 'Royal Neko', icon: '👑🐱', title: 'Crown House Cat', dex: null, pet_sprite: 'cat_3' },
    ],
  },
  pet_dog: {
    id: 'pet_dog',
    category: 'pet',
    label: 'Biscuit Pup Pet',
    accent: '#f59e0b',
    particles: ['🦴', '🐾', '💛', '✨'],
    cries: ['Arf arf! 🦴', 'Wag wag! 💛', 'Good boy energy! ✨', 'Woof! 🐾'],
    stages: [
      { min_xp: 0, name: 'Speckled Egg', icon: '🥚', title: 'Wiggly Egg', dex: null, pet_sprite: null },
      { min_xp: 40, name: 'Puddle Pup', icon: '🐶', title: 'Floppy Puppy', dex: null, pet_sprite: 'dog_1' },
      { min_xp: 150, name: 'Biscuit Corgi', icon: '🐕', title: 'Bandana Buddy', dex: null, pet_sprite: 'dog_2' },
      { min_xp: 380, name: 'Captain Hound', icon: '🦸🐶', title: 'Hero House Hound', dex: null, pet_sprite: 'dog_3' },
    ],
  },
  pet_dragon: {
    id: 'pet_dragon',
    category: 'pet',
    label: 'Pocket Dragon Pet',
    accent: '#10b981',
    particles: ['🔥', '💎', '💚', '✨'],
    cries: ['Rawr~! 💚', 'Tiny flame! 🔥', 'Shiny hoard! 💎', 'Flap flap! ✨'],
    stages: [
      { min_xp: 0, name: 'Scaled Egg', icon: '🥚', title: 'Emerald Egg', dex: null, pet_sprite: null },
      { min_xp: 40, name: 'Hatchling', icon: '🦎', title: 'Little Wyrm', dex: null, pet_sprite: 'dragon_1' },
      { min_xp: 150, name: 'Winged Drake', icon: '🐲', title: 'Hearth Drake', dex: null, pet_sprite: 'dragon_2' },
      { min_xp: 380, name: 'Star Dragon', icon: '👑🐲', title: 'Jade Sky Guardian', dex: null, pet_sprite: 'dragon_3' },
    ],
  },
  pet_owl: {
    id: 'pet_owl',
    category: 'pet',
    label: 'Cottage Owl Pet',
    accent: '#c084fc',
    particles: ['🌙', '✨', '🪶', '💜'],
    cries: ['Hoo-hoo! 🌙', 'Fluff puff! 🪶', 'Wise & tidy! ✨', 'To-whit! 💜'],
    stages: [
      { min_xp: 0, name: 'Acorn Egg', icon: '🥚', title: 'Woodland Egg', dex: null, pet_sprite: null },
      { min_xp: 40, name: 'Flufflet', icon: '🐣', title: 'Snowy Owlet', dex: null, pet_sprite: 'owl_1' },
      { min_xp: 150, name: 'Bramble Owl', icon: '🦉', title: 'Cozy Scarf Owl', dex: null, pet_sprite: 'owl_2' },
      { min_xp: 380, name: 'Astral Owl', icon: '🧙🦉', title: 'Starry Sage Owl', dex: null, pet_sprite: 'owl_3' },
    ],
  },
};

const TRAIL_REGIONS = [
  { id: 'kanto', name: 'Kanto Indigo Trail', icon: '🏔️', accent: '#ef4444' },
  { id: 'johto', name: 'Johto Silver Path', icon: '🌸', accent: '#f59e0b' },
  { id: 'hoenn', name: 'Hoenn Emerald Coast', icon: '🏝️', accent: '#10b981' },
  { id: 'sinnoh', name: 'Sinnoh Mt. Coronet', icon: '❄️', accent: '#38bdf8' },
];

function getSetting(db, key, def = '') {
  const row = db.prepare('SELECT value FROM settings WHERE key = ?').get(key);
  return row ? row.value : def;
}

function setSetting(db, key, val) {
  db.prepare('INSERT OR REPLACE INTO settings (key, value) VALUES (?, ?)').run(key, String(val));
}

function getMascotState(db, houseAvgHealth = 80) {
  const speciesKey = MASCOT_SPECIES[getSetting(db, 'mascot_species', 'pikachu')] ? getSetting(db, 'mascot_species', 'pikachu') : 'pikachu';
  const species = MASCOT_SPECIES[speciesKey];
  const name = getSetting(db, 'mascot_name', 'Sparky') || 'Sparky';
  const xp = Math.max(0, Number(getSetting(db, 'mascot_xp', '0')) || 0);

  let stageIdx = 0;
  for (let i = 0; i < species.stages.length; i++) {
    if (xp >= species.stages[i].min_xp) stageIdx = i;
  }
  const currentStage = species.stages[stageIdx];
  const nextStage = species.stages[stageIdx + 1] || null;
  const pctToNext = nextStage
    ? Math.max(0, Math.min(100, Math.round(((xp - currentStage.min_xp) / Math.max(1, nextStage.min_xp - currentStage.min_xp)) * 100)))
    : 100;

  let mood = { label: 'Ecstatic', icon: '🤩', quote: 'The house sparkles! Ready to evolve!', tone: 'healthy' };
  if (houseAvgHealth < 40) {
    mood = { label: 'Grumpy', icon: '😴', quote: 'Chores are piling up… rescue a room to cheer me up!', tone: 'critical' };
  } else if (houseAvgHealth < 65) {
    mood = { label: 'Sleepy', icon: '🥱', quote: 'A couple chores are due soon — let’s knock them out!', tone: 'warning' };
  } else if (houseAvgHealth < 85) {
    mood = { label: 'Happy', icon: '😊', quote: 'Looking tidy! Keep the streak rolling!', tone: 'healthy' };
  }

  return {
    species: speciesKey,
    category: species.category || 'pokemon',
    species_label: species.label,
    accent: species.accent,
    particles: species.particles || ['✨', '⭐', '❤️'],
    cries: species.cries || ['Happy! ✨'],
    name,
    xp,
    stage_index: stageIdx,
    stage_name: currentStage.name,
    stage_icon: currentStage.icon,
    stage_title: currentStage.title,
    stage_dex: currentStage.dex ?? null,
    stage_pet_sprite: currentStage.pet_sprite || null,
    stages: species.stages,
    next_stage: nextStage,
    pct_to_next: pctToNext,
    mood,
    all_species: Object.values(MASCOT_SPECIES).map(s => ({
      id: s.id,
      category: s.category || 'pokemon',
      label: s.label,
      accent: s.accent,
      stages: s.stages,
    })),
  };
}

const TRAIL_LAP_SPACES = 24;
const TRAIL_STARS_PER_ROLL = 3;
const TRAIL_MAX_ROLLS_PER_DAY = 2;
const TRAIL_DIE_MAX = 3;

function buildTrailTiles(totalSpaces = TRAIL_LAP_SPACES, lapNumber = 1) {
  const offset = Math.max(0, lapNumber - 1) * totalSpaces;
  const tiles = [];
  for (let i = 1; i <= totalSpaces; i++) {
    const stepNum = offset + i;
    if (i === totalSpaces) {
      tiles.push({
        slot: i,
        space: stepNum,
        type: 'finish',
        icon: '🏆',
        amount_pence: 100,
        label: `Lap ${lapNumber} Finish! +£1.00 each & keep rolling into Lap ${lapNumber + 1}!`,
      });
    } else if (i === 6 || i === 18) {
      tiles.push({
        slot: i,
        space: stepNum,
        type: 'pack',
        icon: '🎴',
        amount_pence: 80,
        label: 'Bonus 80p Starter Pack for everyone',
      });
    } else if (i === 4 || i === 10 || i === 15 || i === 22) {
      tiles.push({
        slot: i,
        space: stepNum,
        type: 'coins',
        amount_pence: 20,
        icon: '🪙',
        label: 'Treasure Chest (+£0.20 each)',
      });
    } else if (i === 8 || i === 16) {
      tiles.push({
        slot: i,
        space: stepNum,
        type: 'boost',
        spaces: 1,
        icon: '⚡',
        label: 'Tailwind! Bonus +1 step',
      });
    } else if (i === 12) {
      tiles.push({
        slot: i,
        space: stepNum,
        type: 'coins',
        amount_pence: 35,
        icon: '💎',
        label: 'Gym Badge Cache (+£0.35 each)',
      });
    } else {
      tiles.push({
        slot: i,
        space: stepNum,
        type: 'path',
        icon: '🐾',
        label: 'Route Step',
      });
    }
  }
  return tiles;
}

function ensureMonthlyQuestTrail(db) {
  const monthKey = todayIsoDate().slice(0, 7);
  let row = db.prepare('SELECT * FROM quest_trail_months WHERE month_key = ?').get(monthKey);
  if (!row) {
    const [yr, mo] = monthKey.split('-').map(Number);
    const region = TRAIL_REGIONS[((yr * 12) + mo) % TRAIL_REGIONS.length];
    const tiles = buildTrailTiles(TRAIL_LAP_SPACES, 1);
    db.prepare(`
      INSERT INTO quest_trail_months (month_key, theme_id, theme_name, total_spaces, current_space, stars_total, rolls_used, tiles_json, history_json)
      VALUES (?, ?, ?, ?, 0, 0, 0, ?, '[]')
    `).run(monthKey, region.id, region.name, TRAIL_LAP_SPACES, JSON.stringify(tiles));
    row = db.prepare('SELECT * FROM quest_trail_months WHERE month_key = ?').get(monthKey);
  }

  // Smooth migration for mid-month upgrade from older 2-stars/roll rule so users never incur negative roll debt
  let starsTotal = Number(row.stars_total || 0);
  const rollsUsed = Number(row.rolls_used || 0);
  if (rollsUsed * TRAIL_STARS_PER_ROLL > starsTotal) {
    starsTotal = rollsUsed * TRAIL_STARS_PER_ROLL;
    db.prepare('UPDATE quest_trail_months SET stars_total = ? WHERE month_key = ?').run(starsTotal, monthKey);
  }

  const today = todayIsoDate();
  const rollsToday = row.rolls_today_date === today ? Number(row.rolls_today_count || 0) : 0;
  const totalEarnedRolls = Math.floor(starsTotal / TRAIL_STARS_PER_ROLL);
  const rollsBanked = Math.max(0, totalEarnedRolls - rollsUsed);
  const canRollNow = rollsBanked > 0 && rollsToday < TRAIL_MAX_ROLLS_PER_DAY;
  const regionMeta = TRAIL_REGIONS.find(r => r.id === row.theme_id) || TRAIL_REGIONS[0];

  const currentSpace = Math.max(0, Number(row.current_space || 0));
  const lapSize = TRAIL_LAP_SPACES;
  const currentLap = currentSpace === 0 ? 1 : Math.floor((currentSpace - 1) / lapSize) + 1;
  const lapsCompleted = Math.floor(currentSpace / lapSize);
  const tiles = buildTrailTiles(lapSize, currentLap);

  let history = [];
  try { history = JSON.parse(row.history_json || '[]'); } catch {}

  // Monthly high-score / hall of fame across all recorded months
  const allMonths = db.prepare(`
    SELECT month_key, theme_name, current_space
    FROM quest_trail_months
    ORDER BY month_key DESC
  `).all();
  const pastMonths = allMonths
    .filter(m => m.month_key !== monthKey && Number(m.current_space || 0) > 0)
    .map(m => ({
      month_key: m.month_key,
      theme_name: m.theme_name,
      steps: Number(m.current_space || 0),
      laps: Math.floor(Number(m.current_space || 0) / lapSize),
    }));
  const prevBest = pastMonths.reduce((best, m) => (!best || m.steps > best.steps ? m : best), null);
  const bestRecord = (!prevBest || currentSpace >= prevBest.steps)
    ? { month_key: monthKey, theme_name: row.theme_name, steps: currentSpace, laps: lapsCompleted }
    : prevBest;
  const isNewRecord = currentSpace > 0 && Boolean(prevBest) && currentSpace > prevBest.steps;

  return {
    month_key: row.month_key,
    theme_id: row.theme_id,
    theme_name: row.theme_name,
    theme_icon: regionMeta.icon,
    theme_accent: regionMeta.accent,
    endless: true,
    lap_size: lapSize,
    current_lap: currentLap,
    laps_completed: lapsCompleted,
    total_spaces: currentLap * lapSize,
    current_space: currentSpace,
    stars_total: starsTotal,
    stars_per_roll: TRAIL_STARS_PER_ROLL,
    stars_to_next_roll: TRAIL_STARS_PER_ROLL - (starsTotal % TRAIL_STARS_PER_ROLL),
    die_max: TRAIL_DIE_MAX,
    rolls_used: rollsUsed,
    rolls_banked: rollsBanked,
    rolls_today: rollsToday,
    max_rolls_per_day: TRAIL_MAX_ROLLS_PER_DAY,
    can_roll_now: canRollNow,
    completed_at: null,
    best_record: bestRecord,
    prev_best_steps: prevBest ? prevBest.steps : 0,
    is_new_record: isNewRecord,
    past_months: pastMonths.slice(0, 6),
    tiles,
    history: history.slice(0, 12),
  };
}

function creditMascotAndTrail(db, stars = 1) {
  try {
    const curXp = Math.max(0, Number(getSetting(db, 'mascot_xp', '0')) || 0);
    setSetting(db, 'mascot_xp', String(curXp + Math.max(1, stars) * 5));
    const trail = ensureMonthlyQuestTrail(db);
    db.prepare('UPDATE quest_trail_months SET stars_total = stars_total + ? WHERE month_key = ?')
      .run(Math.max(1, stars), trail.month_key);
  } catch {
    // non-fatal
  }
}

function getDailySpotlightChore(db) {
  const today = todayIsoDate();
  try {
    const raw = getSetting(db, 'spotlight_chore_json', '');
    if (raw) {
      const parsed = JSON.parse(raw);
      if (parsed && parsed.date === today && parsed.chore_id) {
        const exists = db.prepare('SELECT id FROM chores WHERE id = ? AND is_active = 1').get(parsed.chore_id);
        if (exists) return parsed;
      }
    }
  } catch {}

  const chores = db.prepare('SELECT * FROM chores WHERE is_active = 1').all();
  if (!chores.length) return null;
  const holidays = getHouseholdHolidays(db);
  const scored = chores.map(c => ({ c, hp: computeChoreHealth(c, Date.now(), holidays).hp }));
  scored.sort((a, b) => a.hp - b.hp || a.c.id - b.c.id);
  const pool = scored.slice(0, Math.min(4, scored.length));
  const seed = Number(today.replace(/-/g, '')) || 1;
  const chosen = pool[seed % pool.length].c;
  const obj = { date: today, chore_id: chosen.id, claimed: false, bonus_pence: 25, bonus_xp: 20 };
  setSetting(db, 'spotlight_chore_json', JSON.stringify(obj));
  return obj;
}

function markSpotlightClaimed(db) {
  const cur = getDailySpotlightChore(db);
  if (!cur || cur.claimed) return false;
  cur.claimed = true;
  setSetting(db, 'spotlight_chore_json', JSON.stringify(cur));
  return true;
}

function rollForgeMultiplier() {
  // House-edged Trade-Up Forge (~68% expected value, exciting rare big upgrades!)
  const r = crypto.randomInt(0, 10000) / 100; // 0.00 - 99.99
  if (r < 55) return { tier: 'Small Forge', band: 'floor', mult: 0.30 + (crypto.randomInt(0, 26) / 100), slabRoll: 0 };
  if (r < 82) return { tier: 'Steady Forge', band: 'sub_break', mult: 0.65 + (crypto.randomInt(0, 31) / 100), slabRoll: 0.04 };
  if (r < 94) return { tier: 'Upgrade Hit!', band: 'hit', mult: 1.15 + (crypto.randomInt(0, 51) / 100), slabRoll: 0.14 };
  if (r < 99) return { tier: 'Super Forge!!', band: 'big_hit', mult: 1.80 + (crypto.randomInt(0, 81) / 100), slabRoll: 0.30 };
  return { tier: 'MYTHIC FORGE!!!', band: 'chase', mult: 3.00 + (crypto.randomInt(0, 151) / 100), slabRoll: 0.55 };
}

function pickCatalogCardNearValue(db, targetPence) {
  const minVal = Math.max(10, Math.round(targetPence * 0.7));
  const maxVal = Math.max(minVal + 50, Math.round(targetPence * 1.4));
  let candidates = db.prepare(`
    SELECT * FROM cards_catalog
    WHERE base_value_pence BETWEEN ? AND ?
    ORDER BY RANDOM()
    LIMIT 12
  `).all(minVal, maxVal);
  if (!candidates.length) {
    candidates = db.prepare(`
      SELECT * FROM cards_catalog
      ORDER BY ABS(base_value_pence - ?) ASC
      LIMIT 12
    `).all(targetPence);
  }
  if (!candidates.length) return null;
  return candidates[crypto.randomInt(0, candidates.length)];
}

async function handleFeaturesApi(req, res, urlObj, ctx) {
  const { db, authUser, isAdmin, isShared, json, readJsonBody, logActivity, performChoreCompletion } = ctx;
  const { pathname } = urlObj;
  const method = req.method;

  // ==========================================================================
  // 1. GROWING HOUSE MASCOT
  // ==========================================================================
  if (method === 'GET' && pathname === '/api/mascot') {
    const chores = db.prepare('SELECT * FROM chores WHERE is_active = 1').all();
    const holidays = getHouseholdHolidays(db);
    const avgHp = chores.length
      ? Math.round(chores.reduce((acc, c) => acc + computeChoreHealth(c, Date.now(), holidays).hp, 0) / chores.length)
      : 100;
    return json(res, 200, getMascotState(db, avgHp));
  }

  if (method === 'PATCH' && pathname === '/api/admin/mascot') {
    if (!isAdmin) return json(res, 403, { error: 'Admin only' });
    const body = await readJsonBody(req);
    if (body.species && MASCOT_SPECIES[body.species]) {
      setSetting(db, 'mascot_species', body.species);
    }
    if (body.name !== undefined) {
      const cleanName = String(body.name || '').trim().slice(0, 28);
      if (cleanName) setSetting(db, 'mascot_name', cleanName);
    }
    return json(res, 200, { ok: true, mascot: getMascotState(db, 85) });
  }

  if (method === 'POST' && pathname === '/api/mascot/pet') {
    const m = getMascotState(db, 90);
    const responses = [
      `${m.name} (${m.stage_name}) happily perks up!`,
      `${m.name} does a joyful spin! Complete a chore to feed +5 XP!`,
      `${m.name} cheers the household on!`,
    ];
    return json(res, 200, { ok: true, message: responses[crypto.randomInt(0, responses.length)], mascot: m });
  }

  // ==========================================================================
  // 2. MONTHLY POKEMON REGION QUEST TRAIL
  // ==========================================================================
  if (method === 'GET' && pathname === '/api/trail') {
    return json(res, 200, ensureMonthlyQuestTrail(db));
  }

  if (method === 'POST' && pathname === '/api/trail/roll') {
    if (isShared) return json(res, 403, { error: 'Sign in with a personal account to roll the Quest Trail die!' });
    const trail = ensureMonthlyQuestTrail(db);
    if (trail.rolls_banked <= 0) return json(res, 400, { error: `No step rolls banked yet! Complete ${trail.stars_to_next_roll} more chore(s)/quest(s) to earn a roll.` });
    if (trail.rolls_today >= trail.max_rolls_per_day) return json(res, 400, { error: `Daily trail limit reached (${trail.max_rolls_per_day} rolls/day). Come back tomorrow!` });

    const die = crypto.randomInt(1, TRAIL_DIE_MAX + 1);
    const prevSpace = trail.current_space;
    let nextSpace = prevSpace + die;
    const lapSize = TRAIL_LAP_SPACES;

    const getTileAtStep = (stepNum) => {
      const lap = Math.floor((stepNum - 1) / lapSize) + 1;
      const lapTiles = buildTrailTiles(lapSize, lap);
      return lapTiles.find(t => t.space === stepNum) || { slot: ((stepNum - 1) % lapSize) + 1, space: stepNum, type: 'path', icon: '🐾', label: 'Route Step' };
    };

    let landedTile = getTileAtStep(nextSpace);
    const rewardsLog = [];

    // Apply tailwind boost once
    if (landedTile.type === 'boost') {
      const boostBy = landedTile.spaces || 1;
      rewardsLog.push(`⚡ Tailwind Boost +${boostBy} step!`);
      nextSpace += boostBy;
      landedTile = getTileAtStep(nextSpace);
    }

    const members = db.prepare(`SELECT * FROM users WHERE role != 'household'`).all();
    const prevLaps = Math.floor(prevSpace / lapSize);
    const nextLaps = Math.floor(nextSpace / lapSize);

    // Award Lap Finish bonus whenever crossing or landing on a multiple of 24
    if (nextLaps > prevLaps) {
      const lapBonusPence = 100;
      for (const u of members) {
        db.prepare('UPDATE users SET coins_pence = coins_pence + ? WHERE id = ?').run(lapBonusPence, u.id);
      }
      rewardsLog.push(`🏆 Lap ${nextLaps} Complete! Every member earned +${formatGbp(lapBonusPence)}!`);
    }

    // Award landed tile bonus (skip 'finish' since the Lap Finish check above already granted it)
    if (landedTile.type === 'coins') {
      const amt = Number(landedTile.amount_pence) || 20;
      for (const u of members) {
        db.prepare('UPDATE users SET coins_pence = coins_pence + ? WHERE id = ?').run(amt, u.id);
      }
      rewardsLog.push(`🪙 Every household member got +${formatGbp(amt)}!`);
    } else if (landedTile.type === 'pack') {
      const packsOn = getSetting(db, 'pack_arena_enabled', '1') !== '0';
      for (const u of members) {
        db.prepare('UPDATE users SET coins_pence = coins_pence + 80 WHERE id = ?').run(u.id);
      }
      rewardsLog.push(
        packsOn
          ? `🎴 Every household member earned a £0.80 Starter Pack Voucher!`
          : `🪙 Every household member earned a £0.80 Bonus Coin Chest!`
      );
    }

    const newLap = Math.floor((nextSpace - 1) / lapSize) + 1;
    const today = todayIsoDate();
    const nextRollsToday = trail.rolls_today + 1;
    const historyEntry = {
      at: new Date().toISOString(),
      by: authUser.name,
      avatar: authUser.avatar,
      die,
      space: nextSpace,
      lap: newLap,
      tile_icon: landedTile.icon,
      tile_label: landedTile.label,
      reward_summary: rewardsLog.join(' ') || `Advanced to Step ${nextSpace} (Lap ${newLap})`,
    };
    const nextHistory = [historyEntry, ...(trail.history || [])].slice(0, 25);

    db.prepare(`
      UPDATE quest_trail_months
      SET current_space = ?,
          rolls_used = rolls_used + 1,
          rolls_today_date = ?,
          rolls_today_count = ?,
          history_json = ?,
          completed_at = NULL
      WHERE month_key = ?
    `).run(nextSpace, today, nextRollsToday, JSON.stringify(nextHistory), trail.month_key);

    logActivity(
      authUser.id,
      'trail',
      `${authUser.name} rolled a ${die} on ${trail.theme_name} (Step ${nextSpace} • Lap ${newLap})${rewardsLog.length ? ` — ${rewardsLog.join(' ')}` : ''}`,
      0,
      { die, space: nextSpace, lap: newLap, theme: trail.theme_name }
    );

    return json(res, 200, {
      ok: true,
      die,
      space: nextSpace,
      lap: newLap,
      landed_tile: landedTile,
      rewards_summary: rewardsLog,
      trail: ensureMonthlyQuestTrail(db),
    });
  }

  // ==========================================================================
  // 3. VAULT CARD "TRADE-UP FORGE" (5 cards -> 1 house-edged card)
  // ==========================================================================
  if (method === 'POST' && pathname === '/api/vault/forge') {
    if (getSetting(db, 'pack_arena_enabled', '1') === '0') {
      return json(res, 403, { error: 'Pack Arena & Card Vault are disabled for this household' });
    }
    if (isShared) return json(res, 403, { error: 'Sign in with a personal account to use the Vault Trade-Up Forge!' });
    const body = await readJsonBody(req);
    const ids = [...new Set((Array.isArray(body.vault_card_ids) ? body.vault_card_ids : []).map(Number).filter(Boolean))];
    if (ids.length !== 5) {
      return json(res, 400, { error: 'Select exactly 5 unlocked cards from your Vault to forge!' });
    }

    const placeholders = ids.map(() => '?').join(',');
    const cards = db.prepare(`
      SELECT * FROM vault_cards
      WHERE user_id = ? AND is_sold = 0 AND is_locked = 0 AND id IN (${placeholders})
    `).all(authUser.id, ...ids);

    if (cards.length !== 5) {
      return json(res, 400, { error: 'All 5 cards must belong to you, be unsold, and be unlocked.' });
    }

    const totalInputPence = cards.reduce((acc, c) => acc + Math.max(10, Number(c.market_value_pence) || 10), 0);
    const roll = rollForgeMultiplier();
    const targetPence = Math.max(15, Math.round(totalInputPence * roll.mult));
    const picked = pickCatalogCardNearValue(db, targetPence);
    if (!picked) return json(res, 500, { error: 'Card catalog is empty — sync cards in Admin Studio first.' });

    // Grade chance on big forges
    let grade = 'RAW';
    if (roll.slabRoll > 0 && crypto.randomInt(0, 100) < Math.round(roll.slabRoll * 100)) {
      grade = crypto.randomInt(0, 100) < 25 ? 'PSA 10' : 'PSA 9';
    }
    const finalValuePence = Math.max(15, targetPence);
    const buybackPence = Math.max(10, Math.round(finalValuePence * 0.80));

    let insertedId = null;
    db.exec('BEGIN');
    try {
      db.prepare(`DELETE FROM vault_cards WHERE user_id = ? AND id IN (${placeholders})`).run(authUser.id, ...ids);
      const ins = db.prepare(`
        INSERT INTO vault_cards (
          user_id, catalog_id, card_name, set_name, rarity, image_url,
          grade, band, market_value_pence, pack_id, pack_cost_pence, is_sold, is_locked
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 'trade-up-forge', ?, 0, 0)
      `).run(
        authUser.id,
        picked.id,
        picked.name,
        picked.set_name || '',
        picked.rarity || 'Rare',
        picked.image_url || '',
        grade,
        roll.band,
        finalValuePence,
        totalInputPence
      );
      insertedId = Number(ins.lastInsertRowid);
      recordPulldexEntry(db, authUser.id, picked.id, grade, finalValuePence);
      db.exec('COMMIT');
    } catch (err) {
      db.exec('ROLLBACK');
      return json(res, 500, { error: `Forge failed: ${err.message}` });
    }

    const forgedCard = db.prepare('SELECT * FROM vault_cards WHERE id = ?').get(insertedId);
    forgedCard.sell_value_pence = buybackPence;
    logActivity(
      authUser.id,
      'forge',
      `🔥 ${authUser.name} forged 5 cards (${formatGbp(totalInputPence)}) → ${forgedCard.card_name} (${grade}, ${formatGbp(finalValuePence)}) [${roll.tier}]`,
      0,
      {
        input_pence: totalInputPence,
        output_pence: finalValuePence,
        tier: roll.tier,
        card_name: forgedCard.card_name,
        grade,
      }
    );

    if (roll.band === 'chase' || roll.band === 'big_hit') {
      dispatchWebhookEvent(db, 'big_pull', {
        title: `🔥 ${roll.tier} by ${authUser.name}!`,
        message: `${authUser.avatar || '⚡'} **${authUser.name}** forged 5 cards (${formatGbp(totalInputPence)}) into **${forgedCard.card_name}** (${grade}) worth **${formatGbp(finalValuePence)}**!`,
        color: 0xf97316,
      });
    }

    return json(res, 200, {
      ok: true,
      input_value_pence: totalInputPence,
      forge_tier: roll.tier,
      band: roll.band,
      multiplier: Number(roll.mult.toFixed(2)),
      card: forgedCard,
    });
  }

  // ==========================================================================
  // 4. HOUSEHOLD LOG CHEERS
  // ==========================================================================
  const cheerMatch = pathname.match(/^\/api\/activity\/(\d+)\/cheer$/);
  if (method === 'POST' && cheerMatch) {
    if (isShared) return json(res, 403, { error: 'Sign in with a personal account to send Cheers!' });
    const actId = Number(cheerMatch[1]);
    const act = db.prepare('SELECT a.*, u.name AS owner_name FROM activity_log a JOIN users u ON u.id = a.user_id WHERE a.id = ?').get(actId);
    if (!act) return json(res, 404, { error: 'Activity entry not found' });
    if (act.user_id === authUser.id) return json(res, 400, { error: 'Cheer a teammate’s task instead of your own!' });

    const existing = db.prepare('SELECT id FROM activity_cheers WHERE activity_id = ? AND user_id = ?').get(actId, authUser.id);
    let cheered = false;
    if (existing) {
      db.prepare('DELETE FROM activity_cheers WHERE id = ?').run(existing.id);
      cheered = false;
    } else {
      db.prepare('INSERT INTO activity_cheers (activity_id, user_id) VALUES (?, ?)').run(actId, authUser.id);
      cheered = true;
      // Send gentle push notification to the teammate who earned the cheer
      broadcastWebPush(db, {
        title: `👏 ${authUser.name} cheered your task!`,
        body: act.summary || 'Nice work keeping the house tidy!',
        tag: `housequest-cheer-${actId}`,
        url: '/',
      }, { onlyUserId: act.user_id }).catch(() => {});
    }

    const cnt = db.prepare('SELECT COUNT(*) AS cnt FROM activity_cheers WHERE activity_id = ?').get(actId).cnt;
    return json(res, 200, { ok: true, cheered, count: cnt });
  }

  // ==========================================================================
  // 5. STRICT MODE APPROVAL QUEUE & SETTINGS
  // ==========================================================================
  if (method === 'PATCH' && pathname === '/api/admin/strict-mode') {
    if (!isAdmin) return json(res, 403, { error: 'Admin only' });
    const body = await readJsonBody(req);
    if (typeof body.strict_mode_children === 'boolean') {
      setSetting(db, 'strict_mode_children', body.strict_mode_children ? '1' : '0');
    }
    return json(res, 200, {
      ok: true,
      strict_mode_children: getSetting(db, 'strict_mode_children', '0') === '1',
    });
  }

  if (method === 'GET' && pathname === '/api/approvals') {
    const rows = isAdmin
      ? db.prepare(`
          SELECT s.*, c.title AS chore_title, r.name AS room_name, r.icon AS room_icon,
                 u.name AS user_name, u.avatar AS user_avatar,
                 rev.name AS reviewer_name
          FROM chore_submissions s
          JOIN chores c ON c.id = s.chore_id
          JOIN rooms r ON r.id = c.room_id
          JOIN users u ON u.id = s.user_id
          LEFT JOIN users rev ON rev.id = s.reviewed_by
          ORDER BY (s.status = 'pending') DESC, s.created_at DESC
          LIMIT 40
        `).all()
      : db.prepare(`
          SELECT s.*, c.title AS chore_title, r.name AS room_name, r.icon AS room_icon,
                 u.name AS user_name, u.avatar AS user_avatar,
                 rev.name AS reviewer_name
          FROM chore_submissions s
          JOIN chores c ON c.id = s.chore_id
          JOIN rooms r ON r.id = c.room_id
          JOIN users u ON u.id = s.user_id
          LEFT JOIN users rev ON rev.id = s.reviewed_by
          WHERE s.user_id = ?
          ORDER BY (s.status = 'pending') DESC, s.created_at DESC
          LIMIT 25
        `).all(authUser.id);

    return json(res, 200, {
      strict_mode_children: getSetting(db, 'strict_mode_children', '0') === '1',
      submissions: rows,
    });
  }

  const reviewMatch = pathname.match(/^\/api\/approvals\/(\d+)\/review$/);
  if (method === 'POST' && reviewMatch) {
    if (!isAdmin) return json(res, 403, { error: 'Admin only' });
    const subId = Number(reviewMatch[1]);
    const sub = db.prepare('SELECT * FROM chore_submissions WHERE id = ?').get(subId);
    if (!sub) return json(res, 404, { error: 'Submission not found' });
    if (sub.status !== 'pending') return json(res, 400, { error: 'This submission was already reviewed' });

    const body = await readJsonBody(req);
    const action = body.action === 'approve' ? 'approve' : body.action === 'reject' ? 'reject' : null;
    if (!action) return json(res, 400, { error: 'action must be "approve" or "reject"' });
    const reviewNote = String(body.review_note || '').trim().slice(0, 200);

    if (action === 'reject') {
      db.prepare(`
        UPDATE chore_submissions
        SET status = 'rejected', reviewed_by = ?, reviewed_at = datetime('now'), review_note = ?
        WHERE id = ?
      `).run(authUser.id, reviewNote, subId);
      broadcastWebPush(db, {
        title: '🛡️ Chore Submission Needs Another Look',
        body: reviewNote || 'An admin asked you to check a submitted chore.',
        tag: `housequest-sub-${subId}`,
        url: '/',
      }, { onlyUserId: sub.user_id }).catch(() => {});
      return json(res, 200, { ok: true, status: 'rejected' });
    }

    // Approve -> execute real chore completion on behalf of the submitter!
    const submitter = db.prepare('SELECT * FROM users WHERE id = ?').get(sub.user_id);
    if (!submitter) return json(res, 404, { error: 'Submitting user no longer exists' });
    let splitUserIds = [];
    let splitRatios = [];
    try { splitUserIds = JSON.parse(sub.split_user_ids_json || '[]'); } catch {}
    try { splitRatios = JSON.parse(sub.split_ratios_json || '[]'); } catch {}

    const result = performChoreCompletion(submitter, sub.chore_id, {
      splitUserIds: splitUserIds.length >= 2 ? splitUserIds : null,
      splitRatios: splitRatios.length >= 2 ? splitRatios : null,
      note: sub.note || '',
      bypassApproval: true,
    });
    if (result.status >= 400) return json(res, result.status, result.body);

    db.prepare(`
      UPDATE chore_submissions
      SET status = 'approved', reviewed_by = ?, reviewed_at = datetime('now'), review_note = ?
      WHERE id = ?
    `).run(authUser.id, reviewNote, subId);

    broadcastWebPush(db, {
      title: '✅ Chore Approved!',
      body: `${authUser.name} approved your chore — coins & XP awarded!`,
      tag: `housequest-sub-${subId}`,
      url: '/',
    }, { onlyUserId: sub.user_id }).catch(() => {});

    return json(res, 200, { ok: true, status: 'approved', completion: result.body });
  }

  // ==========================================================================
  // 6. HOUSEHOLD INSIGHTS & SLIPPING-CHORE ANALYTICS
  // ==========================================================================
  if (method === 'GET' && pathname === '/api/insights') {
    const since30d = new Date(Date.now() - 30 * 86400000).toISOString();
    const members = db.prepare(`SELECT id, name, avatar, role, level FROM users WHERE role != 'household' ORDER BY id ASC`).all();

    const perPlayer = members.map(u => {
      const choreStats = db.prepare(`
        SELECT COUNT(*) AS cnt, COALESCE(SUM(delta_pence), 0) AS coins
        FROM activity_log
        WHERE user_id = ? AND type IN ('chore', 'chore_split') AND created_at >= ?
      `).get(u.id, since30d);
      const todoStats = db.prepare(`
        SELECT COUNT(*) AS cnt, COALESCE(SUM(delta_pence), 0) AS coins
        FROM activity_log
        WHERE user_id = ? AND type = 'todo' AND created_at >= ?
      `).get(u.id, since30d);
      return {
        id: u.id,
        name: u.name,
        avatar: u.avatar,
        level: u.level,
        chores_30d: choreStats.cnt || 0,
        todos_30d: todoStats.cnt || 0,
        total_tasks_30d: (choreStats.cnt || 0) + (todoStats.cnt || 0),
        coins_30d: (choreStats.coins || 0) + (todoStats.coins || 0),
      };
    });
    const totalTasks30d = perPlayer.reduce((a, p) => a + p.total_tasks_30d, 0);
    for (const p of perPlayer) {
      p.share_pct = totalTasks30d ? Math.round((p.total_tasks_30d / totalTasks30d) * 100) : 0;
    }

    // Weekday cleaning rhythm (Mon..Sun) over last 30d
    const dayRows = db.prepare(`
      SELECT created_at FROM activity_log
      WHERE type IN ('chore', 'todo') AND created_at >= ?
    `).all(since30d);
    const weekdayCounts = [0, 0, 0, 0, 0, 0, 0]; // Sun..Sat
    for (const r of dayRows) {
      const d = new Date(r.created_at);
      if (!Number.isNaN(d.getTime())) weekdayCounts[d.getUTCDay()] += 1;
    }
    const weekdayOrder = [1, 2, 3, 4, 5, 6, 0];
    const weekdayNames = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
    const weekdayBreakdown = weekdayOrder.map(idx => ({
      day: weekdayNames[idx],
      count: weekdayCounts[idx],
    }));

    // Top slipping / neglected chores (current low HP + rescue count in last 30d)
    const holidays = getHouseholdHolidays(db);
    const allChores = db.prepare(`
      SELECT c.*, r.name AS room_name, r.icon AS room_icon
      FROM chores c JOIN rooms r ON r.id = c.room_id
      WHERE c.is_active = 1
    `).all();
    const choreLogs = db.prepare(`
      SELECT meta_json FROM activity_log
      WHERE type = 'chore' AND created_at >= ?
    `).all(since30d);
    const rescueByChore = {};
    const doneByChore = {};
    for (const l of choreLogs) {
      try {
        const m = JSON.parse(l.meta_json || '{}');
        if (m.chore_id) {
          doneByChore[m.chore_id] = (doneByChore[m.chore_id] || 0) + 1;
          if (m.rescue_bonus) rescueByChore[m.chore_id] = (rescueByChore[m.chore_id] || 0) + 1;
        }
      } catch {}
    }
    const slippingChores = allChores
      .map(c => {
        const h = computeChoreHealth(c, Date.now(), holidays);
        const rescues = rescueByChore[c.id] || 0;
        const completions = doneByChore[c.id] || 0;
        return {
          id: c.id,
          title: c.title,
          room_name: c.room_name,
          room_icon: c.room_icon,
          hp: h.hp,
          status: h.status,
          schedule_label: h.schedule_label,
          rescues_30d: rescues,
          completions_30d: completions,
          slip_score: (100 - h.hp) + rescues * 35 + (completions === 0 ? 25 : 0),
        };
      })
      .sort((a, b) => b.slip_score - a.slip_score)
      .slice(0, 8);

    // Pack Arena ROI & House Edge stats
    const packSpendRow = db.prepare(`
      SELECT COUNT(*) AS packs_opened, COALESCE(SUM(ABS(delta_pence)), 0) AS total_spend
      FROM activity_log
      WHERE type = 'pack_open' AND delta_pence < 0
    `).get();
    const pulledValRow = db.prepare(`
      SELECT COUNT(*) AS cards_pulled, COALESCE(SUM(market_value_pence), 0) AS total_market, COALESCE(MAX(market_value_pence), 0) AS top_pull
      FROM vault_cards
    `).get();
    const topCard = db.prepare(`
      SELECT v.card_name AS name, v.grade, v.market_value_pence, u.name AS owner_name
      FROM vault_cards v JOIN users u ON u.id = v.user_id
      ORDER BY v.market_value_pence DESC LIMIT 1
    `).get();
    const rtpPct = packSpendRow.total_spend > 0
      ? Number(((pulledValRow.total_market / packSpendRow.total_spend) * 100).toFixed(1))
      : 0;

    // Virtual Casino lifetime stats
    const casinoRow = db.prepare(`
      SELECT COUNT(*) AS plays,
             COALESCE(SUM(stake_pence), 0) AS wagered,
             COALESCE(SUM(payout_pence), 0) AS won,
             COALESCE(MAX(payout_pence), 0) AS biggest_win
      FROM casino_history
    `).get();
    const casinoRtp = casinoRow.wagered > 0
      ? Number(((casinoRow.won / casinoRow.wagered) * 100).toFixed(1))
      : 0;

    return json(res, 200, {
      total_tasks_30d: totalTasks30d,
      per_player: perPlayer,
      weekday_breakdown: weekdayBreakdown,
      slipping_chores: slippingChores,
      pack_economy: {
        packs_opened: packSpendRow.packs_opened || 0,
        total_spend_pence: packSpendRow.total_spend || 0,
        cards_pulled: pulledValRow.cards_pulled || 0,
        total_value_pence: pulledValRow.total_market || 0,
        rtp_pct: rtpPct,
        top_card: topCard || null,
      },
      casino_economy: {
        plays: casinoRow.plays || 0,
        wagered_pence: casinoRow.wagered || 0,
        won_pence: casinoRow.won || 0,
        net_pnl_pence: (casinoRow.won || 0) - (casinoRow.wagered || 0),
        biggest_win_pence: casinoRow.biggest_win || 0,
        rtp_pct: casinoRtp,
      },
    });
  }

  // ==========================================================================
  // 7. NATIVE PWA WEB PUSH SUBSCRIPTIONS
  // ==========================================================================
  if (method === 'GET' && pathname === '/api/push/vapid-public-key') {
    const vapid = getOrCreateVapidKeys(db);
    const myCount = db.prepare('SELECT COUNT(*) AS cnt FROM push_subscriptions WHERE user_id = ?').get(authUser.id)?.cnt || 0;
    const totalCount = db.prepare('SELECT COUNT(*) AS cnt FROM push_subscriptions').get()?.cnt || 0;
    return json(res, 200, { public_key: vapid.publicKey, subscribed_devices: myCount, household_devices: totalCount });
  }

  if (method === 'POST' && pathname === '/api/push/subscribe') {
    const body = await readJsonBody(req);
    const sub = body.subscription || body;
    const endpoint = String(sub.endpoint || '').trim();
    const p256dh = String(sub.keys?.p256dh || sub.p256dh || '').trim();
    const auth = String(sub.keys?.auth || sub.auth || '').trim();
    if (!endpoint || !p256dh || !auth) {
      return json(res, 400, { error: 'Valid push subscription (endpoint, p256dh, auth) is required' });
    }
    const ua = String(req.headers['user-agent'] || '').slice(0, 180);
    db.prepare(`
      INSERT INTO push_subscriptions (user_id, endpoint, p256dh, auth, user_agent)
      VALUES (?, ?, ?, ?, ?)
      ON CONFLICT(endpoint) DO UPDATE SET user_id = excluded.user_id, p256dh = excluded.p256dh, auth = excluded.auth, user_agent = excluded.user_agent
    `).run(authUser.id, endpoint, p256dh, auth, ua);
    return json(res, 200, { ok: true });
  }

  if (method === 'DELETE' && pathname === '/api/push/subscribe') {
    const body = await readJsonBody(req);
    if (body.endpoint) {
      db.prepare('DELETE FROM push_subscriptions WHERE endpoint = ? AND user_id = ?').run(String(body.endpoint), authUser.id);
    } else {
      db.prepare('DELETE FROM push_subscriptions WHERE user_id = ?').run(authUser.id);
    }
    return json(res, 200, { ok: true });
  }

  if (method === 'PATCH' && pathname === '/api/push/prefs') {
    if (authUser.role === 'household') {
      return json(res, 403, { error: 'Sign into your personal account to manage push preferences' });
    }
    const body = await readJsonBody(req);
    const allowedKeys = ['task_due_soon', 'task_completed', 'pact_risk', 'trade_offer', 'reward_redeem', 'big_pull'];
    const current = (() => {
      try { return JSON.parse(authUser.push_prefs_json || '{}'); } catch { return {}; }
    })();
    const next = { ...current };
    for (const k of allowedKeys) {
      if (typeof body[k] === 'boolean') next[k] = body[k];
    }
    db.prepare('UPDATE users SET push_prefs_json = ? WHERE id = ?').run(JSON.stringify(next), authUser.id);
    return json(res, 200, { ok: true, push_prefs: next });
  }

  if (method === 'POST' && pathname === '/api/push/test') {
    const result = await broadcastWebPush(db, {
      title: '⚡ HouseQuest Native Push Works!',
      body: `Connected cleanly to ${authUser.name}'s device.`,
      tag: 'housequest-test',
      url: '/',
    }, { onlyUserId: authUser.id });
    if (result.sent === 0) {
      return json(res, 400, { error: 'No active push subscription found for your account — enable Phone / Browser Push first!' });
    }
    return json(res, 200, { ok: true, ...result });
  }

  return false;
}

module.exports = {
  MASCOT_SPECIES,
  getMascotState,
  ensureMonthlyQuestTrail,
  creditMascotAndTrail,
  getDailySpotlightChore,
  markSpotlightClaimed,
  handleFeaturesApi,
};
