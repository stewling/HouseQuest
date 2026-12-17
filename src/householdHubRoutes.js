'use strict';

// ============================================================================
// HouseQuest Everyday Household Hub API Module
// Covers:
//  1. Bin Day & Recycling Schedule (weekly / fortnightly / 3-weekly / monthly)
//  2. Pantry & Freezer Inventory (use-by alerts + 1-tap send to Shopping List)
//  3. Home Info, Warranties & Maintenance Vault
//  4. Bills, Subscriptions & Renewal Reminders (with auto-advance Mark Paid)
//  5. Shared Family Events & Deliveries on Calendar
//  6. Pet Care & Medication Log (toggleable per household)
//  7. Birthdays, Anniversaries & Private Secret Gift Ideas
//  8. Reusable Holiday & Trip Checklists (tied to Holiday Mode)
// ============================================================================

const { todayIsoDate } = require('./economy');

const ISO_RE = /^\d{4}-\d{2}-\d{2}$/;

function cleanDate(raw) {
  const s = String(raw || '').trim().slice(0, 10);
  return ISO_RE.test(s) ? s : null;
}

function addDaysIso(iso, days) {
  const d = new Date(`${iso}T00:00:00Z`);
  if (Number.isNaN(d.getTime())) return iso;
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
}

function addMonthsIso(iso, months) {
  const d = new Date(`${iso}T00:00:00Z`);
  if (Number.isNaN(d.getTime())) return iso;
  const origDay = d.getUTCDate();
  d.setUTCDate(1);
  d.setUTCMonth(d.getUTCMonth() + months);
  const lastDay = new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth() + 1, 0)).getUTCDate();
  d.setUTCDate(Math.min(origDay, lastDay));
  return d.toISOString().slice(0, 10);
}

function diffDaysIso(fromIso, toIso) {
  const a = Date.parse(`${fromIso}T00:00:00Z`);
  const b = Date.parse(`${toIso}T00:00:00Z`);
  if (Number.isNaN(a) || Number.isNaN(b)) return 0;
  return Math.round((b - a) / 86400000);
}

function advanceDateByFrequency(iso, freq) {
  if (!ISO_RE.test(iso || '')) return todayIsoDate();
  if (freq === 'weekly') return addDaysIso(iso, 7);
  if (freq === 'fortnightly') return addDaysIso(iso, 14);
  if (freq === '3weekly') return addDaysIso(iso, 21);
  if (freq === 'monthly') return addMonthsIso(iso, 1);
  if (freq === 'quarterly') return addMonthsIso(iso, 3);
  if (freq === 'yearly') return addMonthsIso(iso, 12);
  return iso;
}

// Compute all collection dates for a bin inside [startIso, endIso]
function getBinDatesInRange(bin, startIso, endIso) {
  const anchor = cleanDate(bin.anchor_date);
  if (!anchor) return [];
  const freq = bin.frequency || 'weekly';
  const out = [];
  if (freq === 'monthly') {
    const startYear = Number(startIso.slice(0, 4));
    const startMonth = Number(startIso.slice(5, 7));
    const endYear = Number(endIso.slice(0, 4));
    const endMonth = Number(endIso.slice(5, 7));
    const anchorDay = Number(anchor.slice(8, 10));
    let y = startYear;
    let m = startMonth;
    let guard = 0;
    while ((y < endYear || (y === endYear && m <= endMonth)) && guard++ < 36) {
      const lastDay = new Date(Date.UTC(y, m, 0)).getUTCDate();
      const ds = `${y}-${String(m).padStart(2, '0')}-${String(Math.min(anchorDay, lastDay)).padStart(2, '0')}`;
      if (ds >= startIso && ds <= endIso) out.push(ds);
      m += 1;
      if (m > 12) { m = 1; y += 1; }
    }
    return out;
  }

  const stepDays = freq === 'fortnightly' ? 14 : freq === '3weekly' ? 21 : 7;
  const delta = diffDaysIso(anchor, startIso);
  let k = delta <= 0 ? 0 : Math.ceil(delta / stepDays);
  let cur = addDaysIso(anchor, k * stepDays);
  let guard = 0;
  while (cur <= endIso && guard++ < 64) {
    if (cur >= startIso) out.push(cur);
    cur = addDaysIso(cur, stepDays);
  }
  return out;
}

function getNextBinDate(bin, fromIso = todayIsoDate()) {
  const dates = getBinDatesInRange(bin, fromIso, addDaysIso(fromIso, 65));
  return dates[0] || bin.anchor_date;
}

function getNextOccasionDate(occ, today = todayIsoDate()) {
  const curYear = Number(today.slice(0, 4));
  const m = Math.max(1, Math.min(12, Number(occ.month) || 1));
  const d = Math.max(1, Math.min(31, Number(occ.day) || 1));
  const buildForYear = (yr) => {
    const lastDay = new Date(Date.UTC(yr, m, 0)).getUTCDate();
    return `${yr}-${String(m).padStart(2, '0')}-${String(Math.min(d, lastDay)).padStart(2, '0')}`;
  };
  let nextDate = buildForYear(curYear);
  let targetYear = curYear;
  if (nextDate < today) {
    targetYear = curYear + 1;
    nextDate = buildForYear(targetYear);
  }
  const daysUntil = diffDaysIso(today, nextDate);
  const turningAge = occ.birth_year && Number(occ.birth_year) > 1900 ? targetYear - Number(occ.birth_year) : null;
  return { next_date: nextDate, days_until: daysUntil, turning_age: turningAge };
}

// ============================================================================
// CALENDAR INJECTION (Called by GET /api/calendar in routes.js)
// ============================================================================
function getHubItemsForMonth(db, monthKey, petCareEnabled = true) {
  const [yNum, mNum] = monthKey.split('-').map(Number);
  const lastDay = new Date(Date.UTC(yNum, mNum, 0)).getUTCDate();
  const monthStart = `${monthKey}-01`;
  const monthEnd = `${monthKey}-${String(lastDay).padStart(2, '0')}`;
  const byDate = {};
  const ensure = (ds) => {
    if (!ds || !ds.startsWith(`${monthKey}-`)) return null;
    if (!byDate[ds]) {
      byDate[ds] = { bins: [], bills: [], family_events: [], occasions: [], maintenance: [], pet_meds: [] };
    }
    return byDate[ds];
  };

  // 1. Bins
  try {
    const bins = db.prepare('SELECT * FROM bin_schedules WHERE is_active = 1 ORDER BY sort_order ASC, id ASC').all();
    for (const b of bins) {
      for (const ds of getBinDatesInRange(b, monthStart, monthEnd)) {
        const slot = ensure(ds);
        if (slot) slot.bins.push({ id: b.id, name: b.name, icon: b.icon, color: b.color, frequency: b.frequency, notes: b.notes });
      }
    }
  } catch {}

  // 2. Bills & Renewals
  try {
    const bills = db.prepare('SELECT * FROM bills WHERE is_active = 1 ORDER BY next_due_date ASC').all();
    for (const bl of bills) {
      let cur = cleanDate(bl.next_due_date);
      if (!cur) continue;
      if (bl.frequency === 'oneoff') {
        const slot = ensure(cur);
        if (slot) slot.bills.push({ id: bl.id, title: bl.title, provider: bl.provider, icon: bl.icon, amount_pence: bl.amount_pence, frequency: bl.frequency, auto_renew: Boolean(bl.auto_renew) });
      } else {
        // Show current due date plus any projected occurrences inside the viewed month
        let guard = 0;
        while (cur <= monthEnd && guard++ < 24) {
          if (cur >= monthStart) {
            const slot = ensure(cur);
            if (slot) slot.bills.push({ id: bl.id, title: bl.title, provider: bl.provider, icon: bl.icon, amount_pence: bl.amount_pence, frequency: bl.frequency, auto_renew: Boolean(bl.auto_renew), is_projected: cur !== bl.next_due_date });
          }
          const next = advanceDateByFrequency(cur, bl.frequency);
          if (next === cur) break;
          cur = next;
        }
      }
    }
  } catch {}

  // 3. Family Events & Deliveries
  try {
    const events = db.prepare(`
      SELECT e.*, u.name AS assigned_name, u.avatar AS assigned_avatar,
             cu.name AS created_by_name
      FROM calendar_events e
      LEFT JOIN users u ON u.id = e.assigned_user_id
      LEFT JOIN users cu ON cu.id = e.created_by
      WHERE e.event_date <= ? AND COALESCE(e.end_date, e.event_date) >= ?
      ORDER BY e.event_date ASC, e.event_time ASC, e.id ASC
    `).all(monthEnd, monthStart);
    for (const ev of events) {
      const start = ev.event_date < monthStart ? monthStart : ev.event_date;
      const endRaw = cleanDate(ev.end_date) || ev.event_date;
      const end = endRaw > monthEnd ? monthEnd : endRaw;
      let cur = start;
      let guard = 0;
      while (cur <= end && guard++ < 35) {
        const slot = ensure(cur);
        if (slot) {
          slot.family_events.push({
            id: ev.id,
            title: ev.title,
            event_type: ev.event_type,
            icon: ev.icon,
            event_date: ev.event_date,
            end_date: ev.end_date,
            event_time: ev.event_time,
            assigned_user_id: ev.assigned_user_id,
            assigned_name: ev.assigned_name,
            assigned_avatar: ev.assigned_avatar,
            notes: ev.notes,
            created_by: ev.created_by,
          });
        }
        cur = addDaysIso(cur, 1);
      }
    }
  } catch {}

  // 4. Birthdays & Anniversaries
  try {
    const occs = db.prepare('SELECT * FROM occasions WHERE month = ? ORDER BY day ASC').all(mNum);
    for (const o of occs) {
      const ds = `${monthKey}-${String(Math.min(o.day, lastDay)).padStart(2, '0')}`;
      const slot = ensure(ds);
      const turning = o.birth_year && Number(o.birth_year) > 1900 ? yNum - Number(o.birth_year) : null;
      if (slot) {
        slot.occasions.push({
          id: o.id,
          title: o.title,
          person_name: o.person_name,
          occasion_type: o.occasion_type,
          icon: o.icon,
          turning_age: turning,
        });
      }
    }
  } catch {}

  // 5. Home Vault Maintenance Due Dates & Warranty Expiries
  try {
    const items = db.prepare(`
      SELECT id, category, title, icon, room_or_area, next_due_date, warranty_expiry
      FROM home_vault_items
      WHERE (next_due_date IS NOT NULL AND substr(next_due_date, 1, 7) = ?)
         OR (warranty_expiry IS NOT NULL AND substr(warranty_expiry, 1, 7) = ?)
    `).all(monthKey, monthKey);
    for (const it of items) {
      if (it.next_due_date && it.next_due_date.startsWith(`${monthKey}-`)) {
        const slot = ensure(it.next_due_date.slice(0, 10));
        if (slot) slot.maintenance.push({ id: it.id, title: it.title, icon: it.icon || '🔧', kind: 'service', room_or_area: it.room_or_area });
      }
      if (it.warranty_expiry && it.warranty_expiry.startsWith(`${monthKey}-`)) {
        const slot = ensure(it.warranty_expiry.slice(0, 10));
        if (slot) slot.maintenance.push({ id: it.id, title: `${it.title} Warranty Expires`, icon: '🛡️', kind: 'warranty', room_or_area: it.room_or_area });
      }
    }
  } catch {}

  // 6. Pet Meds Due
  if (petCareEnabled) {
    try {
      const meds = db.prepare(`
        SELECT m.*, p.name AS pet_name, p.icon AS pet_icon
        FROM pet_meds m
        JOIN pets p ON p.id = m.pet_id
        WHERE substr(m.next_due_date, 1, 7) = ?
      `).all(monthKey);
      for (const m of meds) {
        const slot = ensure(m.next_due_date.slice(0, 10));
        if (slot) {
          slot.pet_meds.push({
            id: m.id,
            pet_id: m.pet_id,
            pet_name: m.pet_name,
            pet_icon: m.pet_icon || '🐾',
            title: m.title,
            next_due_date: m.next_due_date,
          });
        }
      }
    } catch {}
  }

  return byDate;
}

// ============================================================================
// OVERVIEW DASHBOARD SUMMARY (Called by GET /api/overview in extrasRoutes.js)
// ============================================================================
function getHubOverviewSummary(db, petCareEnabled = true) {
  const today = todayIsoDate();
  const tomorrow = addDaysIso(today, 1);
  const in3Days = addDaysIso(today, 3);
  const in7Days = addDaysIso(today, 7);
  const in14Days = addDaysIso(today, 14);

  // Bins today & tomorrow (tonight's bin put-out reminder!)
  const binsToday = [];
  const binsTomorrow = [];
  try {
    const bins = db.prepare('SELECT * FROM bin_schedules WHERE is_active = 1 ORDER BY sort_order ASC, id ASC').all();
    for (const b of bins) {
      const dates = getBinDatesInRange(b, today, tomorrow);
      if (dates.includes(today)) binsToday.push({ id: b.id, name: b.name, icon: b.icon, color: b.color });
      if (dates.includes(tomorrow)) binsTomorrow.push({ id: b.id, name: b.name, icon: b.icon, color: b.color });
    }
  } catch {}

  // Upcoming family events (today through next 7 days)
  let upcomingEvents = [];
  try {
    upcomingEvents = db.prepare(`
      SELECT e.id, e.title, e.event_type, e.icon, e.event_date, e.end_date, e.event_time,
             u.name AS assigned_name, u.avatar AS assigned_avatar
      FROM calendar_events e
      LEFT JOIN users u ON u.id = e.assigned_user_id
      WHERE COALESCE(e.end_date, e.event_date) >= ? AND e.event_date <= ?
      ORDER BY e.event_date ASC, e.event_time ASC
      LIMIT 6
    `).all(today, in7Days);
  } catch {}

  // Expiring pantry items (expired or expiring within 3 days)
  let expiringPantry = [];
  try {
    expiringPantry = db.prepare(`
      SELECT id, name, location, quantity, expiry_date
      FROM pantry_items
      WHERE expiry_date IS NOT NULL AND expiry_date != '' AND expiry_date <= ?
      ORDER BY expiry_date ASC
      LIMIT 5
    `).all(in3Days).map(it => ({ ...it, days_left: diffDaysIso(today, it.expiry_date) }));
  } catch {}

  // Bills due within reminder window (or overdue)
  let upcomingBills = [];
  try {
    const allBills = db.prepare('SELECT * FROM bills WHERE is_active = 1 ORDER BY next_due_date ASC').all();
    for (const bl of allBills) {
      const daysUntil = diffDaysIso(today, bl.next_due_date);
      const win = Math.max(3, Number(bl.remind_days_before) || 14);
      if (daysUntil <= win) {
        upcomingBills.push({
          id: bl.id,
          title: bl.title,
          provider: bl.provider,
          icon: bl.icon,
          amount_pence: bl.amount_pence,
          next_due_date: bl.next_due_date,
          days_until: daysUntil,
          auto_renew: Boolean(bl.auto_renew),
        });
      }
    }
    upcomingBills = upcomingBills.slice(0, 5);
  } catch {}

  // Birthdays & anniversaries within 14 days
  let upcomingOccasions = [];
  try {
    const occs = db.prepare('SELECT * FROM occasions').all();
    upcomingOccasions = occs
      .map(o => ({ ...o, ...getNextOccasionDate(o, today) }))
      .filter(o => o.days_until <= 14)
      .sort((a, b) => a.days_until - b.days_until)
      .slice(0, 4);
  } catch {}

  // Pet care summary (last fed today + meds due within 7 days)
  let petsToday = [];
  let duePetMeds = [];
  if (petCareEnabled) {
    try {
      const pets = db.prepare('SELECT id, name, icon FROM pets ORDER BY id ASC').all();
      for (const p of pets) {
        const lastFeed = db.prepare(`
          SELECT l.action_type, l.label, l.logged_at, u.name AS by_name
          FROM pet_care_logs l
          LEFT JOIN users u ON u.id = l.logged_by
          WHERE l.pet_id = ? AND l.action_type IN ('breakfast', 'dinner') AND substr(l.logged_at, 1, 10) = ?
          ORDER BY l.id DESC LIMIT 1
        `).get(p.id, today);
        petsToday.push({ ...p, last_feed_today: lastFeed || null });
      }
      duePetMeds = db.prepare(`
        SELECT m.id, m.title, m.next_due_date, p.name AS pet_name, p.icon AS pet_icon
        FROM pet_meds m
        JOIN pets p ON p.id = m.pet_id
        WHERE m.next_due_date <= ?
        ORDER BY m.next_due_date ASC
        LIMIT 4
      `).all(in7Days).map(m => ({ ...m, days_until: diffDaysIso(today, m.next_due_date) }));
    } catch {}
  }

  // Maintenance / Warranty due within 14 days
  let dueMaintenance = [];
  try {
    dueMaintenance = db.prepare(`
      SELECT id, title, icon, next_due_date, warranty_expiry
      FROM home_vault_items
      WHERE (next_due_date IS NOT NULL AND next_due_date != '' AND next_due_date <= ?)
         OR (warranty_expiry IS NOT NULL AND warranty_expiry != '' AND warranty_expiry <= ?)
      ORDER BY COALESCE(next_due_date, warranty_expiry) ASC
      LIMIT 4
    `).all(in14Days, in14Days);
  } catch {}

  return {
    bins_today: binsToday,
    bins_tomorrow: binsTomorrow,
    upcoming_events: upcomingEvents,
    expiring_pantry: expiringPantry,
    upcoming_bills: upcomingBills,
    upcoming_occasions: upcomingOccasions,
    pets_today: petsToday,
    due_pet_meds: duePetMeds,
    due_maintenance: dueMaintenance,
  };
}

// ============================================================================
// MAIN ROUTE HANDLER
// ============================================================================
async function handleHouseholdHubApi(req, res, urlObj, ctx) {
  const { db, authUser, isAdmin, json, readJsonBody, logActivity } = ctx;
  const { pathname } = urlObj;
  const method = req.method;

  if (!pathname.startsWith('/api/hub/')) return false;

  const today = todayIsoDate();

  // ==========================================================================
  // 0. GLOBAL UNIFIED HOUSEHOLD SEARCH (Ctrl+K Command Palette)
  // ==========================================================================
  if (method === 'GET' && pathname === '/api/hub/search') {
    const q = String(urlObj.searchParams.get('q') || '').trim().toLowerCase().slice(0, 80);
    const like = `%${q}%`;
    const results = [];
    const pushItem = (item) => {
      if (results.length < 30) results.push(item);
    };

    try {
      const chores = q
        ? db.prepare(`
            SELECT c.id, c.title, c.room_id, r.name AS room_name, r.icon AS room_icon
            FROM chores c JOIN rooms r ON r.id = c.room_id
            WHERE c.is_active = 1 AND (LOWER(c.title) LIKE ? OR LOWER(c.description) LIKE ? OR LOWER(r.name) LIKE ?)
            LIMIT 6
          `).all(like, like, like)
        : db.prepare(`
            SELECT c.id, c.title, c.room_id, r.name AS room_name, r.icon AS room_icon
            FROM chores c JOIN rooms r ON r.id = c.room_id
            WHERE c.is_active = 1 ORDER BY c.id ASC LIMIT 3
          `).all();
      for (const c of chores) {
        pushItem({ kind: 'chore', id: c.id, room_id: c.room_id, icon: c.room_icon || '🧹', title: c.title, subtitle: `Chore • ${c.room_name}`, tag: 'Quests' });
      }
    } catch {}

    try {
      const vault = q
        ? db.prepare(`
            SELECT id, title, icon, category, room_or_area, brand_model, serial_or_code
            FROM home_vault_items
            WHERE LOWER(title) LIKE ? OR LOWER(room_or_area) LIKE ? OR LOWER(brand_model) LIKE ? OR LOWER(serial_or_code) LIKE ? OR LOWER(notes) LIKE ?
            LIMIT 6
          `).all(like, like, like, like, like)
        : db.prepare(`SELECT id, title, icon, category, room_or_area, brand_model, serial_or_code FROM home_vault_items ORDER BY id DESC LIMIT 3`).all();
      for (const v of vault) {
        const sub = [v.room_or_area, v.brand_model, v.serial_or_code].filter(Boolean).join(' • ') || v.category;
        pushItem({ kind: 'vault', id: v.id, icon: v.icon || '🏠', title: v.title, subtitle: `Home Vault • ${sub}`, tag: 'Home Vault' });
      }
    } catch {}

    try {
      const bills = q
        ? db.prepare(`SELECT id, title, provider, icon, next_due_date, amount_pence FROM bills WHERE is_active = 1 AND (LOWER(title) LIKE ? OR LOWER(provider) LIKE ? OR LOWER(notes) LIKE ?) LIMIT 5`).all(like, like, like)
        : db.prepare(`SELECT id, title, provider, icon, next_due_date, amount_pence FROM bills WHERE is_active = 1 ORDER BY next_due_date ASC LIMIT 2`).all();
      for (const b of bills) {
        pushItem({ kind: 'bill', id: b.id, icon: b.icon || '🧾', title: b.title, subtitle: `${b.provider ? `${b.provider} • ` : ''}Due ${b.next_due_date}`, tag: 'Bills' });
      }
    } catch {}

    try {
      const bins = q
        ? db.prepare(`SELECT id, name, icon, frequency, notes FROM bin_schedules WHERE is_active = 1 AND (LOWER(name) LIKE ? OR LOWER(notes) LIKE ?) LIMIT 4`).all(like, like)
        : db.prepare(`SELECT id, name, icon, frequency, notes FROM bin_schedules WHERE is_active = 1 ORDER BY id ASC LIMIT 2`).all();
      for (const b of bins) {
        pushItem({ kind: 'bin', id: b.id, icon: b.icon || '🗑️', title: b.name, subtitle: `Bin Schedule • ${b.frequency}`, tag: 'Bin Days' });
      }
    } catch {}

    try {
      const recipes = q
        ? db.prepare(`SELECT id, title, icon, category, notes FROM meal_recipes WHERE LOWER(title) LIKE ? OR LOWER(ingredients_json) LIKE ? OR LOWER(notes) LIKE ? LIMIT 5`).all(like, like, like)
        : db.prepare(`SELECT id, title, icon, category, notes FROM meal_recipes ORDER BY id DESC LIMIT 3`).all();
      for (const r of recipes) {
        pushItem({ kind: 'recipe', id: r.id, icon: r.icon || '🍽️', title: r.title, subtitle: `Recipe • ${r.category}${r.notes ? ` • ${r.notes}` : ''}`, tag: 'Recipes' });
      }
    } catch {}

    try {
      const pantry = q
        ? db.prepare(`SELECT id, name, location, quantity, expiry_date FROM pantry_items WHERE LOWER(name) LIKE ? OR LOWER(notes) LIKE ? LIMIT 5`).all(like, like)
        : [];
      for (const p of pantry) {
        pushItem({ kind: 'pantry', id: p.id, icon: '🥫', title: p.name, subtitle: `Pantry (${p.location})${p.quantity ? ` • ${p.quantity}` : ''}${p.expiry_date ? ` • Use by ${p.expiry_date}` : ''}`, tag: 'Pantry' });
      }
    } catch {}

    try {
      const shop = q
        ? db.prepare(`
            SELECT id, name, quantity, list_scope FROM shopping_items
            WHERE is_checked = 0 AND (list_scope = 'shared' OR owner_user_id = ?) AND LOWER(name) LIKE ?
            LIMIT 5
          `).all(authUser.id, like)
        : [];
      for (const s of shop) {
        pushItem({ kind: 'shopping', id: s.id, icon: '🛒', title: s.name, subtitle: `${s.list_scope === 'private' ? 'Private' : 'Shared'} Shopping${s.quantity ? ` • ${s.quantity}` : ''}`, tag: 'Shopping' });
      }
    } catch {}

    try {
      const notes = q
        ? db.prepare(`
            SELECT id, title, body, magnet_emoji, list_scope FROM fridge_notes
            WHERE (list_scope = 'shared' OR owner_user_id = ?) AND (LOWER(title) LIKE ? OR LOWER(body) LIKE ?)
            LIMIT 5
          `).all(authUser.id, like, like)
        : [];
      for (const n of notes) {
        pushItem({ kind: 'note', id: n.id, icon: n.magnet_emoji || '📝', title: n.title || 'Fridge Note', subtitle: String(n.body || '').slice(0, 70), tag: 'Notes' });
      }
    } catch {}

    try {
      const events = q
        ? db.prepare(`SELECT id, title, icon, event_date, event_time FROM calendar_events WHERE LOWER(title) LIKE ? OR LOWER(notes) LIKE ? LIMIT 4`).all(like, like)
        : [];
      for (const ev of events) {
        pushItem({ kind: 'event', id: ev.id, icon: ev.icon || '📅', title: ev.title, subtitle: `Calendar • ${ev.event_date}${ev.event_time ? ` ${ev.event_time}` : ''}`, tag: 'Calendar' });
      }
    } catch {}

    try {
      const occs = q
        ? db.prepare(`SELECT id, title, icon, month, day FROM occasions WHERE LOWER(title) LIKE ? OR LOWER(person_name) LIKE ? LIMIT 4`).all(like, like)
        : [];
      for (const o of occs) {
        pushItem({ kind: 'occasion', id: o.id, icon: o.icon || '🎂', title: o.title, subtitle: `Birthday / Special Date`, tag: 'Birthdays' });
      }
    } catch {}

    try {
      const pets = q
        ? db.prepare(`SELECT id, name, icon, species, breed FROM pets WHERE LOWER(name) LIKE ? OR LOWER(breed) LIKE ? LIMIT 3`).all(like, like)
        : [];
      for (const p of pets) {
        pushItem({ kind: 'pet', id: p.id, icon: p.icon || '🐾', title: p.name, subtitle: `Pet Care • ${p.species}${p.breed ? ` (${p.breed})` : ''}`, tag: 'Pet Care' });
      }
    } catch {}

    return json(res, 200, { query: q, results });
  }

  // ==========================================================================
  // 1. BIN DAY & RECYCLING SCHEDULE
  // ==========================================================================
  if (method === 'GET' && pathname === '/api/hub/bins') {
    const bins = db.prepare('SELECT * FROM bin_schedules WHERE is_active = 1 ORDER BY sort_order ASC, id ASC').all()
      .map(b => {
        const nextDate = getNextBinDate(b, today);
        return {
          ...b,
          next_date: nextDate,
          days_until: diffDaysIso(today, nextDate),
          upcoming_dates: getBinDatesInRange(b, today, addDaysIso(today, 45)).slice(0, 4),
        };
      })
      .sort((a, b) => a.days_until - b.days_until || a.sort_order - b.sort_order);
    return json(res, 200, { today, bins });
  }

  if (method === 'POST' && pathname === '/api/hub/bins') {
    const body = await readJsonBody(req);
    const name = String(body.name || '').trim().slice(0, 60);
    const anchor = cleanDate(body.anchor_date);
    if (!name || !anchor) return json(res, 400, { error: 'Bin name and collection date are required' });
    const icon = String(body.icon || '🗑️').trim().slice(0, 8) || '🗑️';
    const color = String(body.color || '#64748b').trim().slice(0, 24);
    const freq = ['weekly', 'fortnightly', '3weekly', 'monthly'].includes(body.frequency) ? body.frequency : 'weekly';
    const notes = String(body.notes || '').trim().slice(0, 200);
    const info = db.prepare(`
      INSERT INTO bin_schedules (name, icon, color, frequency, anchor_date, notes)
      VALUES (?, ?, ?, ?, ?, ?)
    `).run(name, icon, color, freq, anchor, notes);
    return json(res, 201, { id: Number(info.lastInsertRowid) });
  }

  const binMatch = pathname.match(/^\/api\/hub\/bins\/(\d+)$/);
  if (binMatch && method === 'PATCH') {
    const id = Number(binMatch[1]);
    const ex = db.prepare('SELECT * FROM bin_schedules WHERE id = ?').get(id);
    if (!ex) return json(res, 404, { error: 'Bin schedule not found' });
    const body = await readJsonBody(req);
    const name = body.name !== undefined ? String(body.name).trim().slice(0, 60) : ex.name;
    const anchor = body.anchor_date !== undefined ? cleanDate(body.anchor_date) : ex.anchor_date;
    if (!name || !anchor) return json(res, 400, { error: 'Valid name and date are required' });
    const icon = body.icon !== undefined ? (String(body.icon).trim().slice(0, 8) || '🗑️') : ex.icon;
    const color = body.color !== undefined ? String(body.color).trim().slice(0, 24) : ex.color;
    const freq = ['weekly', 'fortnightly', '3weekly', 'monthly'].includes(body.frequency) ? body.frequency : ex.frequency;
    const notes = body.notes !== undefined ? String(body.notes).trim().slice(0, 200) : ex.notes;
    db.prepare(`UPDATE bin_schedules SET name = ?, icon = ?, color = ?, frequency = ?, anchor_date = ?, notes = ? WHERE id = ?`)
      .run(name, icon, color, freq, anchor, notes, id);
    return json(res, 200, { ok: true });
  }

  if (binMatch && method === 'DELETE') {
    db.prepare('DELETE FROM bin_schedules WHERE id = ?').run(Number(binMatch[1]));
    return json(res, 200, { ok: true });
  }

  // ==========================================================================
  // 2. PANTRY & FREEZER INVENTORY (Use-By Alerts + 1-Tap to Shopping List)
  // ==========================================================================
  if (method === 'GET' && pathname === '/api/hub/pantry') {
    const items = db.prepare(`
      SELECT p.*, u.name AS updated_by_name
      FROM pantry_items p
      LEFT JOIN users u ON u.id = p.updated_by
      ORDER BY
        CASE WHEN p.expiry_date IS NULL OR p.expiry_date = '' THEN 1 ELSE 0 END ASC,
        p.expiry_date ASC,
        p.name COLLATE NOCASE ASC
    `).all().map(it => ({
      ...it,
      low_stock: Boolean(it.low_stock),
      days_left: it.expiry_date ? diffDaysIso(today, it.expiry_date) : null,
    }));
    return json(res, 200, { today, items });
  }

  if (method === 'POST' && pathname === '/api/hub/pantry') {
    const body = await readJsonBody(req);
    const name = String(body.name || '').trim().slice(0, 80);
    if (!name) return json(res, 400, { error: 'Item name is required' });
    const loc = ['freezer', 'fridge', 'cupboard', 'supplies'].includes(body.location) ? body.location : 'cupboard';
    const qty = String(body.quantity || '1').trim().slice(0, 32) || '1';
    const expiry = cleanDate(body.expiry_date);
    const lowStock = body.low_stock ? 1 : 0;
    const notes = String(body.notes || '').trim().slice(0, 200);
    const info = db.prepare(`
      INSERT INTO pantry_items (name, location, quantity, expiry_date, low_stock, notes, updated_by)
      VALUES (?, ?, ?, ?, ?, ?, ?)
    `).run(name, loc, qty, expiry, lowStock, notes, authUser.id);
    return json(res, 201, { id: Number(info.lastInsertRowid) });
  }

  const pantryMatch = pathname.match(/^\/api\/hub\/pantry\/(\d+)$/);
  if (pantryMatch && method === 'PATCH') {
    const id = Number(pantryMatch[1]);
    const ex = db.prepare('SELECT * FROM pantry_items WHERE id = ?').get(id);
    if (!ex) return json(res, 404, { error: 'Pantry item not found' });
    const body = await readJsonBody(req);
    const name = body.name !== undefined ? String(body.name).trim().slice(0, 80) : ex.name;
    if (!name) return json(res, 400, { error: 'Item name is required' });
    const loc = ['freezer', 'fridge', 'cupboard', 'supplies'].includes(body.location) ? body.location : ex.location;
    const qty = body.quantity !== undefined ? String(body.quantity).trim().slice(0, 32) : ex.quantity;
    const expiry = body.expiry_date !== undefined ? cleanDate(body.expiry_date) : ex.expiry_date;
    const lowStock = body.low_stock !== undefined ? (body.low_stock ? 1 : 0) : ex.low_stock;
    const notes = body.notes !== undefined ? String(body.notes).trim().slice(0, 200) : ex.notes;
    db.prepare(`
      UPDATE pantry_items
      SET name = ?, location = ?, quantity = ?, expiry_date = ?, low_stock = ?, notes = ?, updated_by = ?, updated_at = datetime('now')
      WHERE id = ?
    `).run(name, loc, qty, expiry, lowStock, notes, authUser.id, id);
    return json(res, 200, { ok: true });
  }

  if (pantryMatch && method === 'DELETE') {
    db.prepare('DELETE FROM pantry_items WHERE id = ?').run(Number(pantryMatch[1]));
    return json(res, 200, { ok: true });
  }

  const pantryShopMatch = pathname.match(/^\/api\/hub\/pantry\/(\d+)\/to-shopping$/);
  if (pantryShopMatch && method === 'POST') {
    const id = Number(pantryShopMatch[1]);
    const it = db.prepare('SELECT * FROM pantry_items WHERE id = ?').get(id);
    if (!it) return json(res, 404, { error: 'Pantry item not found' });
    const body = await readJsonBody(req);
    const removeFromPantry = body.remove !== false;
    const cat = it.location === 'supplies' ? 'Household' : it.location === 'freezer' ? 'Frozen' : 'Groceries';
    const existing = db.prepare(`
      SELECT id FROM shopping_items WHERE list_scope = 'shared' AND is_checked = 0 AND LOWER(name) = LOWER(?)
    `).get(it.name);
    let added = false;
    if (!existing) {
      db.prepare(`
        INSERT INTO shopping_items (list_scope, owner_user_id, name, quantity, category, notes, added_by)
        VALUES ('shared', NULL, ?, '', ?, ?, ?)
      `).run(it.name, cat, 'Restock from Pantry', authUser.id);
      added = true;
    }
    if (removeFromPantry) {
      db.prepare('DELETE FROM pantry_items WHERE id = ?').run(id);
    } else {
      db.prepare(`UPDATE pantry_items SET low_stock = 1, updated_at = datetime('now') WHERE id = ?`).run(id);
    }
    return json(res, 200, { ok: true, added, removed: removeFromPantry });
  }

  // ==========================================================================
  // 3. HOME INFO, WARRANTIES & MAINTENANCE VAULT
  // ==========================================================================
  if (method === 'GET' && pathname === '/api/hub/vault-items') {
    const items = db.prepare(`
      SELECT v.*, u.name AS updated_by_name
      FROM home_vault_items v
      LEFT JOIN users u ON u.id = v.updated_by
      ORDER BY v.category ASC, v.title COLLATE NOCASE ASC
    `).all().map(it => ({
      ...it,
      due_days_until: it.next_due_date ? diffDaysIso(today, it.next_due_date) : null,
      warranty_days_until: it.warranty_expiry ? diffDaysIso(today, it.warranty_expiry) : null,
    }));
    return json(res, 200, { today, items });
  }

  if (method === 'POST' && pathname === '/api/hub/vault-items') {
    const body = await readJsonBody(req);
    const title = String(body.title || '').trim().slice(0, 90);
    if (!title) return json(res, 400, { error: 'Title is required' });
    const category = ['maintenance', 'appliance', 'paint', 'utility'].includes(body.category) ? body.category : 'maintenance';
    const defIcon = category === 'appliance' ? '🛡️' : category === 'paint' ? '🎨' : category === 'utility' ? '🔑' : '🔧';
    const icon = String(body.icon || defIcon).trim().slice(0, 8) || defIcon;
    const info = db.prepare(`
      INSERT INTO home_vault_items
        (category, title, icon, room_or_area, brand_model, serial_or_code, last_done_date, next_due_date, warranty_expiry, contact_info, notes, updated_by)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `).run(
      category,
      title,
      icon,
      String(body.room_or_area || '').trim().slice(0, 60),
      String(body.brand_model || '').trim().slice(0, 90),
      String(body.serial_or_code || '').trim().slice(0, 90),
      cleanDate(body.last_done_date),
      cleanDate(body.next_due_date),
      cleanDate(body.warranty_expiry),
      String(body.contact_info || '').trim().slice(0, 120),
      String(body.notes || '').trim().slice(0, 500),
      authUser.id
    );
    return json(res, 201, { id: Number(info.lastInsertRowid) });
  }

  const vaultMatch = pathname.match(/^\/api\/hub\/vault-items\/(\d+)$/);
  if (vaultMatch && method === 'PATCH') {
    const id = Number(vaultMatch[1]);
    const ex = db.prepare('SELECT * FROM home_vault_items WHERE id = ?').get(id);
    if (!ex) return json(res, 404, { error: 'Home Vault item not found' });
    const body = await readJsonBody(req);
    const title = body.title !== undefined ? String(body.title).trim().slice(0, 90) : ex.title;
    if (!title) return json(res, 400, { error: 'Title is required' });
    const category = ['maintenance', 'appliance', 'paint', 'utility'].includes(body.category) ? body.category : ex.category;
    db.prepare(`
      UPDATE home_vault_items
      SET category = ?, title = ?, icon = ?, room_or_area = ?, brand_model = ?, serial_or_code = ?,
          last_done_date = ?, next_due_date = ?, warranty_expiry = ?, contact_info = ?, notes = ?,
          updated_by = ?, updated_at = datetime('now')
      WHERE id = ?
    `).run(
      category,
      title,
      body.icon !== undefined ? (String(body.icon).trim().slice(0, 8) || ex.icon) : ex.icon,
      body.room_or_area !== undefined ? String(body.room_or_area).trim().slice(0, 60) : ex.room_or_area,
      body.brand_model !== undefined ? String(body.brand_model).trim().slice(0, 90) : ex.brand_model,
      body.serial_or_code !== undefined ? String(body.serial_or_code).trim().slice(0, 90) : ex.serial_or_code,
      body.last_done_date !== undefined ? cleanDate(body.last_done_date) : ex.last_done_date,
      body.next_due_date !== undefined ? cleanDate(body.next_due_date) : ex.next_due_date,
      body.warranty_expiry !== undefined ? cleanDate(body.warranty_expiry) : ex.warranty_expiry,
      body.contact_info !== undefined ? String(body.contact_info).trim().slice(0, 120) : ex.contact_info,
      body.notes !== undefined ? String(body.notes).trim().slice(0, 500) : ex.notes,
      authUser.id,
      id
    );
    return json(res, 200, { ok: true });
  }

  if (vaultMatch && method === 'DELETE') {
    db.prepare('DELETE FROM home_vault_items WHERE id = ?').run(Number(vaultMatch[1]));
    return json(res, 200, { ok: true });
  }

  // ==========================================================================
  // 4. BILLS, SUBSCRIPTIONS & RENEWAL REMINDERS
  // ==========================================================================
  if (method === 'GET' && pathname === '/api/hub/bills') {
    const bills = db.prepare('SELECT * FROM bills WHERE is_active = 1 ORDER BY next_due_date ASC, id ASC').all()
      .map(bl => ({
        ...bl,
        auto_renew: Boolean(bl.auto_renew),
        days_until: diffDaysIso(today, bl.next_due_date),
      }));
    let monthlyTotalPence = 0;
    let annualTotalPence = 0;
    for (const bl of bills) {
      if (bl.frequency === 'monthly') {
        monthlyTotalPence += bl.amount_pence;
        annualTotalPence += bl.amount_pence * 12;
      } else if (bl.frequency === 'quarterly') {
        monthlyTotalPence += Math.round(bl.amount_pence / 3);
        annualTotalPence += bl.amount_pence * 4;
      } else if (bl.frequency === 'yearly') {
        monthlyTotalPence += Math.round(bl.amount_pence / 12);
        annualTotalPence += bl.amount_pence;
      }
    }
    return json(res, 200, { today, bills, monthly_total_pence: monthlyTotalPence, annual_total_pence: annualTotalPence });
  }

  if (method === 'POST' && pathname === '/api/hub/bills') {
    const body = await readJsonBody(req);
    const title = String(body.title || '').trim().slice(0, 80);
    const nextDue = cleanDate(body.next_due_date);
    if (!title || !nextDue) return json(res, 400, { error: 'Bill title and next due/renewal date are required' });
    const category = ['utilities', 'insurance', 'subscriptions', 'broadband', 'car', 'housing', 'other'].includes(body.category)
      ? body.category : 'utilities';
    const freq = ['monthly', 'quarterly', 'yearly', 'oneoff'].includes(body.frequency) ? body.frequency : 'monthly';
    const amountPence = Math.max(0, Math.round(Number(body.amount_pence) || 0));
    const remindDays = Math.max(0, Math.min(90, Math.round(Number(body.remind_days_before ?? 14))));
    const info = db.prepare(`
      INSERT INTO bills (title, provider, category, icon, amount_pence, frequency, next_due_date, auto_renew, remind_days_before, notes)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `).run(
      title,
      String(body.provider || '').trim().slice(0, 60),
      category,
      String(body.icon || '🧾').trim().slice(0, 8) || '🧾',
      amountPence,
      freq,
      nextDue,
      body.auto_renew ? 1 : 0,
      remindDays,
      String(body.notes || '').trim().slice(0, 240)
    );
    return json(res, 201, { id: Number(info.lastInsertRowid) });
  }

  const billMatch = pathname.match(/^\/api\/hub\/bills\/(\d+)$/);
  if (billMatch && method === 'PATCH') {
    const id = Number(billMatch[1]);
    const ex = db.prepare('SELECT * FROM bills WHERE id = ?').get(id);
    if (!ex) return json(res, 404, { error: 'Bill not found' });
    const body = await readJsonBody(req);
    const title = body.title !== undefined ? String(body.title).trim().slice(0, 80) : ex.title;
    const nextDue = body.next_due_date !== undefined ? cleanDate(body.next_due_date) : ex.next_due_date;
    if (!title || !nextDue) return json(res, 400, { error: 'Valid title and due date are required' });
    const category = ['utilities', 'insurance', 'subscriptions', 'broadband', 'car', 'housing', 'other'].includes(body.category)
      ? body.category : ex.category;
    const freq = ['monthly', 'quarterly', 'yearly', 'oneoff'].includes(body.frequency) ? body.frequency : ex.frequency;
    db.prepare(`
      UPDATE bills
      SET title = ?, provider = ?, category = ?, icon = ?, amount_pence = ?, frequency = ?,
          next_due_date = ?, auto_renew = ?, remind_days_before = ?, notes = ?
      WHERE id = ?
    `).run(
      title,
      body.provider !== undefined ? String(body.provider).trim().slice(0, 60) : ex.provider,
      category,
      body.icon !== undefined ? (String(body.icon).trim().slice(0, 8) || ex.icon) : ex.icon,
      body.amount_pence !== undefined ? Math.max(0, Math.round(Number(body.amount_pence) || 0)) : ex.amount_pence,
      freq,
      nextDue,
      body.auto_renew !== undefined ? (body.auto_renew ? 1 : 0) : ex.auto_renew,
      body.remind_days_before !== undefined ? Math.max(0, Math.min(90, Math.round(Number(body.remind_days_before) || 14))) : ex.remind_days_before,
      body.notes !== undefined ? String(body.notes).trim().slice(0, 240) : ex.notes,
      id
    );
    return json(res, 200, { ok: true });
  }

  if (billMatch && method === 'DELETE') {
    db.prepare('DELETE FROM bills WHERE id = ?').run(Number(billMatch[1]));
    return json(res, 200, { ok: true });
  }

  const billPaidMatch = pathname.match(/^\/api\/hub\/bills\/(\d+)\/mark-paid$/);
  if (billPaidMatch && method === 'POST') {
    const id = Number(billPaidMatch[1]);
    const bl = db.prepare('SELECT * FROM bills WHERE id = ?').get(id);
    if (!bl) return json(res, 404, { error: 'Bill not found' });
    if (bl.frequency === 'oneoff') {
      db.prepare('UPDATE bills SET is_active = 0 WHERE id = ?').run(id);
      return json(res, 200, { ok: true, archived: true });
    }
    let next = advanceDateByFrequency(bl.next_due_date, bl.frequency);
    let guard = 0;
    while (next <= today && guard++ < 24) {
      next = advanceDateByFrequency(next, bl.frequency);
    }
    db.prepare('UPDATE bills SET next_due_date = ? WHERE id = ?').run(next, id);
    return json(res, 200, { ok: true, next_due_date: next });
  }

  // ==========================================================================
  // 5. SHARED FAMILY EVENTS & DELIVERIES (Calendar)
  // ==========================================================================
  if (method === 'GET' && pathname === '/api/hub/events') {
    const events = db.prepare(`
      SELECT e.*, u.name AS assigned_name, u.avatar AS assigned_avatar
      FROM calendar_events e
      LEFT JOIN users u ON u.id = e.assigned_user_id
      ORDER BY e.event_date ASC, e.event_time ASC
    `).all();
    return json(res, 200, { events });
  }

  if (method === 'POST' && pathname === '/api/hub/events') {
    const body = await readJsonBody(req);
    const title = String(body.title || '').trim().slice(0, 90);
    const eventDate = cleanDate(body.event_date);
    if (!title || !eventDate) return json(res, 400, { error: 'Event title and date are required' });
    const eventType = ['event', 'delivery', 'appointment', 'guests', 'travel', 'reminder'].includes(body.event_type)
      ? body.event_type : 'event';
    const defIcon = { delivery: '📦', appointment: '🩺', guests: '👥', travel: '🚗', reminder: '📌', event: '📅' }[eventType] || '📅';
    const icon = String(body.icon || defIcon).trim().slice(0, 8) || defIcon;
    let endDate = cleanDate(body.end_date);
    if (endDate && endDate < eventDate) endDate = eventDate;
    const eventTime = String(body.event_time || '').trim().slice(0, 12);
    const assignedId = body.assigned_user_id ? Number(body.assigned_user_id) : null;
    const notes = String(body.notes || '').trim().slice(0, 260);
    const info = db.prepare(`
      INSERT INTO calendar_events (title, event_type, icon, event_date, end_date, event_time, assigned_user_id, notes, created_by)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
    `).run(title, eventType, icon, eventDate, endDate, eventTime, assignedId, notes, authUser.id);
    return json(res, 201, { id: Number(info.lastInsertRowid) });
  }

  const evMatch = pathname.match(/^\/api\/hub\/events\/(\d+)$/);
  if (evMatch && method === 'PATCH') {
    const id = Number(evMatch[1]);
    const ex = db.prepare('SELECT * FROM calendar_events WHERE id = ?').get(id);
    if (!ex) return json(res, 404, { error: 'Event not found' });
    const body = await readJsonBody(req);
    const title = body.title !== undefined ? String(body.title).trim().slice(0, 90) : ex.title;
    const eventDate = body.event_date !== undefined ? cleanDate(body.event_date) : ex.event_date;
    if (!title || !eventDate) return json(res, 400, { error: 'Title and date are required' });
    const eventType = ['event', 'delivery', 'appointment', 'guests', 'travel', 'reminder'].includes(body.event_type)
      ? body.event_type : ex.event_type;
    let endDate = body.end_date !== undefined ? cleanDate(body.end_date) : ex.end_date;
    if (endDate && endDate < eventDate) endDate = eventDate;
    db.prepare(`
      UPDATE calendar_events
      SET title = ?, event_type = ?, icon = ?, event_date = ?, end_date = ?, event_time = ?, assigned_user_id = ?, notes = ?
      WHERE id = ?
    `).run(
      title,
      eventType,
      body.icon !== undefined ? (String(body.icon).trim().slice(0, 8) || ex.icon) : ex.icon,
      eventDate,
      endDate,
      body.event_time !== undefined ? String(body.event_time).trim().slice(0, 12) : ex.event_time,
      body.assigned_user_id !== undefined ? (body.assigned_user_id ? Number(body.assigned_user_id) : null) : ex.assigned_user_id,
      body.notes !== undefined ? String(body.notes).trim().slice(0, 260) : ex.notes,
      id
    );
    return json(res, 200, { ok: true });
  }

  if (evMatch && method === 'DELETE') {
    db.prepare('DELETE FROM calendar_events WHERE id = ?').run(Number(evMatch[1]));
    return json(res, 200, { ok: true });
  }

  // ==========================================================================
  // 6. PET CARE & MEDICATION LOG
  // ==========================================================================
  if (method === 'GET' && pathname === '/api/hub/pets') {
    const pets = db.prepare('SELECT * FROM pets ORDER BY id ASC').all().map(p => {
      const logs = db.prepare(`
        SELECT l.*, u.name AS by_name, u.avatar AS by_avatar
        FROM pet_care_logs l
        LEFT JOIN users u ON u.id = l.logged_by
        WHERE l.pet_id = ?
        ORDER BY l.id DESC
        LIMIT 12
      `).all(p.id);
      const meds = db.prepare(`
        SELECT * FROM pet_meds WHERE pet_id = ? ORDER BY next_due_date ASC, id ASC
      `).all(p.id).map(m => ({ ...m, days_until: diffDaysIso(today, m.next_due_date) }));
      const todayLogs = logs.filter(l => String(l.logged_at || '').slice(0, 10) === today);
      return { ...p, logs, today_logs: todayLogs, meds };
    });
    return json(res, 200, { today, pets });
  }

  if (method === 'POST' && pathname === '/api/hub/pets') {
    const body = await readJsonBody(req);
    const name = String(body.name || '').trim().slice(0, 50);
    if (!name) return json(res, 400, { error: 'Pet name is required' });
    const species = String(body.species || 'Dog').trim().slice(0, 30) || 'Dog';
    const icon = String(body.icon || '🐶').trim().slice(0, 8) || '🐶';
    const info = db.prepare(`
      INSERT INTO pets (name, species, icon, breed, vet_contact, notes)
      VALUES (?, ?, ?, ?, ?, ?)
    `).run(
      name,
      species,
      icon,
      String(body.breed || '').trim().slice(0, 60),
      String(body.vet_contact || '').trim().slice(0, 100),
      String(body.notes || '').trim().slice(0, 260)
    );
    return json(res, 201, { id: Number(info.lastInsertRowid) });
  }

  const petMatch = pathname.match(/^\/api\/hub\/pets\/(\d+)$/);
  if (petMatch && method === 'PATCH') {
    const id = Number(petMatch[1]);
    const ex = db.prepare('SELECT * FROM pets WHERE id = ?').get(id);
    if (!ex) return json(res, 404, { error: 'Pet not found' });
    const body = await readJsonBody(req);
    db.prepare(`UPDATE pets SET name = ?, species = ?, icon = ?, breed = ?, vet_contact = ?, notes = ? WHERE id = ?`)
      .run(
        body.name !== undefined ? String(body.name).trim().slice(0, 50) : ex.name,
        body.species !== undefined ? String(body.species).trim().slice(0, 30) : ex.species,
        body.icon !== undefined ? (String(body.icon).trim().slice(0, 8) || ex.icon) : ex.icon,
        body.breed !== undefined ? String(body.breed).trim().slice(0, 60) : ex.breed,
        body.vet_contact !== undefined ? String(body.vet_contact).trim().slice(0, 100) : ex.vet_contact,
        body.notes !== undefined ? String(body.notes).trim().slice(0, 260) : ex.notes,
        id
      );
    return json(res, 200, { ok: true });
  }

  if (petMatch && method === 'DELETE') {
    db.prepare('DELETE FROM pets WHERE id = ?').run(Number(petMatch[1]));
    return json(res, 200, { ok: true });
  }

  const petLogMatch = pathname.match(/^\/api\/hub\/pets\/(\d+)\/log$/);
  if (petLogMatch && method === 'POST') {
    const petId = Number(petLogMatch[1]);
    const pet = db.prepare('SELECT * FROM pets WHERE id = ?').get(petId);
    if (!pet) return json(res, 404, { error: 'Pet not found' });
    const body = await readJsonBody(req);
    const actionType = ['breakfast', 'dinner', 'walk', 'meds', 'litter', 'vet', 'treat'].includes(body.action_type)
      ? body.action_type : 'breakfast';
    const labels = {
      breakfast: '🥣 Breakfast Fed',
      dinner: '🍖 Dinner Fed',
      walk: '🦮 Walked',
      meds: '💊 Meds Given',
      litter: '🧼 Litter / Cage Cleaned',
      vet: '🏥 Vet Visit',
      treat: '🦴 Treat / Water',
    };
    const label = String(body.label || labels[actionType] || actionType).trim().slice(0, 60);
    const note = String(body.note || '').trim().slice(0, 160);
    const actorId = body.logged_by_user_id ? Number(body.logged_by_user_id) : authUser.id;
    const info = db.prepare(`
      INSERT INTO pet_care_logs (pet_id, action_type, label, note, logged_by)
      VALUES (?, ?, ?, ?, ?)
    `).run(petId, actionType, label, note, actorId);
    logActivity(actorId, 'pet_care', `${pet.icon} ${pet.name}: ${label}${note ? ` (${note})` : ''}`, 0, { pet_id: petId, action_type: actionType });
    return json(res, 201, { id: Number(info.lastInsertRowid) });
  }

  const petMedCreateMatch = pathname.match(/^\/api\/hub\/pets\/(\d+)\/meds$/);
  if (petMedCreateMatch && method === 'POST') {
    const petId = Number(petMedCreateMatch[1]);
    if (!db.prepare('SELECT id FROM pets WHERE id = ?').get(petId)) return json(res, 404, { error: 'Pet not found' });
    const body = await readJsonBody(req);
    const title = String(body.title || '').trim().slice(0, 80);
    const nextDue = cleanDate(body.next_due_date);
    if (!title || !nextDue) return json(res, 400, { error: 'Medication title and next due date are required' });
    const intervalDays = Math.max(1, Math.min(730, Math.round(Number(body.interval_days) || 30)));
    const info = db.prepare(`
      INSERT INTO pet_meds (pet_id, title, interval_days, last_given_date, next_due_date, notes)
      VALUES (?, ?, ?, ?, ?, ?)
    `).run(petId, title, intervalDays, cleanDate(body.last_given_date), nextDue, String(body.notes || '').trim().slice(0, 180));
    return json(res, 201, { id: Number(info.lastInsertRowid) });
  }

  const petMedDelMatch = pathname.match(/^\/api\/hub\/pet-meds\/(\d+)$/);
  if (petMedDelMatch && method === 'DELETE') {
    db.prepare('DELETE FROM pet_meds WHERE id = ?').run(Number(petMedDelMatch[1]));
    return json(res, 200, { ok: true });
  }

  const petMedGiveMatch = pathname.match(/^\/api\/hub\/pet-meds\/(\d+)\/give$/);
  if (petMedGiveMatch && method === 'POST') {
    const id = Number(petMedGiveMatch[1]);
    const med = db.prepare(`
      SELECT m.*, p.name AS pet_name, p.icon AS pet_icon
      FROM pet_meds m JOIN pets p ON p.id = m.pet_id WHERE m.id = ?
    `).get(id);
    if (!med) return json(res, 404, { error: 'Medication schedule not found' });
    const nextDue = addDaysIso(today, Math.max(1, Number(med.interval_days) || 30));
    db.prepare('UPDATE pet_meds SET last_given_date = ?, next_due_date = ? WHERE id = ?').run(today, nextDue, id);
    db.prepare(`
      INSERT INTO pet_care_logs (pet_id, action_type, label, note, logged_by)
      VALUES (?, 'meds', ?, ?, ?)
    `).run(med.pet_id, `💊 ${med.title}`, `Next due ${nextDue}`, authUser.id);
    return json(res, 200, { ok: true, last_given_date: today, next_due_date: nextDue });
  }

  // ==========================================================================
  // 7. BIRTHDAYS, ANNIVERSARIES & SECRET GIFT IDEAS
  // ==========================================================================
  if (method === 'GET' && pathname === '/api/hub/occasions') {
    const occs = db.prepare('SELECT * FROM occasions').all().map(o => {
      const calc = getNextOccasionDate(o, today);
      // Strictly enforce secret gift privacy server-side: private ideas are ONLY visible to their author!
      const gifts = db.prepare(`
        SELECT g.*, u.name AS author_name, u.avatar AS author_avatar
        FROM occasion_gifts g
        LEFT JOIN users u ON u.id = g.author_user_id
        WHERE g.occasion_id = ? AND (g.is_private = 0 OR g.author_user_id = ?)
        ORDER BY g.is_bought ASC, g.id DESC
      `).all(o.id, authUser.id).map(g => ({
        ...g,
        is_bought: Boolean(g.is_bought),
        is_private: Boolean(g.is_private),
        is_mine: Number(g.author_user_id) === Number(authUser.id),
      }));
      return { ...o, ...calc, gifts };
    }).sort((a, b) => a.days_until - b.days_until || a.title.localeCompare(b.title));
    return json(res, 200, { today, occasions: occs });
  }

  if (method === 'POST' && pathname === '/api/hub/occasions') {
    const body = await readJsonBody(req);
    const title = String(body.title || '').trim().slice(0, 80);
    const month = Math.max(1, Math.min(12, Math.round(Number(body.month) || 0)));
    const day = Math.max(1, Math.min(31, Math.round(Number(body.day) || 0)));
    if (!title || !month || !day) return json(res, 400, { error: 'Title, month, and day are required' });
    const type = ['birthday', 'anniversary', 'special'].includes(body.occasion_type) ? body.occasion_type : 'birthday';
    const defIcon = type === 'anniversary' ? '💍' : type === 'special' ? '🎉' : '🎂';
    const birthYear = body.birth_year ? Math.max(1900, Math.min(2099, Math.round(Number(body.birth_year)))) : null;
    const info = db.prepare(`
      INSERT INTO occasions (title, person_name, occasion_type, icon, month, day, birth_year, notes)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?)
    `).run(
      title,
      String(body.person_name || title).trim().slice(0, 60),
      type,
      String(body.icon || defIcon).trim().slice(0, 8) || defIcon,
      month,
      day,
      birthYear,
      String(body.notes || '').trim().slice(0, 220)
    );
    return json(res, 201, { id: Number(info.lastInsertRowid) });
  }

  const occMatch = pathname.match(/^\/api\/hub\/occasions\/(\d+)$/);
  if (occMatch && method === 'DELETE') {
    db.prepare('DELETE FROM occasions WHERE id = ?').run(Number(occMatch[1]));
    return json(res, 200, { ok: true });
  }

  const occGiftCreateMatch = pathname.match(/^\/api\/hub\/occasions\/(\d+)\/gifts$/);
  if (occGiftCreateMatch && method === 'POST') {
    const occId = Number(occGiftCreateMatch[1]);
    if (!db.prepare('SELECT id FROM occasions WHERE id = ?').get(occId)) return json(res, 404, { error: 'Occasion not found' });
    const body = await readJsonBody(req);
    const idea = String(body.idea || '').trim().slice(0, 140);
    if (!idea) return json(res, 400, { error: 'Gift idea is required' });
    const isPrivate = body.is_private === false ? 0 : 1; // Private by default!
    const info = db.prepare(`
      INSERT INTO occasion_gifts (occasion_id, author_user_id, idea, price_hint, link_url, is_bought, is_private)
      VALUES (?, ?, ?, ?, ?, 0, ?)
    `).run(
      occId,
      authUser.id,
      idea,
      String(body.price_hint || '').trim().slice(0, 30),
      String(body.link_url || '').trim().slice(0, 300),
      isPrivate
    );
    return json(res, 201, { id: Number(info.lastInsertRowid) });
  }

  const giftMatch = pathname.match(/^\/api\/hub\/occasion-gifts\/(\d+)$/);
  if (giftMatch && method === 'PATCH') {
    const id = Number(giftMatch[1]);
    const g = db.prepare('SELECT * FROM occasion_gifts WHERE id = ?').get(id);
    if (!g) return json(res, 404, { error: 'Gift idea not found' });
    if (g.is_private && Number(g.author_user_id) !== Number(authUser.id)) {
      return json(res, 403, { error: 'Only the author can update this private gift idea' });
    }
    const body = await readJsonBody(req);
    const isBought = body.is_bought !== undefined ? (body.is_bought ? 1 : 0) : g.is_bought;
    db.prepare('UPDATE occasion_gifts SET is_bought = ? WHERE id = ?').run(isBought, id);
    return json(res, 200, { ok: true });
  }

  if (giftMatch && method === 'DELETE') {
    const id = Number(giftMatch[1]);
    const g = db.prepare('SELECT * FROM occasion_gifts WHERE id = ?').get(id);
    if (!g) return json(res, 404, { error: 'Gift idea not found' });
    if (Number(g.author_user_id) !== Number(authUser.id) && !isAdmin) {
      return json(res, 403, { error: 'Cannot delete another user’s gift idea' });
    }
    db.prepare('DELETE FROM occasion_gifts WHERE id = ?').run(id);
    return json(res, 200, { ok: true });
  }

  // ==========================================================================
  // 8. REUSABLE HOLIDAY & TRIP CHECKLISTS
  // ==========================================================================
  if (method === 'GET' && pathname === '/api/hub/checklists') {
    const lists = db.prepare('SELECT * FROM trip_checklists ORDER BY id ASC').all().map(cl => {
      const items = db.prepare(`
        SELECT * FROM trip_checklist_items WHERE checklist_id = ? ORDER BY is_checked ASC, sort_order ASC, id ASC
      `).all(cl.id).map(it => ({ ...it, is_checked: Boolean(it.is_checked) }));
      return {
        ...cl,
        items,
        checked_count: items.filter(i => i.is_checked).length,
        total_count: items.length,
      };
    });
    return json(res, 200, { checklists: lists });
  }

  if (method === 'POST' && pathname === '/api/hub/checklists') {
    const body = await readJsonBody(req);
    const title = String(body.title || '').trim().slice(0, 80);
    if (!title) return json(res, 400, { error: 'Checklist title is required' });
    const icon = String(body.icon || '✈️').trim().slice(0, 8) || '✈️';
    const notes = String(body.notes || '').trim().slice(0, 200);
    const info = db.prepare('INSERT INTO trip_checklists (title, icon, notes) VALUES (?, ?, ?)').run(title, icon, notes);
    const clId = Number(info.lastInsertRowid);
    if (Array.isArray(body.items)) {
      const ins = db.prepare('INSERT INTO trip_checklist_items (checklist_id, label, category, sort_order) VALUES (?, ?, ?, ?)');
      body.items.forEach((it, idx) => {
        const lbl = String(typeof it === 'string' ? it : it?.label || '').trim().slice(0, 120);
        const cat = String(typeof it === 'string' ? 'General' : it?.category || 'General').trim().slice(0, 30) || 'General';
        if (lbl) ins.run(clId, lbl, cat, idx);
      });
    }
    return json(res, 201, { id: clId });
  }

  const clMatch = pathname.match(/^\/api\/hub\/checklists\/(\d+)$/);
  if (clMatch && method === 'DELETE') {
    db.prepare('DELETE FROM trip_checklists WHERE id = ?').run(Number(clMatch[1]));
    return json(res, 200, { ok: true });
  }

  const clResetMatch = pathname.match(/^\/api\/hub\/checklists\/(\d+)\/reset$/);
  if (clResetMatch && method === 'POST') {
    db.prepare('UPDATE trip_checklist_items SET is_checked = 0 WHERE checklist_id = ?').run(Number(clResetMatch[1]));
    return json(res, 200, { ok: true });
  }

  const clItemAddMatch = pathname.match(/^\/api\/hub\/checklists\/(\d+)\/items$/);
  if (clItemAddMatch && method === 'POST') {
    const clId = Number(clItemAddMatch[1]);
    if (!db.prepare('SELECT id FROM trip_checklists WHERE id = ?').get(clId)) return json(res, 404, { error: 'Checklist not found' });
    const body = await readJsonBody(req);
    const label = String(body.label || '').trim().slice(0, 120);
    if (!label) return json(res, 400, { error: 'Item label is required' });
    const category = String(body.category || 'General').trim().slice(0, 30) || 'General';
    const info = db.prepare('INSERT INTO trip_checklist_items (checklist_id, label, category) VALUES (?, ?, ?)').run(clId, label, category);
    return json(res, 201, { id: Number(info.lastInsertRowid) });
  }

  const clItemMatch = pathname.match(/^\/api\/hub\/checklist-items\/(\d+)$/);
  if (clItemMatch && method === 'PATCH') {
    const id = Number(clItemMatch[1]);
    const it = db.prepare('SELECT * FROM trip_checklist_items WHERE id = ?').get(id);
    if (!it) return json(res, 404, { error: 'Checklist item not found' });
    const body = await readJsonBody(req);
    const isChecked = body.is_checked !== undefined ? (body.is_checked ? 1 : 0) : (it.is_checked ? 0 : 1);
    db.prepare('UPDATE trip_checklist_items SET is_checked = ? WHERE id = ?').run(isChecked, id);
    return json(res, 200, { ok: true, is_checked: Boolean(isChecked) });
  }

  if (clItemMatch && method === 'DELETE') {
    db.prepare('DELETE FROM trip_checklist_items WHERE id = ?').run(Number(clItemMatch[1]));
    return json(res, 200, { ok: true });
  }

  return false;
}

module.exports = {
  handleHouseholdHubApi,
  getHubItemsForMonth,
  getHubOverviewSummary,
};
