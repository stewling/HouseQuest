'use strict';

const fs = require('node:fs');
const path = require('node:path');
const { AsyncLocalStorage } = require('node:async_hooks');
const { DatabaseSync } = require('node:sqlite');
const { CURATED_CARDS } = require('./curatedCards');
const { hashPassword } = require('./auth');

const DATA_DIR = process.env.DATA_DIR || path.join(__dirname, '..', 'data');
const DB_PATH = process.env.DB_PATH || path.join(DATA_DIR, 'housequest.db');
const TENANT_ROOT_DIR = process.env.DB_PATH ? path.dirname(DB_PATH) : DATA_DIR;
const HOUSEHOLDS_DIR = path.join(TENANT_ROOT_DIR, 'households');
const REGISTRY_PATH = path.join(TENANT_ROOT_DIR, 'households.json');

fs.mkdirSync(path.dirname(DB_PATH), { recursive: true });

const householdAls = new AsyncLocalStorage();
const tenantDbMap = new Map();

function normalizeHouseholdSlug(raw) {
  return String(raw || '')
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9-]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 32);
}

function readHouseholdRegistryRaw() {
  try {
    if (fs.existsSync(REGISTRY_PATH)) {
      const parsed = JSON.parse(fs.readFileSync(REGISTRY_PATH, 'utf8'));
      if (parsed && Array.isArray(parsed.households)) {
        return parsed.households;
      }
    }
  } catch {}
  return [];
}

function writeHouseholdRegistry(list) {
  fs.mkdirSync(path.dirname(REGISTRY_PATH), { recursive: true });
  const tmp = `${REGISTRY_PATH}.tmp`;
  fs.writeFileSync(tmp, JSON.stringify({ households: list }, null, 2), 'utf8');
  fs.renameSync(tmp, REGISTRY_PATH);
}

function getDbFilePathForSlug(slug) {
  if (!slug || slug === 'default') return DB_PATH;
  return path.join(HOUSEHOLDS_DIR, `${slug}.db`);
}

function getCurrentHouseholdSlug() {
  return householdAls.getStore() || 'default';
}

function runWithHousehold(slug, fn) {
  const safeSlug = slug && (slug === 'default' || getHouseholdBySlug(slug)) ? slug : 'default';
  return householdAls.run(safeSlug, fn);
}

function openTenantDb(slug) {
  const safeSlug = slug || 'default';
  if (tenantDbMap.has(safeSlug)) return tenantDbMap.get(safeSlug);
  const filePath = getDbFilePathForSlug(safeSlug);
  fs.mkdirSync(path.dirname(filePath), { recursive: true });
  const hDb = new DatabaseSync(filePath);
  hDb.exec('PRAGMA journal_mode = WAL;');
  hDb.exec('PRAGMA foreign_keys = ON;');
  tenantDbMap.set(safeSlug, hDb);
  householdAls.run(safeSlug, () => {
    initSchema();
    seedDefaults();
  });
  return hDb;
}

const db = new Proxy(
  {},
  {
    get(_target, prop) {
      const activeDb = openTenantDb(getCurrentHouseholdSlug());
      const value = activeDb[prop];
      return typeof value === 'function' ? value.bind(activeDb) : value;
    },
  }
);

const DEFAULT_PACKS = [
  {
    id: 'poke-penny',
    name: 'Poké Penny Rip',
    subtitle: 'Basic commons & uncommons — tough grind, small hits',
    price_pence: 80,
    min_level: 1,
    accent: '#22c55e',
    gradient: 'linear-gradient(135deg, #14532d 0%, #16a34a 55%, #4ade80 100%)',
    badge: '80p',
    icon: '⚡',
    featured_card: 'Basic Commons & Rare Holos',
    slab_chance_boost: 0.0,
    pull_tier: 'basic',
    pool_filter: 'tier:basic',
    custom_card_ids_json: '[]',
    sort_order: 1,
  },
  {
    id: 'starter-booster',
    name: 'Starter Booster',
    subtitle: 'Mostly bulk & basic holos with a rare shot at EX hits',
    price_pence: 200,
    min_level: 1,
    accent: '#3b82f6',
    gradient: 'linear-gradient(135deg, #1e3a8a 0%, #2563eb 55%, #60a5fa 100%)',
    badge: '£2',
    icon: '💧',
    featured_card: 'Basic Holos & Entry EX',
    slab_chance_boost: 0.02,
    pull_tier: 'basic',
    pool_filter: 'tier:basic',
    custom_card_ids_json: '[]',
    sort_order: 2,
  },
  {
    id: 'trainer-select',
    name: 'Trainer Select',
    subtitle: 'Standard holos & double rares with slim Full Art odds',
    price_pence: 500,
    min_level: 1,
    accent: '#a855f7',
    gradient: 'linear-gradient(135deg, #4c1d95 0%, #7c3aed 55%, #c084fc 100%)',
    badge: '£5',
    icon: '🎴',
    featured_card: 'Double Rares & Full Arts',
    slab_chance_boost: 0.05,
    pull_tier: 'basic',
    pool_filter: 'tier:standard',
    custom_card_ids_json: '[]',
    sort_order: 3,
  },
  {
    id: 'gym-leader',
    name: 'Gym Leader Rip',
    subtitle: 'Introduces Illustration Rares & occasional PSA 9 slabs',
    price_pence: 1200,
    min_level: 1,
    accent: '#f97316',
    gradient: 'linear-gradient(135deg, #7c2d12 0%, #ea580c 55%, #fb923c 100%)',
    badge: '£12',
    icon: '🔥',
    featured_card: 'Illustration Rares & Early Slabs',
    slab_chance_boost: 0.12,
    pull_tier: 'mid',
    pool_filter: 'tier:mid',
    custom_card_ids_json: '[]',
    sort_order: 4,
  },
  {
    id: 'elite-four',
    name: 'Elite Four Slab Pack',
    subtitle: 'Mid-tier chases, SIRs & rare PSA 9/10 slab hits',
    price_pence: 2500,
    min_level: 1,
    accent: '#ec4899',
    gradient: 'linear-gradient(135deg, #831843 0%, #db2777 55%, #f472b6 100%)',
    badge: '£25',
    icon: '💎',
    featured_card: 'SIRs & Mid-Tier Slabs',
    slab_chance_boost: 0.22,
    pull_tier: 'mid',
    pool_filter: 'tier:mid',
    custom_card_ids_json: '[]',
    sort_order: 5,
  },
  {
    id: 'master-ball',
    name: 'Master Ball Vault',
    subtitle: 'Unlocks Alt Arts & Vintage Holos — steep risk, bigger hits',
    price_pence: 5000,
    min_level: 1,
    accent: '#8b5cf6',
    gradient: 'linear-gradient(135deg, #3b0764 0%, #6d28d9 45%, #ec4899 100%)',
    badge: '£50',
    icon: '🔮',
    featured_card: 'Alt Arts & Base Set Holos',
    slab_chance_boost: 0.32,
    pull_tier: 'mid',
    pool_filter: 'tier:premium',
    custom_card_ids_json: '[]',
    sort_order: 6,
  },
  {
    id: 'champion-gold',
    name: 'Champion Gold Pack',
    subtitle: 'High-stakes CrownCards Gold rip — Moonbreon & SIR Chases',
    price_pence: 10000,
    min_level: 1,
    accent: '#eab308',
    gradient: 'linear-gradient(135deg, #713f12 0%, #ca8a04 50%, #fde047 100%)',
    badge: '£100',
    icon: '👑',
    featured_card: 'High-Tier Alt Arts & PSA 10s',
    slab_chance_boost: 0.45,
    pull_tier: 'high',
    pool_filter: 'tier:premium',
    custom_card_ids_json: '[]',
    sort_order: 7,
  },
  {
    id: 'mythical-grail',
    name: 'Mythical Grail Box',
    subtitle: 'Heavyweight chases with four-figure grail potential',
    price_pence: 25000,
    min_level: 1,
    accent: '#06b6d4',
    gradient: 'linear-gradient(135deg, #164e63 0%, #0891b2 50%, #67e8f9 100%)',
    badge: '£250',
    icon: '✨',
    featured_card: 'PSA 10 Grails & Gold Stars',
    slab_chance_boost: 0.60,
    pull_tier: 'high',
    pool_filter: 'tier:grail',
    custom_card_ids_json: '[]',
    sort_order: 8,
  },
  {
    id: 'vintage-wotc',
    name: 'Vintage WOTC Case',
    subtitle: 'Vintage Base Set, Gym, Neo & EX museum slabs',
    price_pence: 50000,
    min_level: 1,
    accent: '#ef4444',
    gradient: 'linear-gradient(135deg, #7f1d1d 0%, #dc2626 50%, #fbbf24 100%)',
    badge: '£500',
    icon: '🐉',
    featured_card: 'Vintage Holos & Shining Grails',
    slab_chance_boost: 0.75,
    pull_tier: 'sovereign',
    pool_filter: 'vintage',
    custom_card_ids_json: '[]',
    sort_order: 9,
  },
  {
    id: 'crown-sovereign',
    name: 'Crown Sovereign Grail',
    subtitle: 'The £1,000 high-roller vault — BGS 10 Black Labels & 1st Ed Grails',
    price_pence: 100000,
    min_level: 1,
    accent: '#f59e0b',
    gradient: 'linear-gradient(135deg, #18181b 0%, #92400e 35%, #f59e0b 70%, #fef08a 100%)',
    badge: '£1,000',
    icon: '🏆',
    featured_card: '1st Ed Charizard & BGS 10 Grails',
    slab_chance_boost: 0.90,
    pull_tier: 'sovereign',
    pool_filter: 'tier:grail',
    custom_card_ids_json: '[]',
    sort_order: 10,
  },
];

// Base multipliers (scaled per pack's pull_tier: basic -> mid -> high -> sovereign)
const DEFAULT_BAND_MULTIPLIERS = {
  floor:     { label: 'Floor',      color: '#94a3b8', minMult: 0.15, maxMult: 0.42 },
  sub:       { label: 'Sub-Break',  color: '#38bdf8', minMult: 0.43, maxMult: 0.78 },
  breakeven: { label: 'Break-Even', color: '#22c55e', minMult: 0.85, maxMult: 1.25 },
  hit:       { label: 'Big Hit',    color: '#a855f7', minMult: 1.30, maxMult: 2.25 },
  chase:     { label: 'Chase',      color: '#f59e0b', minMult: 2.30, maxMult: 4.20 },
  grail:     { label: 'GRAIL',      color: '#ec4899', minMult: 4.50, maxMult: 8.00 },
};

// Casino-style house-edge pull probabilities (~75%–86.5% losing rips, slow grind!)
const DEFAULT_VOLATILITY_CONFIGS = [
  {
    id: 'normal',
    name: 'Normal',
    tagline: 'Balanced odds • Steady classic pulls',
    weights: { floor: 44.0, sub: 31.0, breakeven: 17.0, hit: 6.2, chase: 1.55, grail: 0.25 },
    multipliers: DEFAULT_BAND_MULTIPLIERS,
  },
  {
    id: 'high',
    name: 'High',
    tagline: 'Higher variance • 2× Grail chance',
    weights: { floor: 56.0, sub: 24.0, breakeven: 10.5, hit: 6.6, chase: 2.4, grail: 0.5 },
    multipliers: DEFAULT_BAND_MULTIPLIERS,
  },
  {
    id: 'ultra',
    name: 'Ultra',
    tagline: 'Maximum thrill • 3.2× Grail chance',
    weights: { floor: 70.0, sub: 16.5, breakeven: 5.0, hit: 4.7, chase: 3.0, grail: 0.8 },
    multipliers: DEFAULT_BAND_MULTIPLIERS,
  },
];

const DEFAULT_MONTHLY_GOAL_TEMPLATES = [
  {
    key: 'no_zero_hp', category: 'pact', rule_type: 'no_zero_hp', icon: '🛡️',
    title: 'Zero Neglect Pact',
    description: 'Complete 35 household chores together without letting ANY chore hit 0% HP.',
    break_rule: 'Breaks immediately if any active chore drops to 0% HP (12h grace at month start).',
    target: 35, reward_coins_pence: 180, reward_pack_id: 'poke-penny', reward_pack_count: 2, reward_xp: 120,
  },
  {
    key: 'rapid_rescue', category: 'pact', rule_type: 'rapid_rescue', icon: '🚨',
    title: 'Rapid Rescue Squad',
    description: 'Complete 30 household chores together while never having 3+ chores Critical (≤25% HP) at once.',
    break_rule: 'Breaks if 3 or more chores are simultaneously at ≤25% HP (12h grace at start).',
    target: 30, reward_coins_pence: 150, reward_pack_id: 'poke-penny', reward_pack_count: 2, reward_xp: 110,
  },
  {
    key: 'unbroken_chain', category: 'pact', rule_type: 'unbroken_chain', icon: '🔗',
    title: 'Unbroken House Chain',
    description: 'Have at least ONE person complete a chore every single day for 12 days this month.',
    break_rule: 'Breaks if a full calendar day passes with zero chores completed by anyone.',
    target: 12, reward_coins_pence: 200, reward_pack_id: 'poke-penny', reward_pack_count: 3, reward_xp: 150,
  },
  {
    key: 'chore_first_budget', category: 'pact', rule_type: 'chore_first_budget', icon: '🏦',
    title: 'Chore-First Discipline',
    description: 'Complete 40 chores together while keeping total monthly chores ≥ packs bought (after 5 packs).',
    break_rule: 'Breaks if the household buys more packs than chores completed once past 5 packs.',
    target: 40, reward_coins_pence: 160, reward_pack_id: 'poke-penny', reward_pack_count: 2, reward_xp: 120,
  },
  {
    key: 'balanced_teamwork', category: 'pact', rule_type: 'balanced_teamwork', icon: '🤝',
    title: 'True Teamwork Pact',
    description: 'Complete 36 household chores together with everyone pulling their weight.',
    break_rule: 'Breaks after 16+ chores if any single member has done over 82% of all chores.',
    target: 36, reward_coins_pence: 200, reward_pack_id: 'poke-penny', reward_pack_count: 2, reward_xp: 140,
  },
  {
    key: 'kitchen_guardians', category: 'pact', rule_type: 'kitchen_guardians', icon: '🍳',
    title: 'Spotless Kitchen Pact',
    description: 'Complete 18 Kitchen chores together without any of them hitting 0% HP.',
    break_rule: 'Breaks if any Kitchen chore drops to 0% HP (12h grace at start).',
    target: 18, reward_coins_pence: 140, reward_pack_id: 'poke-penny', reward_pack_count: 2, reward_xp: 100,
  },
  {
    key: 'team_blitz_65', category: 'grind', rule_type: 'team_blitz', icon: '🧹',
    title: '65-Chore House Blitz',
    description: 'Complete 65 chores & quests together as a household before the month ends.',
    break_rule: 'Fails if the month ends before reaching 65 total completions.',
    target: 65, reward_coins_pence: 220, reward_pack_id: 'poke-penny', reward_pack_count: 3, reward_xp: 160,
  },
  {
    key: 'quest_masters_15', category: 'grind', rule_type: 'quest_masters', icon: '📋',
    title: 'Co-Op Quest Masters',
    description: 'Complete 15 Daily, Weekly, or One-Off Quests together this month.',
    break_rule: 'Fails if the month ends before finishing 15 quests together.',
    target: 15, reward_coins_pence: 150, reward_pack_id: 'poke-penny', reward_pack_count: 2, reward_xp: 120,
  },
  {
    key: 'team_hit_hunters', category: 'grind', rule_type: 'team_hit_hunters', icon: '🎴',
    title: 'Household Hit Hunters',
    description: 'Pull 4 Big Hit, Chase, or Grail cards together AND finish 25 chores this month.',
    break_rule: 'Fails if the month ends before hitting both targets together.',
    target: 29, reward_coins_pence: 180, reward_pack_id: 'poke-penny', reward_pack_count: 2, reward_xp: 130,
  },
];

const DEFAULT_ACHIEVEMENTS = [
  { id: 'weekly_packs_10', scope: 'weekly', icon: '🎴', name: 'Weekly Ripper', description: 'Open 10 packs this week', target: 10, reward_pence: 50, metric: 'weekly_packs', is_currency: 0 },
  { id: 'weekly_chores_10', scope: 'weekly', icon: '🧹', name: 'Weekly Tidier', description: 'Complete 10 chores or quests this week', target: 10, reward_pence: 60, metric: 'weekly_chores', is_currency: 0 },
  { id: 'weekly_chores_25', scope: 'weekly', icon: '✨', name: 'Clean Freak', description: 'Complete 25 chores or quests this week', target: 25, reward_pence: 120, metric: 'weekly_chores', is_currency: 0 },
  { id: 'weekly_big_hit', scope: 'weekly', icon: '💥', name: 'Weekly Hit', description: 'Pull a Big Hit, Chase, or Grail this week', target: 1, reward_pence: 35, metric: 'weekly_hits', is_currency: 0 },
  { id: 'first_chore', scope: 'lifetime', icon: '🧽', name: 'First Scrub', description: 'Complete your first chore or quest', target: 1, reward_pence: 20, metric: 'total_chores', is_currency: 0 },
  { id: 'chores_25', scope: 'lifetime', icon: '🏠', name: 'House Hero', description: 'Complete 25 chores or quests', target: 25, reward_pence: 50, metric: 'total_chores', is_currency: 0 },
  { id: 'chores_100', scope: 'lifetime', icon: '👑', name: 'Chore Legend', description: 'Complete 100 chores or quests', target: 100, reward_pence: 150, metric: 'total_chores', is_currency: 0 },
  { id: 'streak_7', scope: 'lifetime', icon: '🔥', name: '7-Day Flame', description: 'Reach a 7-day chore streak', target: 7, reward_pence: 60, metric: 'streak_days', is_currency: 0 },
  { id: 'first_pack', scope: 'lifetime', icon: '⚡', name: 'First Rip', description: 'Open your first Pokémon pack', target: 1, reward_pence: 15, metric: 'total_packs', is_currency: 0 },
  { id: 'packs_50', scope: 'lifetime', icon: '🎰', name: 'High Roller', description: 'Open 50 Pokémon packs', target: 50, reward_pence: 80, metric: 'total_packs', is_currency: 0 },
  { id: 'packs_200', scope: 'lifetime', icon: '🐋', name: 'Pack Whale', description: 'Open 200 Pokémon packs', target: 200, reward_pence: 150, metric: 'total_packs', is_currency: 0 },
  { id: 'first_chase', scope: 'lifetime', icon: '🌟', name: 'Chase Hunter', description: 'Pull a Chase-tier card', target: 1, reward_pence: 50, metric: 'total_chases', is_currency: 0 },
  { id: 'first_grail', scope: 'lifetime', icon: '💎', name: 'Grail Seeker', description: 'Pull a GRAIL-tier card', target: 1, reward_pence: 100, metric: 'total_grails', is_currency: 0 },
  { id: 'slab_collector', scope: 'lifetime', icon: '🏆', name: 'Slab Curator', description: 'Hold 5 graded slabs (PSA/BGS) in your Vault', target: 5, reward_pence: 60, metric: 'vault_slabs', is_currency: 0 },
  { id: 'vault_50', scope: 'lifetime', icon: '💰', name: 'Vault Builder', description: 'Hold £50+ of cards in your Vault at once', target: 5000, reward_pence: 75, metric: 'vault_value_pence', is_currency: 1 },
  { id: 'first_reward', scope: 'lifetime', icon: '🍕', name: 'Treat Yourself', description: 'Redeem your first real-life household reward', target: 1, reward_pence: 25, metric: 'total_rewards', is_currency: 0 },
];

const DEFAULT_LEVEL_MILESTONES = [
  { level: 1,  title: 'Rookie Cleaner',      perk: '78% Instant Card Buyback • All Pack Tiers Unlocked', free_pack_count: 0, spin_tier: 0 },
  { level: 2,  title: 'Daily Wheel',         perk: 'Unlocks Trainer Daily Wheel (Small coins, XP & low-tier packs)', free_pack_count: 0, spin_tier: 1 },
  { level: 3,  title: 'Daily Ripper',        perk: 'Unlocks 1× Free £0.80 Poké Penny Pack daily', free_pack_count: 1, spin_tier: 1 },
  { level: 6,  title: 'Gym Challenger',      perk: 'Upgrades to 2× Free £0.80 Packs daily + Gym Wheel + 79% Buyback', free_pack_count: 2, spin_tier: 2 },
  { level: 12, title: 'Elite Cleaner',       perk: 'Upgrades to 3× Free £0.80 Packs daily + Elite Wheel + 80% Buyback', free_pack_count: 3, spin_tier: 3 },
  { level: 16, title: 'Vault Grinder',       perk: '81% Card Buyback + +1.5% Luck Boost', free_pack_count: 3, spin_tier: 3 },
  { level: 20, title: 'Pokémon Master',      perk: 'Upgrades to 4× Free £0.80 Packs daily + Master Wheel + 82% Buyback', free_pack_count: 4, spin_tier: 4 },
  { level: 30, title: 'Household Sovereign', perk: 'Upgrades to 5× Free £0.80 Packs daily + 86% Max Buyback', free_pack_count: 5, spin_tier: 4 },
];

function safeAddColumn(sql) {
  try {
    db.exec(sql);
  } catch {
    // Column already exists
  }
}

function initSchema() {
  db.exec(`
    CREATE TABLE IF NOT EXISTS users (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      username TEXT,
      password_hash TEXT,
      token_version INTEGER NOT NULL DEFAULT 1,
      can_login INTEGER NOT NULL DEFAULT 1,
      must_change_password INTEGER NOT NULL DEFAULT 0,
      equipped_badge TEXT DEFAULT '',
      theme TEXT NOT NULL DEFAULT 'vault-dark',
      pack_style TEXT NOT NULL DEFAULT 'classic',
      name TEXT NOT NULL,
      avatar TEXT NOT NULL DEFAULT '🧢',
      color TEXT NOT NULL DEFAULT '#6366f1',
      role TEXT NOT NULL DEFAULT 'member',
      coins_pence INTEGER NOT NULL DEFAULT 240,
      xp INTEGER NOT NULL DEFAULT 0,
      level INTEGER NOT NULL DEFAULT 1,
      streak_days INTEGER NOT NULL DEFAULT 0,
      last_chore_date TEXT,
      last_spin_date TEXT,
      last_free_pack_date TEXT,
      total_chores_done INTEGER NOT NULL DEFAULT 0,
      total_packs_opened INTEGER NOT NULL DEFAULT 0,
      total_spent_pence INTEGER NOT NULL DEFAULT 0,
      total_sold_pence INTEGER NOT NULL DEFAULT 0,
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS rooms (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      name TEXT NOT NULL,
      icon TEXT NOT NULL DEFAULT '🏠',
      color TEXT NOT NULL DEFAULT '#38bdf8',
      sort_order INTEGER NOT NULL DEFAULT 0
    );

    CREATE TABLE IF NOT EXISTS chores (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      room_id INTEGER NOT NULL REFERENCES rooms(id) ON DELETE CASCADE,
      title TEXT NOT NULL,
      description TEXT DEFAULT '',
      reward_pence INTEGER NOT NULL DEFAULT 80,
      xp_reward INTEGER NOT NULL DEFAULT 35,
      interval_hours INTEGER NOT NULL DEFAULT 24,
      last_completed_at TEXT,
      last_completed_by INTEGER REFERENCES users(id) ON DELETE SET NULL,
      assigned_to INTEGER REFERENCES users(id) ON DELETE SET NULL,
      is_active INTEGER NOT NULL DEFAULT 1,
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS todos (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      title TEXT NOT NULL,
      notes TEXT DEFAULT '',
      category TEXT NOT NULL DEFAULT 'one_off',
      reward_pence INTEGER NOT NULL DEFAULT 100,
      xp_reward INTEGER NOT NULL DEFAULT 45,
      assigned_to INTEGER REFERENCES users(id) ON DELETE SET NULL,
      due_date TEXT,
      completed_at TEXT,
      completed_by INTEGER REFERENCES users(id) ON DELETE SET NULL,
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS cards_catalog (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      tcgdex_id TEXT UNIQUE NOT NULL,
      name TEXT NOT NULL,
      set_id TEXT NOT NULL,
      set_name TEXT NOT NULL,
      series_id TEXT NOT NULL DEFAULT '',
      series_name TEXT NOT NULL DEFAULT '',
      local_id TEXT NOT NULL,
      rarity TEXT NOT NULL DEFAULT 'Common',
      image_url TEXT NOT NULL,
      base_value_pence INTEGER NOT NULL DEFAULT 40,
      is_curated INTEGER NOT NULL DEFAULT 0,
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS vault_cards (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      catalog_id INTEGER REFERENCES cards_catalog(id) ON DELETE SET NULL,
      card_name TEXT NOT NULL,
      set_name TEXT NOT NULL,
      rarity TEXT NOT NULL,
      image_url TEXT NOT NULL,
      grade TEXT NOT NULL DEFAULT 'RAW',
      band TEXT NOT NULL DEFAULT 'floor',
      market_value_pence INTEGER NOT NULL,
      pack_id TEXT NOT NULL,
      pack_cost_pence INTEGER NOT NULL,
      is_sold INTEGER NOT NULL DEFAULT 0,
      sold_pence INTEGER,
      sold_at TEXT,
      is_locked INTEGER NOT NULL DEFAULT 0,
      pulled_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS pack_configs (
      id TEXT PRIMARY KEY,
      name TEXT NOT NULL,
      subtitle TEXT DEFAULT '',
      price_pence INTEGER NOT NULL DEFAULT 80,
      min_level INTEGER NOT NULL DEFAULT 1,
      accent TEXT NOT NULL DEFAULT '#22c55e',
      gradient TEXT NOT NULL DEFAULT 'linear-gradient(135deg, #14532d 0%, #16a34a 100%)',
      badge TEXT NOT NULL DEFAULT '80p',
      icon TEXT NOT NULL DEFAULT '⚡',
      featured_card TEXT DEFAULT '',
      slab_chance_boost REAL NOT NULL DEFAULT 0.0,
      pull_tier TEXT NOT NULL DEFAULT 'basic',
      pool_filter TEXT NOT NULL DEFAULT 'ALL',
      custom_card_ids_json TEXT NOT NULL DEFAULT '[]',
      sort_order INTEGER NOT NULL DEFAULT 1,
      is_active INTEGER NOT NULL DEFAULT 1
    );

    CREATE TABLE IF NOT EXISTS volatility_configs (
      id TEXT PRIMARY KEY,
      name TEXT NOT NULL,
      tagline TEXT NOT NULL DEFAULT '',
      weights_json TEXT NOT NULL,
      multipliers_json TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS shop_rewards (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      title TEXT NOT NULL,
      description TEXT DEFAULT '',
      icon TEXT NOT NULL DEFAULT '🎁',
      cost_pence INTEGER NOT NULL DEFAULT 500,
      protects_streak INTEGER NOT NULL DEFAULT 0,
      is_active INTEGER NOT NULL DEFAULT 1,
      created_by INTEGER REFERENCES users(id) ON DELETE SET NULL,
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS reward_redemptions (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      reward_id INTEGER REFERENCES shop_rewards(id) ON DELETE SET NULL,
      reward_title TEXT NOT NULL,
      reward_icon TEXT NOT NULL DEFAULT '🎁',
      user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      cost_pence INTEGER NOT NULL,
      status TEXT NOT NULL DEFAULT 'pending',
      scheduled_date TEXT,
      protects_streak INTEGER NOT NULL DEFAULT 0,
      note TEXT DEFAULT '',
      redeemed_at TEXT NOT NULL DEFAULT (datetime('now')),
      resolved_at TEXT,
      resolved_by INTEGER REFERENCES users(id) ON DELETE SET NULL
    );

    CREATE TABLE IF NOT EXISTS activity_log (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      user_id INTEGER REFERENCES users(id) ON DELETE SET NULL,
      type TEXT NOT NULL,
      summary TEXT NOT NULL,
      delta_pence INTEGER NOT NULL DEFAULT 0,
      meta_json TEXT DEFAULT '{}',
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS user_achievements (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      achievement_id TEXT NOT NULL,
      period_key TEXT NOT NULL DEFAULT 'lifetime',
      reward_pence INTEGER NOT NULL DEFAULT 0,
      unlocked_at TEXT NOT NULL DEFAULT (datetime('now')),
      UNIQUE(user_id, achievement_id, period_key)
    );

    CREATE TABLE IF NOT EXISTS monthly_goals (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      month_key TEXT NOT NULL,
      template_key TEXT NOT NULL,
      icon TEXT NOT NULL DEFAULT '🤝',
      title TEXT NOT NULL,
      description TEXT NOT NULL,
      break_rule TEXT NOT NULL,
      target INTEGER NOT NULL DEFAULT 30,
      progress INTEGER NOT NULL DEFAULT 0,
      status TEXT NOT NULL DEFAULT 'active',
      broken_reason TEXT,
      broken_at TEXT,
      completed_at TEXT,
      reward_coins_pence INTEGER NOT NULL DEFAULT 150,
      reward_pack_id TEXT NOT NULL DEFAULT 'poke-penny',
      reward_pack_count INTEGER NOT NULL DEFAULT 2,
      reward_xp INTEGER NOT NULL DEFAULT 120,
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS monthly_goal_claims (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      goal_id INTEGER NOT NULL REFERENCES monthly_goals(id) ON DELETE CASCADE,
      user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      claimed_at TEXT NOT NULL DEFAULT (datetime('now')),
      UNIQUE(goal_id, user_id)
    );

    CREATE TABLE IF NOT EXISTS monthly_goal_templates (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      template_key TEXT UNIQUE NOT NULL,
      category TEXT NOT NULL DEFAULT 'pact',
      rule_type TEXT NOT NULL DEFAULT 'team_blitz',
      icon TEXT NOT NULL DEFAULT '🤝',
      title TEXT NOT NULL,
      description TEXT NOT NULL,
      break_rule TEXT NOT NULL,
      target INTEGER NOT NULL DEFAULT 30,
      reward_coins_pence INTEGER NOT NULL DEFAULT 150,
      reward_pack_id TEXT NOT NULL DEFAULT 'poke-penny',
      reward_pack_count INTEGER NOT NULL DEFAULT 2,
      reward_xp INTEGER NOT NULL DEFAULT 120,
      is_active INTEGER NOT NULL DEFAULT 1
    );

    CREATE TABLE IF NOT EXISTS achievement_configs (
      id TEXT PRIMARY KEY,
      scope TEXT NOT NULL DEFAULT 'lifetime',
      icon TEXT NOT NULL DEFAULT '🏅',
      name TEXT NOT NULL,
      description TEXT NOT NULL DEFAULT '',
      target INTEGER NOT NULL DEFAULT 1,
      reward_pence INTEGER NOT NULL DEFAULT 25,
      metric TEXT NOT NULL DEFAULT 'total_chores',
      is_currency INTEGER NOT NULL DEFAULT 0,
      is_active INTEGER NOT NULL DEFAULT 1,
      sort_order INTEGER NOT NULL DEFAULT 0
    );

    CREATE TABLE IF NOT EXISTS level_milestones (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      level INTEGER UNIQUE NOT NULL,
      title TEXT NOT NULL,
      perk TEXT NOT NULL DEFAULT '',
      free_pack_count INTEGER,
      spin_tier INTEGER
    );

    CREATE TABLE IF NOT EXISTS holidays (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      title TEXT NOT NULL,
      scope TEXT NOT NULL DEFAULT 'household',
      user_id INTEGER REFERENCES users(id) ON DELETE CASCADE,
      start_date TEXT NOT NULL,
      end_date TEXT NOT NULL,
      icon TEXT NOT NULL DEFAULT '✈️',
      created_by INTEGER REFERENCES users(id) ON DELETE SET NULL,
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS shopping_items (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      list_scope TEXT NOT NULL DEFAULT 'shared',
      owner_user_id INTEGER REFERENCES users(id) ON DELETE CASCADE,
      name TEXT NOT NULL,
      quantity TEXT NOT NULL DEFAULT '',
      category TEXT NOT NULL DEFAULT 'Groceries',
      notes TEXT NOT NULL DEFAULT '',
      is_checked INTEGER NOT NULL DEFAULT 0,
      checked_by INTEGER REFERENCES users(id) ON DELETE SET NULL,
      checked_at TEXT,
      added_by INTEGER REFERENCES users(id) ON DELETE SET NULL,
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS shopping_staples (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      name TEXT NOT NULL,
      quantity TEXT NOT NULL DEFAULT '',
      category TEXT NOT NULL DEFAULT 'Groceries',
      notes TEXT NOT NULL DEFAULT '',
      sort_order INTEGER NOT NULL DEFAULT 0,
      created_by INTEGER REFERENCES users(id) ON DELETE SET NULL,
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS meal_recipes (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      title TEXT NOT NULL,
      icon TEXT NOT NULL DEFAULT '🍽️',
      category TEXT NOT NULL DEFAULT 'Dinner',
      ingredients_json TEXT NOT NULL DEFAULT '[]',
      notes TEXT NOT NULL DEFAULT '',
      created_by INTEGER REFERENCES users(id) ON DELETE SET NULL,
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS meal_plan (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      plan_date TEXT NOT NULL,
      slot TEXT NOT NULL DEFAULT 'dinner',
      recipe_id INTEGER REFERENCES meal_recipes(id) ON DELETE SET NULL,
      custom_title TEXT NOT NULL DEFAULT '',
      notes TEXT NOT NULL DEFAULT '',
      updated_by INTEGER REFERENCES users(id) ON DELETE SET NULL,
      updated_at TEXT NOT NULL DEFAULT (datetime('now')),
      UNIQUE(plan_date, slot)
    );

    CREATE TABLE IF NOT EXISTS card_trades (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      from_user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      to_user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      offered_vault_ids_json TEXT NOT NULL DEFAULT '[]',
      requested_vault_ids_json TEXT NOT NULL DEFAULT '[]',
      offered_coins_pence INTEGER NOT NULL DEFAULT 0,
      requested_coins_pence INTEGER NOT NULL DEFAULT 0,
      message TEXT NOT NULL DEFAULT '',
      status TEXT NOT NULL DEFAULT 'pending',
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      resolved_at TEXT
    );

    CREATE TABLE IF NOT EXISTS pulldex_entries (
      user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      card_id TEXT NOT NULL,
      first_pulled_at TEXT NOT NULL DEFAULT (datetime('now')),
      pull_count INTEGER NOT NULL DEFAULT 1,
      best_grade TEXT NOT NULL DEFAULT 'Raw',
      best_value_pence INTEGER NOT NULL DEFAULT 0,
      PRIMARY KEY (user_id, card_id)
    );

    CREATE TABLE IF NOT EXISTS settings (
      key TEXT PRIMARY KEY,
      value TEXT NOT NULL
    );
  `);

  // Idempotent migrations for pre-existing databases
  safeAddColumn(`ALTER TABLE users ADD COLUMN username TEXT`);
  safeAddColumn(`ALTER TABLE users ADD COLUMN password_hash TEXT`);
  safeAddColumn(`ALTER TABLE users ADD COLUMN token_version INTEGER NOT NULL DEFAULT 1`);
  safeAddColumn(`ALTER TABLE users ADD COLUMN can_login INTEGER NOT NULL DEFAULT 1`);
  safeAddColumn(`ALTER TABLE users ADD COLUMN must_change_password INTEGER NOT NULL DEFAULT 0`);
  safeAddColumn(`ALTER TABLE users ADD COLUMN equipped_badge TEXT DEFAULT ''`);
  safeAddColumn(`ALTER TABLE users ADD COLUMN theme TEXT NOT NULL DEFAULT 'vault-dark'`);
  safeAddColumn(`ALTER TABLE users ADD COLUMN pack_style TEXT NOT NULL DEFAULT 'classic'`);
  safeAddColumn(`ALTER TABLE cards_catalog ADD COLUMN series_id TEXT NOT NULL DEFAULT ''`);
  safeAddColumn(`ALTER TABLE cards_catalog ADD COLUMN series_name TEXT NOT NULL DEFAULT ''`);
  safeAddColumn(`ALTER TABLE pack_configs ADD COLUMN pull_tier TEXT NOT NULL DEFAULT 'basic'`);
  safeAddColumn(`ALTER TABLE monthly_goals ADD COLUMN rule_type TEXT NOT NULL DEFAULT ''`);
  safeAddColumn(`ALTER TABLE shop_rewards ADD COLUMN protects_streak INTEGER NOT NULL DEFAULT 0`);
  safeAddColumn(`ALTER TABLE reward_redemptions ADD COLUMN scheduled_date TEXT`);
  safeAddColumn(`ALTER TABLE reward_redemptions ADD COLUMN protects_streak INTEGER NOT NULL DEFAULT 0`);
  safeAddColumn(`ALTER TABLE users ADD COLUMN kid_mode INTEGER NOT NULL DEFAULT 0`);
  safeAddColumn(`ALTER TABLE users ADD COLUMN push_prefs_json TEXT NOT NULL DEFAULT '{}'`);
  safeAddColumn(`ALTER TABLE users ADD COLUMN seasonal_effect TEXT NOT NULL DEFAULT 'inherit'`);
  safeAddColumn(`ALTER TABLE rooms ADD COLUMN zone TEXT NOT NULL DEFAULT ''`);
  safeAddColumn(`ALTER TABLE chores ADD COLUMN schedule_type TEXT NOT NULL DEFAULT 'interval'`);
  safeAddColumn(`ALTER TABLE chores ADD COLUMN schedule_days TEXT NOT NULL DEFAULT ''`);
  safeAddColumn(`ALTER TABLE chores ADD COLUMN require_approval INTEGER NOT NULL DEFAULT 0`);
  safeAddColumn(`ALTER TABLE meal_recipes ADD COLUMN prep_mins INTEGER NOT NULL DEFAULT 0`);
  safeAddColumn(`ALTER TABLE meal_recipes ADD COLUMN servings INTEGER NOT NULL DEFAULT 2`);
  safeAddColumn(`ALTER TABLE meal_recipes ADD COLUMN instructions TEXT NOT NULL DEFAULT ''`);
  safeAddColumn(`ALTER TABLE meal_recipes ADD COLUMN tags TEXT NOT NULL DEFAULT ''`);

  // New tables for Strict Mode approvals, Cheers, Monthly Quest Trail & Native Web Push
  db.exec(`
    CREATE TABLE IF NOT EXISTS chore_submissions (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      chore_id INTEGER NOT NULL REFERENCES chores(id) ON DELETE CASCADE,
      user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      split_user_ids_json TEXT NOT NULL DEFAULT '[]',
      split_ratios_json TEXT NOT NULL DEFAULT '[]',
      note TEXT NOT NULL DEFAULT '',
      proof_image_data TEXT NOT NULL DEFAULT '',
      status TEXT NOT NULL DEFAULT 'pending',
      reviewed_by INTEGER REFERENCES users(id) ON DELETE SET NULL,
      reviewed_at TEXT,
      review_note TEXT NOT NULL DEFAULT '',
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS activity_cheers (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      activity_id INTEGER NOT NULL REFERENCES activity_log(id) ON DELETE CASCADE,
      user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      UNIQUE(activity_id, user_id)
    );

    CREATE TABLE IF NOT EXISTS quest_trail_months (
      month_key TEXT PRIMARY KEY,
      theme_id TEXT NOT NULL,
      theme_name TEXT NOT NULL,
      total_spaces INTEGER NOT NULL DEFAULT 24,
      current_space INTEGER NOT NULL DEFAULT 0,
      stars_total INTEGER NOT NULL DEFAULT 0,
      rolls_used INTEGER NOT NULL DEFAULT 0,
      rolls_today_date TEXT NOT NULL DEFAULT '',
      rolls_today_count INTEGER NOT NULL DEFAULT 0,
      tiles_json TEXT NOT NULL DEFAULT '[]',
      history_json TEXT NOT NULL DEFAULT '[]',
      completed_at TEXT,
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS push_subscriptions (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      endpoint TEXT NOT NULL UNIQUE,
      p256dh TEXT NOT NULL,
      auth TEXT NOT NULL,
      user_agent TEXT NOT NULL DEFAULT '',
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS casino_sessions (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      game TEXT NOT NULL,
      stake_pence INTEGER NOT NULL,
      state_json TEXT NOT NULL DEFAULT '{}',
      status TEXT NOT NULL DEFAULT 'active',
      payout_pence INTEGER NOT NULL DEFAULT 0,
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      updated_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS casino_history (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      game TEXT NOT NULL,
      stake_pence INTEGER NOT NULL,
      payout_pence INTEGER NOT NULL DEFAULT 0,
      multiplier REAL NOT NULL DEFAULT 0,
      summary TEXT NOT NULL DEFAULT '',
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS fridge_notes (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      list_scope TEXT NOT NULL DEFAULT 'shared',
      owner_user_id INTEGER REFERENCES users(id) ON DELETE CASCADE,
      title TEXT NOT NULL DEFAULT '',
      body TEXT NOT NULL DEFAULT '',
      color TEXT NOT NULL DEFAULT 'yellow',
      is_pinned INTEGER NOT NULL DEFAULT 0,
      magnet_emoji TEXT NOT NULL DEFAULT '📌',
      created_by INTEGER REFERENCES users(id) ON DELETE SET NULL,
      updated_by INTEGER REFERENCES users(id) ON DELETE SET NULL,
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      updated_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE INDEX IF NOT EXISTS idx_fridge_notes_scope
      ON fridge_notes(list_scope, owner_user_id, is_pinned DESC, updated_at DESC);

    -- === HOUSEHOLD HUB (BINS, PANTRY, HOME VAULT, BILLS, EVENTS, PETS, BIRTHDAYS, CHECKLISTS) ===
    CREATE TABLE IF NOT EXISTS bin_schedules (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      name TEXT NOT NULL,
      icon TEXT NOT NULL DEFAULT '🗑️',
      color TEXT NOT NULL DEFAULT '#64748b',
      frequency TEXT NOT NULL DEFAULT 'weekly',
      anchor_date TEXT NOT NULL,
      notes TEXT NOT NULL DEFAULT '',
      sort_order INTEGER NOT NULL DEFAULT 0,
      is_active INTEGER NOT NULL DEFAULT 1,
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS pantry_items (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      name TEXT NOT NULL,
      location TEXT NOT NULL DEFAULT 'cupboard',
      quantity TEXT NOT NULL DEFAULT '1',
      expiry_date TEXT,
      low_stock INTEGER NOT NULL DEFAULT 0,
      notes TEXT NOT NULL DEFAULT '',
      updated_by INTEGER REFERENCES users(id) ON DELETE SET NULL,
      updated_at TEXT NOT NULL DEFAULT (datetime('now')),
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS home_vault_items (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      category TEXT NOT NULL DEFAULT 'maintenance',
      title TEXT NOT NULL,
      icon TEXT NOT NULL DEFAULT '🏠',
      room_or_area TEXT NOT NULL DEFAULT '',
      brand_model TEXT NOT NULL DEFAULT '',
      serial_or_code TEXT NOT NULL DEFAULT '',
      last_done_date TEXT,
      next_due_date TEXT,
      warranty_expiry TEXT,
      contact_info TEXT NOT NULL DEFAULT '',
      notes TEXT NOT NULL DEFAULT '',
      updated_by INTEGER REFERENCES users(id) ON DELETE SET NULL,
      updated_at TEXT NOT NULL DEFAULT (datetime('now')),
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS bills (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      title TEXT NOT NULL,
      provider TEXT NOT NULL DEFAULT '',
      category TEXT NOT NULL DEFAULT 'utilities',
      icon TEXT NOT NULL DEFAULT '🧾',
      amount_pence INTEGER NOT NULL DEFAULT 0,
      frequency TEXT NOT NULL DEFAULT 'monthly',
      next_due_date TEXT NOT NULL,
      auto_renew INTEGER NOT NULL DEFAULT 1,
      remind_days_before INTEGER NOT NULL DEFAULT 14,
      notes TEXT NOT NULL DEFAULT '',
      is_active INTEGER NOT NULL DEFAULT 1,
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS calendar_events (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      title TEXT NOT NULL,
      event_type TEXT NOT NULL DEFAULT 'event',
      icon TEXT NOT NULL DEFAULT '📅',
      event_date TEXT NOT NULL,
      end_date TEXT,
      event_time TEXT NOT NULL DEFAULT '',
      assigned_user_id INTEGER REFERENCES users(id) ON DELETE SET NULL,
      notes TEXT NOT NULL DEFAULT '',
      created_by INTEGER REFERENCES users(id) ON DELETE SET NULL,
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS pets (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      name TEXT NOT NULL,
      species TEXT NOT NULL DEFAULT 'Dog',
      icon TEXT NOT NULL DEFAULT '🐶',
      breed TEXT NOT NULL DEFAULT '',
      vet_contact TEXT NOT NULL DEFAULT '',
      notes TEXT NOT NULL DEFAULT '',
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS pet_care_logs (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      pet_id INTEGER NOT NULL REFERENCES pets(id) ON DELETE CASCADE,
      action_type TEXT NOT NULL,
      label TEXT NOT NULL DEFAULT '',
      note TEXT NOT NULL DEFAULT '',
      logged_by INTEGER REFERENCES users(id) ON DELETE SET NULL,
      logged_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS pet_meds (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      pet_id INTEGER NOT NULL REFERENCES pets(id) ON DELETE CASCADE,
      title TEXT NOT NULL,
      interval_days INTEGER NOT NULL DEFAULT 30,
      last_given_date TEXT,
      next_due_date TEXT NOT NULL,
      notes TEXT NOT NULL DEFAULT '',
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS occasions (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      title TEXT NOT NULL,
      person_name TEXT NOT NULL DEFAULT '',
      occasion_type TEXT NOT NULL DEFAULT 'birthday',
      icon TEXT NOT NULL DEFAULT '🎂',
      month INTEGER NOT NULL,
      day INTEGER NOT NULL,
      birth_year INTEGER,
      notes TEXT NOT NULL DEFAULT '',
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS occasion_gifts (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      occasion_id INTEGER NOT NULL REFERENCES occasions(id) ON DELETE CASCADE,
      author_user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      idea TEXT NOT NULL,
      price_hint TEXT NOT NULL DEFAULT '',
      link_url TEXT NOT NULL DEFAULT '',
      is_bought INTEGER NOT NULL DEFAULT 0,
      is_private INTEGER NOT NULL DEFAULT 1,
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS trip_checklists (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      title TEXT NOT NULL,
      icon TEXT NOT NULL DEFAULT '✈️',
      notes TEXT NOT NULL DEFAULT '',
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS trip_checklist_items (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      checklist_id INTEGER NOT NULL REFERENCES trip_checklists(id) ON DELETE CASCADE,
      label TEXT NOT NULL,
      category TEXT NOT NULL DEFAULT 'General',
      is_checked INTEGER NOT NULL DEFAULT 0,
      sort_order INTEGER NOT NULL DEFAULT 0
    );
  `);

  // Seed one helpful starter checklist on fresh databases so Trip Checklists is ready out of the box
  try {
    const clCnt = db.prepare('SELECT COUNT(*) AS cnt FROM trip_checklists').get().cnt;
    if (clCnt === 0) {
      const insCl = db.prepare(`INSERT INTO trip_checklists (title, icon, notes) VALUES (?, ?, ?)`);
      const insIt = db.prepare(`INSERT INTO trip_checklist_items (checklist_id, label, category, sort_order) VALUES (?, ?, ?, ?)`);
      const c1 = Number(insCl.run('Leaving the House Checklist', '🏠', 'Quick safety & prep checks before heading away').lastInsertRowid);
      const defaults = [
        ['Lock all windows, doors & side gates', 'Security'],
        ['Empty kitchen & bathroom bins', 'House Prep'],
        ['Check fridge for food that will expire', 'House Prep'],
        ['Turn off heating / hot water / non-essential plugs', 'Utilities'],
        ['Turn on Holiday Mode in HouseQuest', 'House Prep'],
        ['Keys, wallet, passports & phone chargers', 'Essentials'],
      ];
      defaults.forEach(([lbl, cat], idx) => insIt.run(c1, lbl, cat, idx));
    }
  } catch {}

  // Automatically enable streak & goal protection on existing Day Off / No-Chore passes
  db.exec(`
    UPDATE shop_rewards
    SET protects_streak = 1
    WHERE protects_streak = 0
      AND (
        LOWER(title) LIKE '%day off%'
        OR LOWER(title) LIKE '%no chore%'
        OR LOWER(title) LIKE '%no-chore%'
        OR LOWER(title) LIKE '%chore pass%'
      );
  `);

  db.exec(`
    CREATE UNIQUE INDEX IF NOT EXISTS idx_users_username ON users(username COLLATE NOCASE);
    CREATE INDEX IF NOT EXISTS idx_vault_user ON vault_cards(user_id, is_sold);
    CREATE INDEX IF NOT EXISTS idx_chores_room ON chores(room_id, is_active);
    CREATE INDEX IF NOT EXISTS idx_activity_created ON activity_log(created_at DESC);
    CREATE INDEX IF NOT EXISTS idx_catalog_value ON cards_catalog(base_value_pence);
    CREATE INDEX IF NOT EXISTS idx_catalog_set ON cards_catalog(set_id);
    CREATE INDEX IF NOT EXISTS idx_catalog_series ON cards_catalog(series_id);
    CREATE INDEX IF NOT EXISTS idx_catalog_name ON cards_catalog(name COLLATE NOCASE);
    CREATE INDEX IF NOT EXISTS idx_redemptions_status ON reward_redemptions(status, redeemed_at DESC);
    CREATE INDEX IF NOT EXISTS idx_redemptions_scheduled ON reward_redemptions(scheduled_date, status);
    CREATE INDEX IF NOT EXISTS idx_user_ach_user ON user_achievements(user_id, period_key);
    CREATE INDEX IF NOT EXISTS idx_activity_user_type ON activity_log(user_id, type, created_at DESC);
    CREATE INDEX IF NOT EXISTS idx_monthly_goals_month ON monthly_goals(month_key, status);
    CREATE INDEX IF NOT EXISTS idx_holidays_dates ON holidays(start_date, end_date, scope);
    CREATE INDEX IF NOT EXISTS idx_shopping_scope_owner ON shopping_items(list_scope, owner_user_id, is_checked);
    CREATE INDEX IF NOT EXISTS idx_meal_plan_date ON meal_plan(plan_date);
    CREATE INDEX IF NOT EXISTS idx_trades_users ON card_trades(to_user_id, from_user_id, status);
    CREATE INDEX IF NOT EXISTS idx_pulldex_user ON pulldex_entries(user_id);
    CREATE INDEX IF NOT EXISTS idx_submissions_status ON chore_submissions(status, created_at DESC);
    CREATE INDEX IF NOT EXISTS idx_cheers_activity ON activity_cheers(activity_id);
    CREATE INDEX IF NOT EXISTS idx_push_user ON push_subscriptions(user_id);
    CREATE INDEX IF NOT EXISTS idx_casino_sess_user ON casino_sessions(user_id, game, status);
    CREATE INDEX IF NOT EXISTS idx_casino_hist_user ON casino_history(user_id, created_at DESC);
    CREATE INDEX IF NOT EXISTS idx_pantry_expiry ON pantry_items(expiry_date);
    CREATE INDEX IF NOT EXISTS idx_bills_due ON bills(next_due_date, is_active);
    CREATE INDEX IF NOT EXISTS idx_cal_events_date ON calendar_events(event_date);
    CREATE INDEX IF NOT EXISTS idx_pet_logs_pet ON pet_care_logs(pet_id, logged_at DESC);
    CREATE INDEX IF NOT EXISTS idx_pet_meds_due ON pet_meds(next_due_date);
    CREATE INDEX IF NOT EXISTS idx_occasion_gifts_occ ON occasion_gifts(occasion_id, author_user_id);
  `);
}

function seedPackAndVolatilityDefaults() {
  const packCount = db.prepare('SELECT COUNT(*) AS cnt FROM pack_configs').get().cnt;
  if (packCount === 0) {
    const ins = db.prepare(`
      INSERT INTO pack_configs
        (id, name, subtitle, price_pence, min_level, accent, gradient, badge, icon, featured_card, slab_chance_boost, pull_tier, pool_filter, custom_card_ids_json, sort_order, is_active)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 1)
    `);
    for (const p of DEFAULT_PACKS) {
      ins.run(
        p.id, p.name, p.subtitle, p.price_pence, p.min_level, p.accent, p.gradient,
        p.badge, p.icon, p.featured_card, p.slab_chance_boost, p.pull_tier || 'basic', p.pool_filter,
        p.custom_card_ids_json, p.sort_order
      );
    }
  }

  const volCount = db.prepare('SELECT COUNT(*) AS cnt FROM volatility_configs').get().cnt;
  if (volCount === 0) {
    const insV = db.prepare(`
      INSERT INTO volatility_configs (id, name, tagline, weights_json, multipliers_json)
      VALUES (?, ?, ?, ?, ?)
    `);
    for (const v of DEFAULT_VOLATILITY_CONFIGS) {
      insV.run(v.id, v.name, v.tagline, JSON.stringify(v.weights), JSON.stringify(v.multipliers));
    }
  } else {
    // Refresh legacy "House Edge / % Lose" taglines in existing DBs
    const updV = db.prepare(`UPDATE volatility_configs SET tagline = ? WHERE id = ? AND (tagline LIKE '%House Edge%' OR tagline LIKE '%Lose%')`);
    for (const v of DEFAULT_VOLATILITY_CONFIGS) {
      updV.run(v.tagline, v.id);
    }
  }
}

function seedShopRewardsDefaults() {
  const cnt = db.prepare('SELECT COUNT(*) AS cnt FROM shop_rewards').get().cnt;
  if (cnt > 0) return;

  const ins = db.prepare(`
    INSERT INTO shop_rewards (title, description, icon, cost_pence, protects_streak, is_active)
    VALUES (?, ?, ?, ?, ?, 1)
  `);
  const defaults = [
    ['A Day Off (No Chores)', 'Complete exemption from household chores for 24 hours — shields your streak & monthly co-op goals!', '🛋️', 2500, 1],
    ['Pick A Takeaway', 'You choose tonight’s takeaway order — no vetoes!', '🍕', 3500, 0],
    ['Movie Night Choice', 'Pick the film and snacks for household movie night', '🎬', 800, 0],
    ['Weekend Lie-In Pass', 'Sleep in uninterrupted while others handle morning duties', '😴', 1200, 0],
    ['Breakfast in Bed', 'Hot coffee/tea and breakfast delivered to you', '☕', 1500, 0],
    ['2h Hobby / Gaming Pass', 'Two uninterrupted hours of guilt-free gaming or relaxing', '🎮', 1000, 0],
  ];
  for (const r of defaults) ins.run(...r);
}

function backfillExistingUsersAuth() {
  const usersWithoutAuth = db.prepare(`SELECT * FROM users WHERE username IS NULL OR password_hash IS NULL`).all();
  if (!usersWithoutAuth.length) return;

  const defaultHash = hashPassword('housequest');
  const upd = db.prepare(`
    UPDATE users
    SET username = COALESCE(username, ?),
        password_hash = COALESCE(password_hash, ?),
        must_change_password = 1
    WHERE id = ?
  `);

  const used = new Set(
    db.prepare(`SELECT LOWER(username) AS u FROM users WHERE username IS NOT NULL`).all().map(r => r.u)
  );

  for (const u of usersWithoutAuth) {
    let base = String(u.name || `user${u.id}`).toLowerCase().replace(/[^a-z0-9]/g, '') || `user${u.id}`;
    let candidate = base;
    let i = 2;
    while (used.has(candidate)) {
      candidate = `${base}${i++}`;
    }
    used.add(candidate);
    upd.run(candidate, defaultHash, u.id);
  }
}

function seedGoalsAchievementsAndMilestones() {
  const tmplCnt = db.prepare('SELECT COUNT(*) AS cnt FROM monthly_goal_templates').get().cnt;
  if (tmplCnt === 0) {
    const insT = db.prepare(`
      INSERT OR IGNORE INTO monthly_goal_templates
        (template_key, category, rule_type, icon, title, description, break_rule, target, reward_coins_pence, reward_pack_id, reward_pack_count, reward_xp, is_active)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 1)
    `);
    for (const t of DEFAULT_MONTHLY_GOAL_TEMPLATES) {
      insT.run(
        t.key, t.category, t.rule_type, t.icon, t.title, t.description, t.break_rule,
        t.target, t.reward_coins_pence, t.reward_pack_id, t.reward_pack_count, t.reward_xp
      );
    }
  }

  const achCnt = db.prepare('SELECT COUNT(*) AS cnt FROM achievement_configs').get().cnt;
  if (achCnt === 0) {
    const insA = db.prepare(`
      INSERT OR IGNORE INTO achievement_configs
        (id, scope, icon, name, description, target, reward_pence, metric, is_currency, is_active, sort_order)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 1, ?)
    `);
    DEFAULT_ACHIEVEMENTS.forEach((a, idx) => {
      insA.run(a.id, a.scope, a.icon, a.name, a.description, a.target, a.reward_pence, a.metric, a.is_currency, idx + 1);
    });
  }

  const msCnt = db.prepare('SELECT COUNT(*) AS cnt FROM level_milestones').get().cnt;
  if (msCnt === 0) {
    const insM = db.prepare(`
      INSERT OR IGNORE INTO level_milestones (level, title, perk, free_pack_count, spin_tier)
      VALUES (?, ?, ?, ?, ?)
    `);
    for (const m of DEFAULT_LEVEL_MILESTONES) {
      insM.run(m.level, m.title, m.perk, m.free_pack_count, m.spin_tier);
    }
  }
}

function seedDefaults() {
  // Always ensure curated cards exist
  const insertCard = db.prepare(`
    INSERT OR IGNORE INTO cards_catalog
      (tcgdex_id, name, set_id, set_name, series_id, series_name, local_id, rarity, image_url, base_value_pence, is_curated)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 1)
  `);
  for (const c of CURATED_CARDS) {
    const seriesId = c.set_id.startsWith('sv') ? 'sv' : c.set_id.startsWith('swsh') ? 'swsh' : c.set_id.startsWith('neo') ? 'neo' : c.set_id.startsWith('ex') ? 'ex' : c.set_id.startsWith('pop') ? 'pop' : 'base';
    insertCard.run(
      c.tcgdex_id, c.name, c.set_id, c.set_name, seriesId, seriesId.toUpperCase(),
      c.local_id, c.rarity, c.image_url, c.base_value_pence
    );
  }

  seedPackAndVolatilityDefaults();
  seedShopRewardsDefaults();
  seedGoalsAchievementsAndMilestones();

  // Only seed starter users/rooms/chores on fresh DB
  const userCount = db.prepare('SELECT COUNT(*) AS cnt FROM users').get().cnt;
  if (userCount === 0) {
    const starterPass = hashPassword('housequest');
    const insertUser = db.prepare(`
      INSERT INTO users (username, password_hash, must_change_password, name, avatar, color, role, coins_pence, xp, level, streak_days)
      VALUES (?, ?, 1, ?, ?, ?, ?, ?, ?, ?, ?)
    `);
    insertUser.run('admin', starterPass, 'Admin', '⚡', '#f59e0b', 'admin', 160, 220, 2, 1);
    insertUser.run('player2', starterPass, 'Player 2', '🔥', '#ec4899', 'member', 80, 0, 1, 0);

    const insertRoom = db.prepare('INSERT INTO rooms (name, icon, color, sort_order) VALUES (?, ?, ?, ?)');
    const rooms = [
      ['Kitchen', '🍳', '#f97316', 1],
      ['Living Room', '🛋️', '#38bdf8', 2],
      ['Bathroom', '🚿', '#22c55e', 3],
      ['Bedroom', '🛏️', '#a855f7', 4],
      ['Utility & Bins', '🧺', '#eab308', 5],
    ];
    const roomIds = {};
    for (const [name, icon, color, sort] of rooms) {
      const res = insertRoom.run(name, icon, color, sort);
      roomIds[name] = Number(res.lastInsertRowid);
    }

    const hoursAgo = (h) => new Date(Date.now() - h * 3600000).toISOString();
    const insertChore = db.prepare(`
      INSERT INTO chores (room_id, title, description, reward_pence, xp_reward, interval_hours, last_completed_at)
      VALUES (?, ?, ?, ?, ?, ?, ?)
    `);
    const starterChores = [
      [roomIds['Kitchen'], 'Wash Dishes / Load Dishwasher', 'Clear sink, rinse plates, run or unload dishwasher', 120, 45, 24, hoursAgo(20)],
      [roomIds['Kitchen'], 'Wipe Counters & Hob', 'Spray and wipe down worktops and stove', 80, 30, 24, hoursAgo(14)],
      [roomIds['Kitchen'], 'Deep Clean Fridge / Oven', 'Wipe shelves, toss expired food, degrease trays', 450, 140, 336, hoursAgo(290)],
      [roomIds['Living Room'], 'Vacuum Floors & Rugs', 'Full vacuum pass including sofa cushions', 160, 55, 72, hoursAgo(62)],
      [roomIds['Living Room'], 'Tidy & Reset Surfaces', 'Clear mugs, fold blankets, dust TV stand', 80, 30, 48, hoursAgo(22)],
      [roomIds['Bathroom'], 'Scrub Sink, Toilet & Mirror', 'Disinfect basin, toilet bowl, polish glass', 200, 70, 96, hoursAgo(82)],
      [roomIds['Bathroom'], 'Deep Clean Shower / Tub', 'Descale screen, scrub tiles & drain', 320, 110, 168, hoursAgo(100)],
      [roomIds['Bedroom'], 'Make Bed & Clear Floor', 'Straighten duvet, hamper clothes, quick reset', 60, 25, 24, hoursAgo(19)],
      [roomIds['Bedroom'], 'Change Bedding Sheets', 'Strip bed, wash & put on fresh sheets', 220, 80, 168, hoursAgo(145)],
      [roomIds['Utility & Bins'], 'Take Out Bins & Recycling', 'Empty kitchen bin, replace liner, sort recycling', 100, 40, 48, hoursAgo(42)],
      [roomIds['Utility & Bins'], 'Wash, Dry & Fold Laundry', 'Complete one full laundry cycle and put away', 240, 85, 72, hoursAgo(50)],
    ];
    for (const ch of starterChores) insertChore.run(...ch);

    const insertTodo = db.prepare(`
      INSERT INTO todos (title, notes, category, reward_pence, xp_reward)
      VALUES (?, ?, ?, ?, ?)
    `);
    const starterTodos = [
      ['10-Minute Speed Tidy Blitz', 'Set a 10-min timer and blitz the messiest spot in the house', 'daily', 90, 40],
      ['Meal Prep / Plan Groceries', 'Check cupboards and write out the weekly shop list', 'weekly', 180, 70],
      ['Declutter Junk Drawer', 'One-off quest: sort cables, batteries & mystery keys', 'one_off', 250, 95],
    ];
    for (const td of starterTodos) insertTodo.run(...td);
  } else {
    backfillExistingUsersAuth();
  }

  db.prepare(`INSERT OR IGNORE INTO settings (key, value) VALUES ('household_name', 'HouseQuest HQ')`).run();

  // Seed default Shopping Staples once
  const staplesSeeded = db.prepare(`SELECT value FROM settings WHERE key = 'staples_seeded'`).get();
  if (!staplesSeeded) {
    const cnt = db.prepare('SELECT COUNT(*) AS cnt FROM shopping_staples').get().cnt;
    if (cnt === 0) {
      const insStaple = db.prepare(`INSERT INTO shopping_staples (name, quantity, category, sort_order) VALUES (?, ?, ?, ?)`);
      const defaults = [
        ['Milk', '2 pints', 'Dairy & Eggs', 1],
        ['Eggs', '6 pack', 'Dairy & Eggs', 2],
        ['Bread', '1 loaf', 'Bakery', 3],
        ['Butter', '250g', 'Dairy & Eggs', 4],
        ['Bananas', '1 bunch', 'Produce', 5],
        ['Coffee / Tea', '1 pack', 'Drinks', 6],
        ['Bin Bags', '1 roll', 'Household', 7],
        ['Toilet Roll', '9 pack', 'Household', 8],
      ];
      for (const s of defaults) insStaple.run(...s);
    }
    db.prepare(`INSERT OR REPLACE INTO settings (key, value) VALUES ('staples_seeded', '1')`).run();
  }

  // Seed starter Household Favourite Meals once
  const mealsSeeded = db.prepare(`SELECT value FROM settings WHERE key = 'meals_seeded'`).get();
  if (!mealsSeeded) {
    const cnt = db.prepare('SELECT COUNT(*) AS cnt FROM meal_recipes').get().cnt;
    if (cnt === 0) {
      const insMeal = db.prepare(`INSERT INTO meal_recipes (title, icon, category, ingredients_json, notes) VALUES (?, ?, ?, ?, ?)`);
      const defaults = [
        [
          'Spaghetti Bolognese', '🍝', 'Dinner',
          JSON.stringify([
            { name: 'Beef mince', quantity: '500g', category: 'Meat & Fish' },
            { name: 'Spaghetti', quantity: '500g', category: 'Pantry' },
            { name: 'Chopped tomatoes', quantity: '2 tins', category: 'Pantry' },
            { name: 'Onions', quantity: '2', category: 'Produce' },
            { name: 'Garlic', quantity: '1 bulb', category: 'Produce' },
            { name: 'Parmesan / Cheddar', quantity: '1 block', category: 'Dairy & Eggs' },
          ]),
          'Classic weeknight favourite — great for leftovers.',
        ],
        [
          'Chicken Fajitas', '🌮', 'Dinner',
          JSON.stringify([
            { name: 'Chicken breast', quantity: '500g', category: 'Meat & Fish' },
            { name: 'Bell peppers', quantity: '3', category: 'Produce' },
            { name: 'Red onions', quantity: '2', category: 'Produce' },
            { name: 'Tortilla wraps', quantity: '1 pack', category: 'Bakery' },
            { name: 'Fajita seasoning', quantity: '1 sachet', category: 'Pantry' },
            { name: 'Sour cream', quantity: '1 pot', category: 'Dairy & Eggs' },
          ]),
          'Quick 20-minute sizzle pan dinner.',
        ],
        [
          'Vegetable Stir-Fry & Noodles', '🍜', 'Dinner',
          JSON.stringify([
            { name: 'Stir-fry veg pack', quantity: '1 bag', category: 'Produce' },
            { name: 'Egg noodles', quantity: '1 pack', category: 'Pantry' },
            { name: 'Soy sauce', quantity: '1 bottle', category: 'Pantry' },
            { name: 'Tofu or Chicken', quantity: '400g', category: 'Meat & Fish' },
          ]),
          'Fast healthy midweek meal.',
        ],
        [
          'Homemade Pizza Night', '🍕', 'Dinner',
          JSON.stringify([
            { name: 'Pizza bases / dough', quantity: '2', category: 'Bakery' },
            { name: 'Passata', quantity: '1 carton', category: 'Pantry' },
            { name: 'Mozzarella', quantity: '2 balls', category: 'Dairy & Eggs' },
            { name: 'Pepperoni / Mushrooms', quantity: '1 pack', category: 'Meat & Fish' },
          ]),
          'Friday night treat!',
        ],
      ];
      for (const m of defaults) insMeal.run(...m);
    }
    db.prepare(`INSERT OR REPLACE INTO settings (key, value) VALUES ('meals_seeded', '1')`).run();
  }

  // Backfill Pulldex from any existing vault_cards (including previously sold cards!)
  db.exec(`
    INSERT OR IGNORE INTO pulldex_entries (user_id, card_id, first_pulled_at, pull_count, best_grade, best_value_pence)
    SELECT
      user_id,
      catalog_id,
      MIN(pulled_at),
      COUNT(*),
      MAX(grade),
      MAX(market_value_pence)
    FROM vault_cards
    WHERE catalog_id IS NOT NULL AND catalog_id != ''
    GROUP BY user_id, catalog_id;
  `);
  db.prepare(`INSERT OR IGNORE INTO settings (key, value) VALUES ('registration_enabled', '0')`).run();
  db.prepare(`INSERT OR IGNORE INTO settings (key, value) VALUES ('pack_arena_enabled', '1')`).run();
  db.prepare(`INSERT OR IGNORE INTO settings (key, value) VALUES ('casino_enabled', '1')`).run();
  db.prepare(`INSERT OR IGNORE INTO settings (key, value) VALUES ('casino_edge_mode', 'casino')`).run();
  db.prepare(`INSERT OR IGNORE INTO settings (key, value) VALUES ('casino_max_bet_pence', '500')`).run();
  db.prepare(`INSERT OR IGNORE INTO settings (key, value) VALUES ('casino_daily_limit_pence', '2500')`).run();
  db.prepare(`INSERT OR IGNORE INTO settings (key, value) VALUES ('household_seasonal_effect', 'none')`).run();
  db.prepare(`INSERT OR IGNORE INTO settings (key, value) VALUES ('strict_mode_children', '0')`).run();
  db.prepare(`INSERT OR IGNORE INTO settings (key, value) VALUES ('mascot_species', 'pikachu')`).run();
  db.prepare(`INSERT OR IGNORE INTO settings (key, value) VALUES ('mascot_name', 'Sparky')`).run();
  db.prepare(`INSERT OR IGNORE INTO settings (key, value) VALUES ('mascot_xp', '0')`).run();

  const notesSeeded = db.prepare(`SELECT value FROM settings WHERE key = 'notes_seeded'`).get();
  if (!notesSeeded) {
    const existingNotes = db.prepare('SELECT COUNT(*) AS cnt FROM fridge_notes').get().cnt;
    if (existingNotes === 0) {
      db.prepare(`
        INSERT INTO fridge_notes (list_scope, owner_user_id, title, body, color, is_pinned, magnet_emoji)
        VALUES ('shared', NULL, ?, ?, 'yellow', 1, '📌')
      `).run(
        'Welcome to the Fridge Board!',
        'Stick shared family notes here — bin days, Wi-Fi info, reminders, or dinner ideas.\n\nSwitch to 🔒 Private Notes anytime for your own personal Post-Its!'
      );
    }
    db.prepare(`INSERT OR REPLACE INTO settings (key, value) VALUES ('notes_seeded', '1')`).run();
  }
}

function ensureRegistryInitialized() {
  const raw = readHouseholdRegistryRaw();
  const hasDefault = raw.some(h => h && h.slug === 'default');
  if (!hasDefault) {
    const defDb = openTenantDb('default');
    const row = defDb.prepare(`SELECT value FROM settings WHERE key = 'household_name'`).get();
    const defName = (row && row.value) ? row.value : 'HouseQuest HQ';
    const next = [
      { slug: 'default', name: defName, icon: '⚡', created_at: new Date().toISOString() },
      ...raw.filter(h => h && h.slug && h.slug !== 'default'),
    ];
    writeHouseholdRegistry(next);
    return next;
  }
  return raw;
}

function listHouseholds({ includeStats = false } = {}) {
  const list = ensureRegistryInitialized();
  return list.map(h => {
    const entry = {
      slug: h.slug,
      name: h.name,
      icon: h.icon || '🏠',
      is_default: h.slug === 'default',
      created_at: h.created_at || null,
    };
    if (includeStats) {
      try {
        const hDb = openTenantDb(h.slug);
        const nameRow = hDb.prepare(`SELECT value FROM settings WHERE key = 'household_name'`).get();
        if (nameRow && nameRow.value) entry.name = nameRow.value;
        entry.member_count = hDb.prepare(`SELECT COUNT(*) AS cnt FROM users WHERE role != 'household'`).get()?.cnt || 0;
        entry.room_count = hDb.prepare(`SELECT COUNT(*) AS cnt FROM rooms`).get()?.cnt || 0;
        entry.chore_count = hDb.prepare(`SELECT COUNT(*) AS cnt FROM chores WHERE is_active = 1`).get()?.cnt || 0;
      } catch {
        entry.member_count = 0;
        entry.room_count = 0;
        entry.chore_count = 0;
      }
    }
    return entry;
  });
}

function getHouseholdBySlug(slug) {
  if (!slug) return null;
  const list = ensureRegistryInitialized();
  return list.find(h => h.slug === slug) || null;
}

function copyCardCatalogFromDefault(targetSlug) {
  if (!targetSlug || targetSlug === 'default') return 0;
  try {
    const defDb = openTenantDb('default');
    const targetDb = openTenantDb(targetSlug);
    const defCount = defDb.prepare('SELECT COUNT(*) AS cnt FROM cards_catalog').get()?.cnt || 0;
    const tgtCount = targetDb.prepare('SELECT COUNT(*) AS cnt FROM cards_catalog').get()?.cnt || 0;
    if (defCount <= tgtCount) return 0;

    const rows = defDb.prepare(`
      SELECT id, name, set_id, set_name, era, rarity, supertype, image_url, base_value_pence, source, series_id, series_name
      FROM cards_catalog
    `).all();
    if (!rows.length) return 0;

    const ins = targetDb.prepare(`
      INSERT OR REPLACE INTO cards_catalog
        (id, name, set_id, set_name, era, rarity, supertype, image_url, base_value_pence, source, series_id, series_name)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `);
    targetDb.exec('BEGIN');
    try {
      for (const r of rows) {
        ins.run(
          r.id, r.name, r.set_id, r.set_name, r.era, r.rarity,
          r.supertype, r.image_url, r.base_value_pence, r.source, r.series_id || '', r.series_name || ''
        );
      }
      const syncRow = defDb.prepare(`SELECT value FROM settings WHERE key = 'last_full_card_sync'`).get();
      if (syncRow && syncRow.value) {
        targetDb.prepare(`INSERT OR REPLACE INTO settings (key, value) VALUES ('last_full_card_sync', ?)`).run(syncRow.value);
      }
      targetDb.exec('COMMIT');
      return rows.length;
    } catch {
      targetDb.exec('ROLLBACK');
      return 0;
    }
  } catch {
    return 0;
  }
}

function createHousehold({ name, slug, icon = '🏡', adminUsername = 'admin', adminName = 'Admin', adminPassword = 'housequest', packArenaEnabled = true, casinoEnabled = true } = {}) {
  const cleanName = String(name || '').trim().slice(0, 48);
  if (!cleanName) throw new Error('Household name is required');
  const cleanSlug = normalizeHouseholdSlug(slug || cleanName);
  if (!cleanSlug || cleanSlug.length < 2) throw new Error('Household URL slug must be at least 2 letters/numbers');
  if (cleanSlug === 'default') throw new Error('"default" is reserved for the primary household');

  const list = ensureRegistryInitialized();
  if (list.some(h => h.slug === cleanSlug)) {
    throw new Error(`A household with slug "${cleanSlug}" already exists`);
  }

  const cleanIcon = String(icon || '🏡').trim().slice(0, 8) || '🏡';
  const cleanAdminUser = String(adminUsername || 'admin').toLowerCase().trim().replace(/[^a-z0-9._-]/g, '').slice(0, 28) || 'admin';
  const cleanAdminName = String(adminName || 'Admin').trim().slice(0, 32) || 'Admin';
  const cleanAdminPw = String(adminPassword || 'housequest');
  if (cleanAdminPw.length < 4) throw new Error('Starter admin password must be at least 4 characters');

  const entry = {
    slug: cleanSlug,
    name: cleanName,
    icon: cleanIcon,
    created_at: new Date().toISOString(),
  };
  list.push(entry);
  writeHouseholdRegistry(list);

  // Initialize isolated DB for this household
  const hDb = openTenantDb(cleanSlug);
  hDb.prepare(`INSERT OR REPLACE INTO settings (key, value) VALUES ('household_name', ?)`).run(cleanName);
  hDb.prepare(`INSERT OR REPLACE INTO settings (key, value) VALUES ('pack_arena_enabled', ?)`).run(packArenaEnabled ? '1' : '0');
  hDb.prepare(`INSERT OR REPLACE INTO settings (key, value) VALUES ('casino_enabled', ?)`).run(casinoEnabled ? '1' : '0');
  const firstAdmin = hDb.prepare(`SELECT id FROM users WHERE role = 'admin' ORDER BY id ASC LIMIT 1`).get();
  if (firstAdmin) {
    hDb.prepare(`
      UPDATE users
      SET username = ?, name = ?, password_hash = ?, must_change_password = ?
      WHERE id = ?
    `).run(
      cleanAdminUser,
      cleanAdminName,
      hashPassword(cleanAdminPw),
      cleanAdminPw === 'housequest' ? 1 : 0,
      firstAdmin.id
    );
  }

  const copiedCards = packArenaEnabled ? copyCardCatalogFromDefault(cleanSlug) : 0;

  return {
    ...entry,
    is_default: false,
    admin_username: cleanAdminUser,
    pack_arena_enabled: Boolean(packArenaEnabled),
    casino_enabled: Boolean(casinoEnabled),
    copied_cards: copiedCards,
  };
}

function updateHouseholdMeta(slug, { name, icon } = {}) {
  const list = ensureRegistryInitialized();
  const item = list.find(h => h.slug === slug);
  if (!item) throw new Error('Household not found');
  if (name !== undefined) {
    const cleanName = String(name || '').trim().slice(0, 48);
    if (!cleanName) throw new Error('Household name is required');
    item.name = cleanName;
    const hDb = openTenantDb(slug);
    hDb.prepare(`INSERT OR REPLACE INTO settings (key, value) VALUES ('household_name', ?)`).run(cleanName);
  }
  if (icon !== undefined) {
    item.icon = String(icon || '🏠').trim().slice(0, 8) || '🏠';
  }
  writeHouseholdRegistry(list);
  return { ...item, is_default: item.slug === 'default' };
}

function deleteHousehold(slug) {
  if (!slug || slug === 'default') {
    throw new Error('Cannot delete the primary default household');
  }
  const list = ensureRegistryInitialized();
  const idx = list.findIndex(h => h.slug === slug);
  if (idx === -1) throw new Error('Household not found');

  if (tenantDbMap.has(slug)) {
    try {
      tenantDbMap.get(slug).close();
    } catch {}
    tenantDbMap.delete(slug);
  }
  const baseFile = getDbFilePathForSlug(slug);
  for (const suffix of ['', '-wal', '-shm']) {
    try {
      if (fs.existsSync(baseFile + suffix)) fs.unlinkSync(baseFile + suffix);
    } catch {}
  }

  list.splice(idx, 1);
  writeHouseholdRegistry(list);
  return { ok: true, deleted_slug: slug };
}

function findHouseholdByHaApiKey(apiKey) {
  const cleanKey = String(apiKey || '').trim();
  if (!cleanKey) return null;
  for (const h of ensureRegistryInitialized()) {
    try {
      const hDb = openTenantDb(h.slug);
      const row = hDb.prepare(`SELECT value FROM settings WHERE key = 'ha_api_key'`).get();
      if (row && row.value && row.value === cleanKey) {
        return h.slug;
      }
    } catch {}
  }
  return null;
}

// Initialize primary default household DB & registry at startup
openTenantDb('default');
ensureRegistryInitialized();

module.exports = {
  db,
  DB_PATH,
  DEFAULT_PACKS,
  DEFAULT_VOLATILITY_CONFIGS,
  DEFAULT_BAND_MULTIPLIERS,
  DEFAULT_MONTHLY_GOAL_TEMPLATES,
  DEFAULT_ACHIEVEMENTS,
  DEFAULT_LEVEL_MILESTONES,
  getCurrentHouseholdSlug,
  runWithHousehold,
  listHouseholds,
  getHouseholdBySlug,
  createHousehold,
  updateHouseholdMeta,
  deleteHousehold,
  findHouseholdByHaApiKey,
  normalizeHouseholdSlug,
};
