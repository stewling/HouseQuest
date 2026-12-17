'use strict';

// ============================================================================
// HouseQuest Everyday Household Hub Frontend Module
// - Home Hub Tab: Bin Days, Bills & Renewals, Home Vault, Birthdays & Secret Gifts,
//   Reusable Trip Checklists, and Toggleable Pet Care & Meds Log
// - Meal Planner Sub-Tab: Pantry & Freezer Inventory (Use-By Alerts + 1-Tap Restock)
// - Calendar Add-On: Family Events, Deliveries, Bins, Bills, Birthdays, Maintenance & Pet Meds
// - Overview Add-On: Compact "Household Radar" Strip
// ============================================================================

const hubState = {
  subTab: 'bills', // bills | bins | vault | occasions | checklists | pets
  loaded: {},
  bins: [],
  bills: [],
  billsSummary: { monthly: 0, annual: 0 },
  billsFilter: 'all',
  vaultItems: [],
  vaultFilter: 'all',
  vaultSearch: '',
  occasions: [],
  expandedOccasionIds: new Set(),
  checklists: [],
  activeChecklistId: null,
  pets: [],
  pantry: [],
  pantryFilter: 'all',
  pantrySearch: '',
  mealsSubTab: 'plan', // plan | recipes | pantry
  recipeSearch: '',
  recipeCategory: 'all',
};

function isPetCareEnabled() {
  return state.data?.pet_care_enabled !== false;
}

async function fetchHubSubTab(subTab = hubState.subTab) {
  try {
    if (subTab === 'bins') {
      const r = await api('/api/hub/bins');
      hubState.bins = r.bins || [];
    } else if (subTab === 'bills') {
      const r = await api('/api/hub/bills');
      hubState.bills = r.bills || [];
      hubState.billsSummary = { monthly: r.monthly_total_pence || 0, annual: r.annual_total_pence || 0 };
    } else if (subTab === 'vault') {
      const r = await api('/api/hub/vault-items');
      hubState.vaultItems = r.items || [];
    } else if (subTab === 'occasions') {
      const r = await api('/api/hub/occasions');
      hubState.occasions = r.occasions || [];
    } else if (subTab === 'checklists') {
      const r = await api('/api/hub/checklists');
      hubState.checklists = r.checklists || [];
      if (!hubState.activeChecklistId && hubState.checklists.length) {
        hubState.activeChecklistId = hubState.checklists[0].id;
      } else if (hubState.activeChecklistId && !hubState.checklists.some(c => c.id === hubState.activeChecklistId)) {
        hubState.activeChecklistId = hubState.checklists[0]?.id || null;
      }
    } else if (subTab === 'pets') {
      const r = await api('/api/hub/pets');
      hubState.pets = r.pets || [];
    }
    hubState.loaded[subTab] = true;
  } catch (err) {
    toast(err.message, 'error');
  }
}

async function fetchPantry() {
  try {
    const r = await api('/api/hub/pantry');
    hubState.pantry = r.items || [];
    hubState.loaded.pantry = true;
  } catch (err) {
    toast(err.message, 'error');
  }
}

async function setHubSubTab(tab) {
  hubState.subTab = tab;
  await fetchHubSubTab(tab);
  renderCurrentTab();
}

async function openHomeHubSection(subTab) {
  hubState.subTab = subTab;
  await switchTab('homehub');
}

async function setMealsSubTab(subTab) {
  hubState.mealsSubTab = subTab;
  if (subTab === 'pantry') await fetchPantry();
  renderCurrentTab();
}

function fmtDaysCountdown(days) {
  if (days === null || days === undefined) return '';
  if (days < 0) return `${Math.abs(days)}d overdue`;
  if (days === 0) return 'Today!';
  if (days === 1) return 'Tomorrow';
  return `In ${days}d`;
}

// ============================================================================
// MAIN HOME HUB VIEW
// ============================================================================
function renderHomeHubView() {
  const petsOn = isPetCareEnabled();
  if (!petsOn && hubState.subTab === 'pets') hubState.subTab = 'bills';

  const tabs = [
    { id: 'bills',      icon: '🧾', label: 'Bills & Renewals' },
    { id: 'bins',       icon: '🗑️', label: 'Bin Days' },
    { id: 'vault',      icon: '🏠', label: 'Home Vault' },
    { id: 'occasions',  icon: '🎂', label: 'Birthdays & Gifts' },
    { id: 'checklists', icon: '✈️', label: 'Trip Checklists' },
  ];
  if (petsOn) tabs.push({ id: 'pets', icon: '🐾', label: 'Pet Care' });

  const cur = hubState.subTab;
  if (!hubState.loaded[cur]) {
    fetchHubSubTab(cur).then(() => renderCurrentTab());
    return `<div class="card" style="padding:36px;text-align:center;">Loading Home Hub…</div>`;
  }

  let bodyHtml = '';
  if (cur === 'bins') bodyHtml = renderHubBinsSection();
  else if (cur === 'bills') bodyHtml = renderHubBillsSection();
  else if (cur === 'vault') bodyHtml = renderHubVaultSection();
  else if (cur === 'occasions') bodyHtml = renderHubOccasionsSection();
  else if (cur === 'checklists') bodyHtml = renderHubChecklistsSection();
  else if (cur === 'pets') bodyHtml = renderHubPetsSection();

  return `
    <div class="section-head">
      <div>
        <h1 class="section-title">🏡 Home Hub</h1>
        <p class="section-sub">Everyday household essentials — bin days, renewals, warranties, birthdays, trip checklists${petsOn ? ' &amp; pet care' : ''}.</p>
      </div>
    </div>

    <div class="hub-subtab-bar">
      ${tabs.map(t => `
        <button type="button" class="hub-subtab-btn ${cur === t.id ? 'active' : ''}" onclick="setHubSubTab('${t.id}')">
          <span>${t.icon}</span><span>${t.label}</span>
        </button>
      `).join('')}
    </div>

    ${bodyHtml}
  `;
}

// ============================================================================
// 1. BIN DAY & RECYCLING SCHEDULE
// ============================================================================
function renderHubBinsSection() {
  const bins = hubState.bins || [];
  const freqLabel = { weekly: 'Every Week', fortnightly: 'Every 2 Weeks', '3weekly': 'Every 3 Weeks', monthly: 'Monthly' };
  const tonightBins = bins.filter(b => b.days_until === 1);
  const todayBins = bins.filter(b => b.days_until === 0);

  return `
    ${tonightBins.length ? `
      <div class="promo-banner" style="margin-bottom:14px;border-color:rgba(245,158,11,0.55);background:var(--chip-gold-bg);">
        <div>
          <div style="font-weight:800;">🌙 Put Out Tonight for Tomorrow’s Collection!</div>
          <div class="muted-xs">${tonightBins.map(b => `${esc(b.icon)} ${esc(b.name)}`).join(' • ')}</div>
        </div>
      </div>
    ` : ''}
    ${todayBins.length ? `
      <div class="promo-banner" style="margin-bottom:14px;border-color:rgba(34,197,94,0.55);background:var(--chip-green-bg);">
        <div>
          <div style="font-weight:800;">🚛 Bin Collection Day Today!</div>
          <div class="muted-xs">${todayBins.map(b => `${esc(b.icon)} ${esc(b.name)}`).join(' • ')}</div>
        </div>
      </div>
    ` : ''}

    <div class="card">
      <div style="display:flex;justify-content:space-between;align-items:center;gap:10px;flex-wrap:wrap;margin-bottom:14px;">
        <div>
          <h2 style="font-size:1.1rem;font-weight:800;margin:0;">🗑️ Bin &amp; Recycling Schedule</h2>
          <div class="muted-xs">Collections appear automatically on your Calendar &amp; Overview Dashboard.</div>
        </div>
        <button type="button" class="btn btn-primary btn-sm" onclick="openBinModal(null)">+ Add Bin Collection</button>
      </div>

      ${!bins.length ? `
        <div class="muted-xs" style="text-align:center;padding:28px 12px;">
          No bin schedules added yet. Add your Black Waste, Recycling, Garden, or Food Caddy collections so you never miss bin night!
        </div>
      ` : `
        <div class="hub-card-grid">
          ${bins.map(b => {
            const urgentCls = b.days_until === 0 ? 'status-fulfilled' : b.days_until === 1 ? 'status-pending' : 'status-refunded';
            const badgeText = b.days_until === 0 ? '🚛 Today' : b.days_until === 1 ? '🌙 Put Out Tonight' : `In ${b.days_until} days`;
            return `
              <div class="hub-item-card" style="border-left:4px solid ${esc(b.color || '#64748b')};">
                <div style="display:flex;justify-content:space-between;align-items:flex-start;gap:8px;">
                  <div style="display:flex;align-items:center;gap:8px;">
                    <span style="font-size:1.5rem;">${esc(b.icon)}</span>
                    <div>
                      <div style="font-weight:800;">${esc(b.name)}</div>
                      <div class="muted-xs">${esc(freqLabel[b.frequency] || b.frequency)}</div>
                    </div>
                  </div>
                  <span class="status-badge ${urgentCls}">${badgeText}</span>
                </div>
                <div style="margin-top:10px;font-size:0.84rem;">
                  Next: <strong>${esc(formatFriendlyDate(b.next_date))}</strong>
                </div>
                ${(b.upcoming_dates || []).length > 1 ? `
                  <div class="muted-xs" style="margin-top:4px;">
                    Following: ${b.upcoming_dates.slice(1, 4).map(d => formatFriendlyDate(d)).join(' • ')}
                  </div>
                ` : ''}
                ${b.notes ? `<div class="muted-xs" style="margin-top:5px;">📝 ${esc(b.notes)}</div>` : ''}
                <div style="display:flex;gap:6px;margin-top:10px;">
                  <button type="button" class="btn btn-xs" onclick="openBinModal(${b.id})">✏️ Edit</button>
                  <button type="button" class="btn btn-danger btn-xs" onclick="deleteBinSchedule(${b.id})">✕ Remove</button>
                </div>
              </div>
            `;
          }).join('')}
        </div>
      `}
    </div>
  `;
}

function openBinModal(binId) {
  const ex = binId ? hubState.bins.find(b => b.id === binId) : null;
  const presets = [
    { name: 'Black Waste Bin', icon: '⬛', color: '#334155', freq: 'fortnightly', notes: 'General household waste' },
    { name: 'Blue Recycling Bin', icon: '♻️', color: '#0284c7', freq: 'fortnightly', notes: 'Tins, cans, glass & mixed recycling' },
    { name: 'Cardboard', icon: '📦', color: '#b45309', freq: 'fortnightly', notes: 'Flattened cardboard boxes & sleeves' },
    { name: 'Paper', icon: '📰', color: '#6366f1', freq: 'fortnightly', notes: 'Newspapers, magazines, letters & junk mail' },
    { name: 'Plastic Bags', icon: '🛍️', color: '#ec4899', freq: 'fortnightly', notes: 'Plastic bags, bottles, tubs & film' },
    { name: 'Green Garden Bin', icon: '🌿', color: '#16a34a', freq: 'fortnightly', notes: 'Grass cuttings, leaves & garden waste' },
    { name: 'Food Waste Caddy', icon: '🍎', color: '#ea580c', freq: 'weekly', notes: 'Kitchen food scraps' },
  ];
  openModal(`
    <h2 style="font-family:'Space Grotesk',sans-serif;margin-bottom:10px;">${ex ? '✏️ Edit Bin Schedule' : '🗑️ Add Bin Collection'}</h2>
    ${!ex ? `
      <div style="display:flex;gap:6px;flex-wrap:wrap;margin-bottom:12px;">
        ${presets.map(p => `
          <button type="button" class="btn btn-xs"
                  data-name="${esc(p.name)}" data-icon="${esc(p.icon)}" data-color="${esc(p.color)}" data-freq="${esc(p.freq)}" data-notes="${esc(p.notes || '')}"
                  onclick="fillBinPreset(this.dataset.name, this.dataset.icon, this.dataset.color, this.dataset.freq, this.dataset.notes)">
            ${p.icon} ${esc(p.name)}
          </button>
        `).join('')}
      </div>
    ` : ''}
    <form onsubmit="submitBinModal(event, ${ex ? ex.id : 'null'})">
      <div class="form-row">
        <div class="form-group">
          <label>Bin / Bag Name *</label>
          <input id="bin-name-in" name="name" value="${esc(ex?.name || '')}" placeholder="e.g. Cardboard, Paper, Plastic Bags..." required maxlength="60" />
        </div>
        <div class="form-group">
          <label>Icon &amp; Colour</label>
          <div style="display:flex;gap:6px;">
            <input id="bin-icon-in" name="icon" value="${esc(ex?.icon || '🗑️')}" style="width:64px;text-align:center;" maxlength="8" />
            <input id="bin-color-in" name="color" type="color" value="${esc(ex?.color || '#0284c7')}" style="height:42px;padding:4px;" />
          </div>
        </div>
      </div>
      <div class="form-row">
        <div class="form-group">
          <label>Collection Cycle</label>
          <select id="bin-freq-in" name="frequency">
            <option value="weekly" ${ex?.frequency === 'weekly' ? 'selected' : ''}>Weekly (Every 7 days)</option>
            <option value="fortnightly" ${(!ex || ex?.frequency === 'fortnightly') ? 'selected' : ''}>Fortnightly (Every 2 weeks)</option>
            <option value="3weekly" ${ex?.frequency === '3weekly' ? 'selected' : ''}>Every 3 Weeks</option>
            <option value="monthly" ${ex?.frequency === 'monthly' ? 'selected' : ''}>Monthly (Same day of month)</option>
          </select>
        </div>
        <div class="form-group">
          <label>Next Collection Date *</label>
          ${renderDatePickerField('anchor_date', ex?.next_date || ex?.anchor_date || isoDateOffset(1), true)}
        </div>
      </div>
      <div class="form-group">
        <label>Notes (optional)</label>
        <input id="bin-notes-in" name="notes" value="${esc(ex?.notes || '')}" placeholder="e.g. Cardboard, paper, plastic bags, tins..." maxlength="200" />
      </div>
      <div style="display:flex;justify-content:flex-end;gap:8px;margin-top:14px;">
        <button type="button" class="btn" onclick="closeModal()">Cancel</button>
        <button type="submit" class="btn btn-primary">${ex ? 'Save Changes' : 'Add Bin'}</button>
      </div>
    </form>
  `);
}

function fillBinPreset(name, icon, color, freq, notes = '') {
  const n = document.getElementById('bin-name-in');
  const i = document.getElementById('bin-icon-in');
  const c = document.getElementById('bin-color-in');
  const f = document.getElementById('bin-freq-in');
  const nt = document.getElementById('bin-notes-in');
  if (n) n.value = name;
  if (i) i.value = icon;
  if (c) c.value = color;
  if (f) f.value = freq;
  if (nt) nt.value = notes;
}

async function submitBinModal(e, id) {
  e.preventDefault();
  const fd = new FormData(e.target);
  const payload = {
    name: fd.get('name'),
    icon: fd.get('icon'),
    color: fd.get('color'),
    frequency: fd.get('frequency'),
    anchor_date: fd.get('anchor_date'),
    notes: fd.get('notes'),
  };
  try {
    await api(id ? `/api/hub/bins/${id}` : '/api/hub/bins', {
      method: id ? 'PATCH' : 'POST',
      body: JSON.stringify(payload),
    });
    closeModal();
    toast(id ? 'Bin schedule updated!' : '🗑️ Bin schedule added!', 'gold');
    await fetchHubSubTab('bins');
    renderCurrentTab();
  } catch (err) {
    toast(err.message, 'error');
  }
}

async function deleteBinSchedule(id) {
  if (!confirm('Remove this bin schedule?')) return;
  try {
    await api(`/api/hub/bins/${id}`, { method: 'DELETE' });
    toast('Bin schedule removed.');
    await fetchHubSubTab('bins');
    renderCurrentTab();
  } catch (err) {
    toast(err.message, 'error');
  }
}

// ============================================================================
// 2. BILLS, SUBSCRIPTIONS & RENEWAL REMINDERS
// ============================================================================
function renderHubBillsSection() {
  const all = hubState.bills || [];
  const f = hubState.billsFilter || 'all';
  const filtered = f === 'all' ? all : all.filter(b => b.category === f);
  const cats = [
    { id: 'all', label: 'All' },
    { id: 'utilities', label: '⚡ Utilities' },
    { id: 'insurance', label: '🛡️ Insurance' },
    { id: 'broadband', label: '🌐 Broadband/Phone' },
    { id: 'subscriptions', label: '📺 Subscriptions' },
    { id: 'car', label: '🚗 Car / MOT' },
    { id: 'housing', label: '🏡 Housing' },
    { id: 'other', label: '📌 Other' },
  ];
  const freqLbl = { monthly: '/mo', quarterly: '/qtr', yearly: '/yr', oneoff: 'one-off' };

  return `
    <div class="stats-row" style="margin-bottom:14px;">
      <div class="stat-tile">
        <div class="stat-tile-label">Est. Monthly Bills</div>
        <div class="stat-tile-val mono" style="color:var(--text-gold);">${gbp(hubState.billsSummary.monthly)}</div>
      </div>
      <div class="stat-tile">
        <div class="stat-tile-label">Est. Annual Total</div>
        <div class="stat-tile-val mono">${gbp(hubState.billsSummary.annual)}</div>
      </div>
      <div class="stat-tile">
        <div class="stat-tile-label">Due Within 14 Days</div>
        <div class="stat-tile-val mono" style="color:var(--text-red);">${all.filter(b => b.days_until <= 14).length}</div>
      </div>
    </div>

    <div class="card">
      <div style="display:flex;justify-content:space-between;align-items:center;gap:10px;flex-wrap:wrap;margin-bottom:12px;">
        <div>
          <h2 style="font-size:1.1rem;font-weight:800;margin:0;">🧾 Bills, Subscriptions &amp; Renewals</h2>
          <div class="muted-xs">Never get caught by an auto-renewal — due dates appear on your Calendar &amp; Overview.</div>
        </div>
        <button type="button" class="btn btn-primary btn-sm" onclick="openBillModal(null)">+ Add Bill / Renewal</button>
      </div>

      <div style="display:flex;gap:6px;flex-wrap:wrap;margin-bottom:14px;">
        ${cats.map(c => `
          <button type="button" class="btn btn-xs ${f === c.id ? 'btn-gold' : ''}" onclick="hubState.billsFilter='${c.id}';renderCurrentTab();">${c.label}</button>
        `).join('')}
      </div>

      ${!filtered.length ? `
        <div class="muted-xs" style="text-align:center;padding:24px 12px;">No bills or renewals tracked yet. Add insurance renewals, broadband end dates, MOT, or subscriptions!</div>
      ` : `
        <div class="cal-agenda-list">
          ${filtered.map(b => {
            const isSoon = b.days_until <= (b.remind_days_before || 14);
            const isOverdue = b.days_until < 0;
            const badgeStyle = isOverdue ? 'background:var(--chip-red-bg);color:var(--text-red);' : isSoon ? '' : '';
            const badgeCls = isOverdue ? '' : isSoon ? 'status-pending' : 'status-refunded';
            return `
              <div class="cal-agenda-row" style="${isOverdue ? 'border-color:rgba(239,68,68,0.55);' : isSoon ? 'border-color:rgba(245,158,11,0.45);' : ''}">
                <div style="min-width:0;flex:1;">
                  <div style="font-weight:800;display:flex;align-items:center;gap:6px;flex-wrap:wrap;">
                    <span>${esc(b.icon)} ${esc(b.title)}</span>
                    <span class="status-badge ${badgeCls}" style="${badgeStyle}">${fmtDaysCountdown(b.days_until)}</span>
                    ${b.auto_renew ? `<span class="tag-pill tag-daily" style="font-size:0.65rem;">🔄 Auto-Renews</span>` : ''}
                  </div>
                  <div class="muted-xs" style="margin-top:3px;">
                    ${b.provider ? `${esc(b.provider)} • ` : ''}Due <strong>${esc(formatFriendlyDate(b.next_due_date))}</strong>
                    ${b.amount_pence ? ` • <strong class="mono" style="color:var(--text-gold);">${gbp(b.amount_pence)}</strong> ${freqLbl[b.frequency] || ''}` : ` • ${esc(b.frequency)}`}
                    ${b.notes ? ` • ${esc(b.notes)}` : ''}
                  </div>
                </div>
                <div style="display:flex;gap:5px;flex-wrap:wrap;flex-shrink:0;">
                  <button type="button" class="btn btn-green btn-xs" onclick="markBillPaid(${b.id})" title="Mark paid &amp; advance to next due date">✓ Paid / Renewed</button>
                  <button type="button" class="btn btn-xs" onclick="openBillModal(${b.id})">✏️</button>
                  <button type="button" class="btn btn-danger btn-xs" onclick="deleteBill(${b.id})">✕</button>
                </div>
              </div>
            `;
          }).join('')}
        </div>
      `}
    </div>
  `;
}

function openBillModal(billId) {
  const ex = billId ? hubState.bills.find(b => b.id === billId) : null;
  openModal(`
    <h2 style="font-family:'Space Grotesk',sans-serif;margin-bottom:12px;">${ex ? '✏️ Edit Bill / Renewal' : '🧾 Add Bill or Renewal'}</h2>
    <form onsubmit="submitBillModal(event, ${ex ? ex.id : 'null'})">
      <div class="form-row">
        <div class="form-group">
          <label>Title *</label>
          <input name="title" value="${esc(ex?.title || '')}" placeholder="e.g. Car Insurance Renewal" required maxlength="80" />
        </div>
        <div class="form-group">
          <label>Provider (optional)</label>
          <input name="provider" value="${esc(ex?.provider || '')}" placeholder="e.g. Admiral, Octopus, Virgin" maxlength="60" />
        </div>
      </div>
      <div class="form-row">
        <div class="form-group">
          <label>Category</label>
          <select name="category">
            ${['utilities', 'insurance', 'broadband', 'subscriptions', 'car', 'housing', 'other'].map(c =>
              `<option value="${c}" ${ex?.category === c ? 'selected' : ''}>${c.charAt(0).toUpperCase() + c.slice(1)}</option>`
            ).join('')}
          </select>
        </div>
        <div class="form-group">
          <label>Amount (£)</label>
          <input name="amount_gbp" type="number" step="0.01" min="0" value="${ex ? (ex.amount_pence / 100).toFixed(2) : ''}" placeholder="e.g. 42.50" />
        </div>
      </div>
      <div class="form-row">
        <div class="form-group">
          <label>Frequency</label>
          <select name="frequency">
            <option value="monthly" ${(!ex || ex.frequency === 'monthly') ? 'selected' : ''}>Monthly</option>
            <option value="quarterly" ${ex?.frequency === 'quarterly' ? 'selected' : ''}>Quarterly (Every 3 months)</option>
            <option value="yearly" ${ex?.frequency === 'yearly' ? 'selected' : ''}>Yearly / Annual Renewal</option>
            <option value="oneoff" ${ex?.frequency === 'oneoff' ? 'selected' : ''}>One-Off</option>
          </select>
        </div>
        <div class="form-group">
          <label>Next Due / Renewal Date *</label>
          ${renderDatePickerField('next_due_date', ex?.next_due_date || isoDateOffset(14), true)}
        </div>
      </div>
      <div class="form-row">
        <div class="form-group">
          <label>Alert Days Before</label>
          <input name="remind_days_before" type="number" min="1" max="90" value="${ex?.remind_days_before ?? 14}" />
        </div>
        <div class="form-group">
          <label>Icon</label>
          <input name="icon" value="${esc(ex?.icon || '🧾')}" maxlength="8" />
        </div>
      </div>
      <label style="display:flex;align-items:center;gap:8px;font-size:0.84rem;font-weight:700;margin:4px 0 10px;cursor:pointer;">
        <input type="checkbox" name="auto_renew" value="1" ${(!ex || ex.auto_renew) ? 'checked' : ''} style="width:auto;" />
        🔄 Auto-Renews (flag so we remember to shop around before it renews!)
      </label>
      <div class="form-group">
        <label>Notes (optional)</label>
        <input name="notes" value="${esc(ex?.notes || '')}" placeholder="e.g. Contract ends — call to haggle" maxlength="240" />
      </div>
      <div style="display:flex;justify-content:flex-end;gap:8px;margin-top:14px;">
        <button type="button" class="btn" onclick="closeModal()">Cancel</button>
        <button type="submit" class="btn btn-primary">${ex ? 'Save Changes' : 'Save Bill'}</button>
      </div>
    </form>
  `);
}

async function submitBillModal(e, id) {
  e.preventDefault();
  const fd = new FormData(e.target);
  const payload = {
    title: fd.get('title'),
    provider: fd.get('provider'),
    category: fd.get('category'),
    icon: fd.get('icon'),
    amount_pence: Math.round((Number(fd.get('amount_gbp')) || 0) * 100),
    frequency: fd.get('frequency'),
    next_due_date: fd.get('next_due_date'),
    remind_days_before: Number(fd.get('remind_days_before')) || 14,
    auto_renew: fd.get('auto_renew') === '1',
    notes: fd.get('notes'),
  };
  try {
    await api(id ? `/api/hub/bills/${id}` : '/api/hub/bills', {
      method: id ? 'PATCH' : 'POST',
      body: JSON.stringify(payload),
    });
    closeModal();
    toast(id ? 'Bill updated!' : '🧾 Bill / renewal added!', 'gold');
    await fetchHubSubTab('bills');
    renderCurrentTab();
  } catch (err) {
    toast(err.message, 'error');
  }
}

async function markBillPaid(id) {
  try {
    const r = await api(`/api/hub/bills/${id}/mark-paid`, { method: 'POST', body: '{}' });
    toast(r.archived ? '✓ One-off bill marked paid!' : `✓ Paid! Next due date advanced to ${formatFriendlyDate(r.next_due_date)}`, 'gold');
    if (state.tab === 'calendar') await fetchCalendar(state.calendarMonth);
    else await fetchHubSubTab('bills');
    renderCurrentTab();
  } catch (err) {
    toast(err.message, 'error');
  }
}

async function deleteBill(id) {
  if (!confirm('Delete this bill / renewal?')) return;
  try {
    await api(`/api/hub/bills/${id}`, { method: 'DELETE' });
    toast('Bill removed.');
    await fetchHubSubTab('bills');
    renderCurrentTab();
  } catch (err) {
    toast(err.message, 'error');
  }
}

// ============================================================================
// 3. HOME INFO, WARRANTIES & MAINTENANCE VAULT
// ============================================================================
function renderHubVaultSection() {
  const all = hubState.vaultItems || [];
  const f = hubState.vaultFilter || 'all';
  const q = (hubState.vaultSearch || '').trim().toLowerCase();
  const filtered = all.filter(it => {
    if (f !== 'all' && it.category !== f) return false;
    if (!q) return true;
    return [it.title, it.room_or_area, it.brand_model, it.serial_or_code, it.contact_info, it.notes]
      .some(s => String(s || '').toLowerCase().includes(q));
  });

  const cats = [
    { id: 'all',         label: 'All' },
    { id: 'maintenance', label: '🔧 Maintenance & Services' },
    { id: 'appliance',   label: '🛡️ Appliances & Warranties' },
    { id: 'paint',       label: '🎨 Paint & Room Specs' },
    { id: 'utility',     label: '🔑 Utilities & Emergency' },
  ];

  return `
    <div class="card">
      <div style="display:flex;justify-content:space-between;align-items:center;gap:10px;flex-wrap:wrap;margin-bottom:12px;">
        <div>
          <h2 style="font-size:1.1rem;font-weight:800;margin:0;">🏠 Home Info, Warranties &amp; Maintenance Vault</h2>
          <div class="muted-xs">Boiler/MOT service dates, appliance warranties, paint codes, filter sizes, stopcock &amp; emergency contacts.</div>
        </div>
        <button type="button" class="btn btn-primary btn-sm" onclick="openHomeVaultModal(null)">+ Add Home Record</button>
      </div>

      <div style="display:flex;gap:8px;flex-wrap:wrap;align-items:center;margin-bottom:14px;">
        <div style="display:flex;gap:5px;flex-wrap:wrap;flex:1;">
          ${cats.map(c => `
            <button type="button" class="btn btn-xs ${f === c.id ? 'btn-gold' : ''}" onclick="hubState.vaultFilter='${c.id}';renderCurrentTab();">${c.label}</button>
          `).join('')}
        </div>
        <input class="fridge-search-input" style="max-width:220px;" placeholder="🔍 Search vault..." value="${esc(hubState.vaultSearch)}"
               oninput="hubState.vaultSearch=this.value;renderCurrentTab();" />
      </div>

      ${!filtered.length ? `
        <div class="muted-xs" style="text-align:center;padding:26px 12px;">
          No home records yet. Save your boiler service date, washing machine warranty, living room paint colour, or stopcock location!
        </div>
      ` : `
        <div class="hub-card-grid">
          ${filtered.map(it => `
            <div class="hub-item-card">
              <div style="display:flex;justify-content:space-between;align-items:flex-start;gap:8px;">
                <div style="display:flex;gap:8px;align-items:center;min-width:0;">
                  <span style="font-size:1.4rem;">${esc(it.icon || '🏠')}</span>
                  <div style="min-width:0;">
                    <div style="font-weight:800;">${esc(it.title)}</div>
                    <div class="muted-xs">${esc(it.category.toUpperCase())}${it.room_or_area ? ` • ${esc(it.room_or_area)}` : ''}</div>
                  </div>
                </div>
                <div style="display:flex;gap:4px;flex-shrink:0;">
                  <button type="button" class="btn btn-xs" onclick="openHomeVaultModal(${it.id})">✏️</button>
                  <button type="button" class="btn btn-danger btn-xs" onclick="deleteHomeVaultItem(${it.id})">✕</button>
                </div>
              </div>
              <div style="margin-top:8px;display:flex;flex-direction:column;gap:4px;font-size:0.82rem;">
                ${it.brand_model ? `<div><span class="muted-xs">Brand/Model:</span> <strong>${esc(it.brand_model)}</strong></div>` : ''}
                ${it.serial_or_code ? `<div><span class="muted-xs">Code / Serial:</span> <code class="mono">${esc(it.serial_or_code)}</code></div>` : ''}
                ${it.last_done_date ? `<div><span class="muted-xs">Last Serviced:</span> ${esc(formatFriendlyDate(it.last_done_date))}</div>` : ''}
                ${it.next_due_date ? `<div><span class="muted-xs">Next Due:</span> <strong>${esc(formatFriendlyDate(it.next_due_date))}</strong> <span class="status-badge ${it.due_days_until <= 14 ? 'status-pending' : 'status-refunded'}">${fmtDaysCountdown(it.due_days_until)}</span></div>` : ''}
                ${it.warranty_expiry ? `<div><span class="muted-xs">Warranty Until:</span> <strong>${esc(formatFriendlyDate(it.warranty_expiry))}</strong> <span class="status-badge ${it.warranty_days_until <= 30 ? 'status-pending' : 'status-fulfilled'}">${fmtDaysCountdown(it.warranty_days_until)}</span></div>` : ''}
                ${it.contact_info ? `<div><span class="muted-xs">Contact:</span> <strong>${esc(it.contact_info)}</strong></div>` : ''}
                ${it.notes ? `<div class="muted-xs" style="margin-top:3px;line-height:1.45;">${esc(it.notes)}</div>` : ''}
              </div>
            </div>
          `).join('')}
        </div>
      `}
    </div>
  `;
}

function openHomeVaultModal(itemId) {
  const ex = itemId ? hubState.vaultItems.find(i => i.id === itemId) : null;
  openModal(`
    <h2 style="font-family:'Space Grotesk',sans-serif;margin-bottom:12px;">${ex ? '✏️ Edit Home Record' : '🏠 Add Home Vault Record'}</h2>
    <form onsubmit="submitHomeVaultModal(event, ${ex ? ex.id : 'null'})">
      <div class="form-row">
        <div class="form-group">
          <label>Category</label>
          <select name="category">
            <option value="maintenance" ${(!ex || ex.category === 'maintenance') ? 'selected' : ''}>🔧 Maintenance &amp; Services (Boiler, MOT)</option>
            <option value="appliance" ${ex?.category === 'appliance' ? 'selected' : ''}>🛡️ Appliances &amp; Warranties</option>
            <option value="paint" ${ex?.category === 'paint' ? 'selected' : ''}>🎨 Paint Codes &amp; Room Specs</option>
            <option value="utility" ${ex?.category === 'utility' ? 'selected' : ''}>🔑 Utilities, Wi-Fi &amp; Emergency</option>
          </select>
        </div>
        <div class="form-group">
          <label>Icon</label>
          <input name="icon" value="${esc(ex?.icon || '🏠')}" maxlength="8" />
        </div>
      </div>
      <div class="form-row">
        <div class="form-group">
          <label>Title *</label>
          <input name="title" value="${esc(ex?.title || '')}" placeholder="e.g. Combi Boiler / Living Room Paint" required maxlength="90" />
        </div>
        <div class="form-group">
          <label>Room / Area</label>
          <input name="room_or_area" value="${esc(ex?.room_or_area || '')}" placeholder="e.g. Kitchen, Garage, Loft" maxlength="60" />
        </div>
      </div>
      <div class="form-row">
        <div class="form-group">
          <label>Brand / Model / Paint Name</label>
          <input name="brand_model" value="${esc(ex?.brand_model || '')}" placeholder="e.g. Worcester Bosch / Dulux Pebble" maxlength="90" />
        </div>
        <div class="form-group">
          <label>Serial / Colour Code / Filter Size</label>
          <input name="serial_or_code" value="${esc(ex?.serial_or_code || '')}" placeholder="e.g. RAL 7035 / E27 Warm LED" maxlength="90" />
        </div>
      </div>
      <div class="form-row">
        <div class="form-group">
          <label>Last Done / Purchased (optional)</label>
          ${renderDatePickerField('last_done_date', ex?.last_done_date || '', false)}
        </div>
        <div class="form-group">
          <label>Next Service Due (optional)</label>
          ${renderDatePickerField('next_due_date', ex?.next_due_date || '', false)}
        </div>
      </div>
      <div class="form-row">
        <div class="form-group">
          <label>Warranty Expiry (optional)</label>
          ${renderDatePickerField('warranty_expiry', ex?.warranty_expiry || '', false)}
        </div>
        <div class="form-group">
          <label>Tradesperson / Support Contact</label>
          <input name="contact_info" value="${esc(ex?.contact_info || '')}" placeholder="e.g. Dave Plumber 07..." maxlength="120" />
        </div>
      </div>
      <div class="form-group">
        <label>Notes (location of stopcock, fuse switch, tips)</label>
        <textarea name="notes" rows="2" maxlength="500" placeholder="Helpful details you'll want later...">${esc(ex?.notes || '')}</textarea>
      </div>
      <div style="display:flex;justify-content:flex-end;gap:8px;margin-top:12px;">
        <button type="button" class="btn" onclick="closeModal()">Cancel</button>
        <button type="submit" class="btn btn-primary">${ex ? 'Save Changes' : 'Save Record'}</button>
      </div>
    </form>
  `);
}

async function submitHomeVaultModal(e, id) {
  e.preventDefault();
  const fd = new FormData(e.target);
  const payload = Object.fromEntries(fd.entries());
  try {
    await api(id ? `/api/hub/vault-items/${id}` : '/api/hub/vault-items', {
      method: id ? 'PATCH' : 'POST',
      body: JSON.stringify(payload),
    });
    closeModal();
    toast(id ? 'Home record updated!' : '🏠 Saved to Home Vault!', 'gold');
    await fetchHubSubTab('vault');
    renderCurrentTab();
  } catch (err) {
    toast(err.message, 'error');
  }
}

async function deleteHomeVaultItem(id) {
  if (!confirm('Delete this Home Vault record?')) return;
  try {
    await api(`/api/hub/vault-items/${id}`, { method: 'DELETE' });
    toast('Record deleted.');
    await fetchHubSubTab('vault');
    renderCurrentTab();
  } catch (err) {
    toast(err.message, 'error');
  }
}

// ============================================================================
// 4. BIRTHDAYS, ANNIVERSARIES & SECRET GIFT IDEAS
// ============================================================================
function renderHubOccasionsSection() {
  const occs = hubState.occasions || [];
  return `
    <div class="card">
      <div style="display:flex;justify-content:space-between;align-items:center;gap:10px;flex-wrap:wrap;margin-bottom:14px;">
        <div>
          <h2 style="font-size:1.1rem;font-weight:800;margin:0;">🎂 Birthdays, Anniversaries &amp; Secret Gift Ideas</h2>
          <div class="muted-xs">Countdowns show on Calendar &amp; Overview. Private gift ideas are strictly hidden from other household accounts!</div>
        </div>
        <button type="button" class="btn btn-primary btn-sm" onclick="openOccasionModal()">+ Add Birthday / Date</button>
      </div>

      ${!occs.length ? `
        <div class="muted-xs" style="text-align:center;padding:28px 12px;">
          No birthdays or anniversaries saved yet — add family dates and stash secret gift ideas whenever inspiration strikes!
        </div>
      ` : `
        <div class="hub-card-grid">
          ${occs.map(o => {
            const expanded = hubState.expandedOccasionIds.has(o.id);
            const soon = o.days_until <= 14;
            return `
              <div class="hub-item-card" style="${soon ? 'border-color:rgba(245,158,11,0.55);' : ''}">
                <div style="display:flex;justify-content:space-between;align-items:flex-start;gap:8px;">
                  <div style="display:flex;align-items:center;gap:8px;">
                    <span style="font-size:1.55rem;">${esc(o.icon || '🎂')}</span>
                    <div>
                      <div style="font-weight:800;">${esc(o.title)}</div>
                      <div class="muted-xs">
                        ${esc(formatFriendlyDate(o.next_date))}${o.turning_age ? ` • Turning <strong>${o.turning_age}</strong>` : ''}
                      </div>
                    </div>
                  </div>
                  <span class="status-badge ${o.days_until === 0 ? 'status-fulfilled' : soon ? 'status-pending' : 'status-refunded'}">
                    ${fmtDaysCountdown(o.days_until)}
                  </span>
                </div>
                ${o.notes ? `<div class="muted-xs" style="margin-top:6px;">${esc(o.notes)}</div>` : ''}

                <div style="display:flex;gap:6px;flex-wrap:wrap;margin-top:10px;">
                  <button type="button" class="btn btn-xs ${expanded ? 'btn-gold' : ''}" onclick="toggleOccasionGifts(${o.id})">
                    🎁 Gift Ideas (${(o.gifts || []).length})
                  </button>
                  <button type="button" class="btn btn-xs btn-primary" onclick="openGiftIdeaModal(${o.id}, '${esc(o.title)}')">+ Add Idea</button>
                  <button type="button" class="btn btn-danger btn-xs" style="margin-left:auto;" onclick="deleteOccasion(${o.id})">✕</button>
                </div>

                ${expanded ? `
                  <div style="margin-top:10px;padding-top:10px;border-top:1px solid var(--border);display:flex;flex-direction:column;gap:6px;">
                    ${!(o.gifts || []).length ? `<div class="muted-xs">No gift ideas yet — add a 🔒 Private idea only you can see!</div>` : o.gifts.map(g => `
                      <div style="display:flex;justify-content:space-between;align-items:center;gap:8px;padding:6px 8px;border-radius:8px;background:var(--surface-inset);font-size:0.82rem;">
                        <label style="display:flex;align-items:center;gap:7px;cursor:pointer;flex:1;min-width:0;">
                          <input type="checkbox" ${g.is_bought ? 'checked' : ''} onchange="toggleGiftBought(${g.id}, this.checked)" style="width:auto;" />
                          <span style="${g.is_bought ? 'text-decoration:line-through;opacity:0.65;' : ''}">
                            ${g.is_private ? '🔒' : '🤝'} <strong>${esc(g.idea)}</strong>
                            ${g.price_hint ? `<span class="mono muted-xs"> (${esc(g.price_hint)})</span>` : ''}
                          </span>
                        </label>
                        <div style="display:flex;gap:5px;align-items:center;flex-shrink:0;">
                          ${g.link_url ? `<a href="${esc(g.link_url)}" target="_blank" rel="noopener noreferrer" class="btn btn-xs">🔗</a>` : ''}
                          ${g.is_mine || isAdmin() ? `<button type="button" class="btn btn-xs" onclick="deleteGiftIdea(${g.id})">✕</button>` : ''}
                        </div>
                      </div>
                    `).join('')}
                  </div>
                ` : ''}
              </div>
            `;
          }).join('')}
        </div>
      `}
    </div>
  `;
}

function toggleOccasionGifts(occId) {
  if (hubState.expandedOccasionIds.has(occId)) hubState.expandedOccasionIds.delete(occId);
  else hubState.expandedOccasionIds.add(occId);
  renderCurrentTab();
}

function openOccasionModal() {
  const months = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
  openModal(`
    <h2 style="font-family:'Space Grotesk',sans-serif;margin-bottom:12px;">🎂 Add Birthday or Special Date</h2>
    <form onsubmit="submitOccasionModal(event)">
      <div class="form-row">
        <div class="form-group">
          <label>Title / Person *</label>
          <input name="title" placeholder="e.g. Mum's Birthday / Anniversary" required maxlength="80" />
        </div>
        <div class="form-group">
          <label>Type</label>
          <select name="occasion_type">
            <option value="birthday">🎂 Birthday</option>
            <option value="anniversary">💍 Anniversary</option>
            <option value="special">🎉 Special Occasion</option>
          </select>
        </div>
      </div>
      <div class="form-row">
        <div class="form-group">
          <label>Month *</label>
          <select name="month" required>
            ${months.map((m, i) => `<option value="${i + 1}">${m}</option>`).join('')}
          </select>
        </div>
        <div class="form-group">
          <label>Day (1–31) *</label>
          <input name="day" type="number" min="1" max="31" value="1" required />
        </div>
      </div>
      <div class="form-row">
        <div class="form-group">
          <label>Birth / Start Year (optional, calculates age)</label>
          <input name="birth_year" type="number" min="1900" max="2099" placeholder="e.g. 1990" />
        </div>
        <div class="form-group">
          <label>Notes (optional)</label>
          <input name="notes" placeholder="e.g. Loves dark chocolate &amp; plants" maxlength="220" />
        </div>
      </div>
      <div style="display:flex;justify-content:flex-end;gap:8px;margin-top:14px;">
        <button type="button" class="btn" onclick="closeModal()">Cancel</button>
        <button type="submit" class="btn btn-primary">Save Date</button>
      </div>
    </form>
  `);
}

async function submitOccasionModal(e) {
  e.preventDefault();
  const fd = new FormData(e.target);
  const type = fd.get('occasion_type');
  const icon = type === 'anniversary' ? '💍' : type === 'special' ? '🎉' : '🎂';
  try {
    await api('/api/hub/occasions', {
      method: 'POST',
      body: JSON.stringify({
        title: fd.get('title'),
        occasion_type: type,
        icon,
        month: Number(fd.get('month')),
        day: Number(fd.get('day')),
        birth_year: fd.get('birth_year') ? Number(fd.get('birth_year')) : null,
        notes: fd.get('notes'),
      }),
    });
    closeModal();
    toast('🎂 Special date added!', 'gold');
    await fetchHubSubTab('occasions');
    renderCurrentTab();
  } catch (err) {
    toast(err.message, 'error');
  }
}

async function deleteOccasion(id) {
  if (!confirm('Remove this date and its gift ideas?')) return;
  try {
    await api(`/api/hub/occasions/${id}`, { method: 'DELETE' });
    await fetchHubSubTab('occasions');
    renderCurrentTab();
  } catch (err) {
    toast(err.message, 'error');
  }
}

function openGiftIdeaModal(occId, title) {
  openModal(`
    <h2 style="font-family:'Space Grotesk',sans-serif;margin-bottom:6px;">🎁 Add Gift Idea</h2>
    <p class="muted-xs" style="margin-bottom:12px;">For <strong>${esc(title)}</strong></p>
    <form onsubmit="submitGiftIdeaModal(event, ${occId})">
      <div class="form-group">
        <label>Gift Idea *</label>
        <input name="idea" placeholder="e.g. Noise-cancelling headphones" required maxlength="140" />
      </div>
      <div class="form-row">
        <div class="form-group">
          <label>Est. Price (optional)</label>
          <input name="price_hint" placeholder="e.g. £45" maxlength="30" />
        </div>
        <div class="form-group">
          <label>Shop Link (optional)</label>
          <input name="link_url" type="url" placeholder="https://..." maxlength="300" />
        </div>
      </div>
      <label style="display:flex;align-items:center;gap:8px;font-size:0.84rem;font-weight:700;margin:4px 0 12px;cursor:pointer;">
        <input type="checkbox" name="is_private" value="1" checked style="width:auto;" />
        🔒 Keep Secret (Private to my account only — other users cannot see this!)
      </label>
      <div style="display:flex;justify-content:flex-end;gap:8px;">
        <button type="button" class="btn" onclick="closeModal()">Cancel</button>
        <button type="submit" class="btn btn-gold">Save Gift Idea</button>
      </div>
    </form>
  `);
}

async function submitGiftIdeaModal(e, occId) {
  e.preventDefault();
  const fd = new FormData(e.target);
  try {
    await api(`/api/hub/occasions/${occId}/gifts`, {
      method: 'POST',
      body: JSON.stringify({
        idea: fd.get('idea'),
        price_hint: fd.get('price_hint'),
        link_url: fd.get('link_url'),
        is_private: fd.get('is_private') === '1',
      }),
    });
    closeModal();
    hubState.expandedOccasionIds.add(occId);
    toast('🎁 Gift idea saved!', 'gold');
    await fetchHubSubTab('occasions');
    renderCurrentTab();
  } catch (err) {
    toast(err.message, 'error');
  }
}

async function toggleGiftBought(id, bought) {
  try {
    await api(`/api/hub/occasion-gifts/${id}`, { method: 'PATCH', body: JSON.stringify({ is_bought: bought }) });
    await fetchHubSubTab('occasions');
    renderCurrentTab();
  } catch (err) {
    toast(err.message, 'error');
  }
}

async function deleteGiftIdea(id) {
  try {
    await api(`/api/hub/occasion-gifts/${id}`, { method: 'DELETE' });
    await fetchHubSubTab('occasions');
    renderCurrentTab();
  } catch (err) {
    toast(err.message, 'error');
  }
}

// ============================================================================
// 5. REUSABLE HOLIDAY & TRIP CHECKLISTS
// ============================================================================
function renderHubChecklistsSection() {
  const lists = hubState.checklists || [];
  const active = lists.find(c => c.id === hubState.activeChecklistId) || lists[0] || null;
  const pct = active && active.total_count ? Math.round((active.checked_count / active.total_count) * 100) : 0;

  return `
    <div class="card">
      <div style="display:flex;justify-content:space-between;align-items:center;gap:10px;flex-wrap:wrap;margin-bottom:14px;">
        <div>
          <h2 style="font-size:1.1rem;font-weight:800;margin:0;">✈️ Reusable Holiday &amp; Trip Checklists</h2>
          <div class="muted-xs">Pack cleanly &amp; lock up the house without forgetting a thing — reset with 1 click for your next trip!</div>
        </div>
        <div style="display:flex;gap:6px;flex-wrap:wrap;">
          <button type="button" class="btn btn-sm" onclick="openHolidayModal('')">✈️ Set Holiday Mode</button>
          <button type="button" class="btn btn-primary btn-sm" onclick="openNewChecklistModal()">+ New Checklist</button>
        </div>
      </div>

      ${lists.length ? `
        <div style="display:flex;gap:6px;flex-wrap:wrap;margin-bottom:14px;">
          ${lists.map(cl => `
            <button type="button" class="btn btn-sm ${active && active.id === cl.id ? 'btn-gold' : ''}"
                    onclick="hubState.activeChecklistId=${cl.id};renderCurrentTab();">
              ${esc(cl.icon)} ${esc(cl.title)} <span class="mono muted-xs">(${cl.checked_count}/${cl.total_count})</span>
            </button>
          `).join('')}
        </div>
      ` : ''}

      ${!active ? `
        <div class="muted-xs" style="text-align:center;padding:24px;">Create a checklist to get started!</div>
      ` : `
        <div style="padding:14px;border-radius:14px;background:var(--surface-inset);border:1px solid var(--border);">
          <div style="display:flex;justify-content:space-between;align-items:center;gap:8px;flex-wrap:wrap;margin-bottom:10px;">
            <div>
              <strong style="font-size:1.02rem;">${esc(active.icon)} ${esc(active.title)}</strong>
              ${active.notes ? `<div class="muted-xs">${esc(active.notes)}</div>` : ''}
            </div>
            <div style="display:flex;gap:6px;align-items:center;flex-wrap:wrap;">
              <span class="mono" style="font-weight:800;color:${pct === 100 ? 'var(--text-green)' : 'var(--text-gold)'};">${active.checked_count}/${active.total_count} (${pct}%)</span>
              <button type="button" class="btn btn-xs" onclick="resetTripChecklist(${active.id})">♻️ Reset All</button>
              <button type="button" class="btn btn-danger btn-xs" onclick="deleteTripChecklist(${active.id})">✕ Delete List</button>
            </div>
          </div>
          <div class="hp-bar-track" style="height:8px;margin-bottom:14px;">
            <div class="hp-bar-fill ${pct === 100 ? 'healthy' : 'warning'}" style="width:${Math.max(2, pct)}%;"></div>
          </div>

          <form onsubmit="submitAddChecklistItem(event, ${active.id})" style="display:flex;gap:6px;flex-wrap:wrap;margin-bottom:12px;">
            <input name="label" placeholder="Add packing / prep item..." required maxlength="120" style="flex:1 1 200px;padding:8px 10px;border-radius:9px;border:1px solid var(--border-strong);background:var(--input-bg);color:var(--text);" />
            <select name="category" style="padding:8px 10px;border-radius:9px;border:1px solid var(--border-strong);background:var(--input-bg);color:var(--text);">
              <option value="Essentials">Essentials</option>
              <option value="Documents">Documents</option>
              <option value="Clothes">Clothes</option>
              <option value="Tech &amp; Chargers">Tech &amp; Chargers</option>
              <option value="Toiletries">Toiletries</option>
              <option value="House Prep">House Prep</option>
              <option value="Security">Security</option>
            </select>
            <button type="submit" class="btn btn-primary btn-sm">+ Add</button>
          </form>

          <div style="display:flex;flex-direction:column;gap:6px;">
            ${!active.items.length ? `<div class="muted-xs" style="text-align:center;padding:14px;">No items in this checklist yet.</div>` : active.items.map(it => `
              <div style="display:flex;justify-content:space-between;align-items:center;gap:8px;padding:8px 10px;border-radius:10px;background:var(--bg-card);border:1px solid var(--border);">
                <label style="display:flex;align-items:center;gap:9px;cursor:pointer;flex:1;min-width:0;">
                  <input type="checkbox" ${it.is_checked ? 'checked' : ''} onchange="toggleChecklistItem(${it.id}, this.checked)" style="width:auto;" />
                  <span style="${it.is_checked ? 'text-decoration:line-through;opacity:0.55;' : 'font-weight:600;'}">${esc(it.label)}</span>
                  <span class="muted-xs" style="margin-left:auto;">${esc(it.category)}</span>
                </label>
                <button type="button" class="btn btn-xs" onclick="deleteChecklistItem(${it.id})">✕</button>
              </div>
            `).join('')}
          </div>
        </div>
      `}
    </div>
  `;
}

function openNewChecklistModal() {
  openModal(`
    <h2 style="font-family:'Space Grotesk',sans-serif;margin-bottom:12px;">✈️ New Reusable Checklist</h2>
    <form onsubmit="submitNewChecklistModal(event)">
      <div class="form-row">
        <div class="form-group">
          <label>Checklist Title *</label>
          <input name="title" placeholder="e.g. Holiday Packing List" required maxlength="80" />
        </div>
        <div class="form-group">
          <label>Icon</label>
          <input name="icon" value="✈️" maxlength="8" />
        </div>
      </div>
      <div class="form-group">
        <label>Starter Items (one per line, optional)</label>
        <textarea name="items_text" rows="5" placeholder="Passports &amp; boarding passes&#10;Phone chargers &amp; adapters&#10;Suncream &amp; toiletries&#10;Medication"></textarea>
      </div>
      <div style="display:flex;justify-content:flex-end;gap:8px;margin-top:12px;">
        <button type="button" class="btn" onclick="closeModal()">Cancel</button>
        <button type="submit" class="btn btn-primary">Create Checklist</button>
      </div>
    </form>
  `);
}

async function submitNewChecklistModal(e) {
  e.preventDefault();
  const fd = new FormData(e.target);
  const items = String(fd.get('items_text') || '').split('\n').map(s => s.trim()).filter(Boolean);
  try {
    const r = await api('/api/hub/checklists', {
      method: 'POST',
      body: JSON.stringify({ title: fd.get('title'), icon: fd.get('icon'), items }),
    });
    closeModal();
    hubState.activeChecklistId = r.id;
    toast('✈️ Checklist created!', 'gold');
    await fetchHubSubTab('checklists');
    renderCurrentTab();
  } catch (err) {
    toast(err.message, 'error');
  }
}

async function submitAddChecklistItem(e, clId) {
  e.preventDefault();
  const fd = new FormData(e.target);
  try {
    await api(`/api/hub/checklists/${clId}/items`, {
      method: 'POST',
      body: JSON.stringify({ label: fd.get('label'), category: fd.get('category') }),
    });
    await fetchHubSubTab('checklists');
    renderCurrentTab();
  } catch (err) {
    toast(err.message, 'error');
  }
}

async function toggleChecklistItem(id, checked) {
  try {
    await api(`/api/hub/checklist-items/${id}`, { method: 'PATCH', body: JSON.stringify({ is_checked: checked }) });
    await fetchHubSubTab('checklists');
    renderCurrentTab();
  } catch (err) {
    toast(err.message, 'error');
  }
}

async function deleteChecklistItem(id) {
  try {
    await api(`/api/hub/checklist-items/${id}`, { method: 'DELETE' });
    await fetchHubSubTab('checklists');
    renderCurrentTab();
  } catch (err) {
    toast(err.message, 'error');
  }
}

async function resetTripChecklist(clId) {
  if (!confirm('Uncheck every item on this checklist for your next trip?')) return;
  try {
    await api(`/api/hub/checklists/${clId}/reset`, { method: 'POST', body: '{}' });
    toast('♻️ Checklist reset and ready for your next trip!', 'gold');
    await fetchHubSubTab('checklists');
    renderCurrentTab();
  } catch (err) {
    toast(err.message, 'error');
  }
}

async function deleteTripChecklist(clId) {
  if (!confirm('Delete this checklist permanently?')) return;
  try {
    await api(`/api/hub/checklists/${clId}`, { method: 'DELETE' });
    hubState.activeChecklistId = null;
    await fetchHubSubTab('checklists');
    renderCurrentTab();
  } catch (err) {
    toast(err.message, 'error');
  }
}

// ============================================================================
// 6. PET CARE & MEDICATION LOG (TOGGLEABLE PER HOUSEHOLD)
// ============================================================================
function renderHubPetsSection() {
  const pets = hubState.pets || [];
  const quickBtns = [
    { type: 'breakfast', label: '🥣 Breakfast' },
    { type: 'dinner',    label: '🍖 Dinner' },
    { type: 'walk',      label: '🦮 Walked' },
    { type: 'meds',      label: '💊 Meds' },
    { type: 'litter',    label: '🧼 Litter/Cage' },
    { type: 'vet',       label: '🏥 Vet' },
  ];

  return `
    <div class="card">
      <div style="display:flex;justify-content:space-between;align-items:center;gap:10px;flex-wrap:wrap;margin-bottom:14px;">
        <div>
          <h2 style="font-size:1.1rem;font-weight:800;margin:0;">🐾 Pet Care &amp; Medication Log</h2>
          <div class="muted-xs">1-tap feeding, walk &amp; medication logs so nobody accidentally double-feeds or misses flea/worming doses!</div>
        </div>
        <button type="button" class="btn btn-primary btn-sm" onclick="openPetModal(null)">+ Add Pet</button>
      </div>

      ${!pets.length ? `
        <div class="muted-xs" style="text-align:center;padding:28px 12px;">
          No pets added yet! Add your dog, cat, or other pets—or hide this tab anytime in Admin Studio → Accounts &amp; Settings.
        </div>
      ` : `
        <div style="display:flex;flex-direction:column;gap:14px;">
          ${pets.map(p => {
            const todayFeedTypes = new Set((p.today_logs || []).map(l => l.action_type));
            return `
              <div class="hub-item-card">
                <div style="display:flex;justify-content:space-between;align-items:flex-start;gap:10px;flex-wrap:wrap;margin-bottom:10px;">
                  <div style="display:flex;align-items:center;gap:10px;">
                    <span style="font-size:2rem;">${esc(p.icon || '🐶')}</span>
                    <div>
                      <div style="font-weight:800;font-size:1.05rem;">${esc(p.name)} <span class="muted-xs">(${esc(p.species)}${p.breed ? ` • ${esc(p.breed)}` : ''})</span></div>
                      ${p.vet_contact ? `<div class="muted-xs">🏥 Vet: ${esc(p.vet_contact)}</div>` : ''}
                      ${p.notes ? `<div class="muted-xs">${esc(p.notes)}</div>` : ''}
                    </div>
                  </div>
                  <div style="display:flex;gap:5px;">
                    <button type="button" class="btn btn-xs" onclick="openPetMedModal(${p.id}, '${esc(p.name)}')">+ Add Recurring Med</button>
                    <button type="button" class="btn btn-xs" onclick="openPetModal(${p.id})">✏️</button>
                    <button type="button" class="btn btn-danger btn-xs" onclick="deletePet(${p.id})">✕</button>
                  </div>
                </div>

                <div style="display:flex;gap:6px;flex-wrap:wrap;margin-bottom:10px;">
                  ${quickBtns.map(b => {
                    const doneToday = todayFeedTypes.has(b.type);
                    return `
                      <button type="button" class="btn btn-xs ${doneToday ? 'btn-green' : ''}" onclick="logPetCare(${p.id}, '${b.type}')">
                        ${doneToday ? '✓ ' : ''}${b.label}
                      </button>
                    `;
                  }).join('')}
                </div>

                ${(p.meds || []).length ? `
                  <div style="margin:10px 0;padding:10px;border-radius:10px;background:var(--surface-inset);border:1px solid var(--border);">
                    <div class="muted-xs" style="font-weight:800;margin-bottom:6px;">💊 Recurring Meds &amp; Treatments</div>
                    <div style="display:flex;flex-direction:column;gap:6px;">
                      ${p.meds.map(m => `
                        <div style="display:flex;justify-content:space-between;align-items:center;gap:8px;flex-wrap:wrap;font-size:0.82rem;">
                          <div>
                            <strong>${esc(m.title)}</strong> <span class="muted-xs">(every ${m.interval_days}d)</span>
                            • Due <strong>${esc(formatFriendlyDate(m.next_due_date))}</strong>
                            <span class="status-badge ${m.days_until <= 3 ? 'status-pending' : 'status-refunded'}">${fmtDaysCountdown(m.days_until)}</span>
                          </div>
                          <div style="display:flex;gap:5px;">
                            <button type="button" class="btn btn-green btn-xs" onclick="givePetMed(${m.id})">✓ Given Today</button>
                            <button type="button" class="btn btn-xs" onclick="deletePetMed(${m.id})">✕</button>
                          </div>
                        </div>
                      `).join('')}
                    </div>
                  </div>
                ` : ''}

                ${(p.logs || []).length ? `
                  <div style="margin-top:8px;">
                    <div class="muted-xs" style="font-weight:700;margin-bottom:4px;">Recent Care Log</div>
                    <div style="display:flex;flex-direction:column;gap:4px;">
                      ${p.logs.slice(0, 5).map(l => `
                        <div class="muted-xs" style="display:flex;justify-content:space-between;gap:8px;padding:4px 8px;border-radius:7px;background:var(--surface-inset);">
                          <span><strong>${esc(l.label)}</strong>${l.by_name ? ` by ${esc(l.by_avatar || '')} ${esc(l.by_name)}` : ''}${l.note ? ` — ${esc(l.note)}` : ''}</span>
                          <span class="mono">${esc(String(l.logged_at || '').slice(5, 16))}</span>
                        </div>
                      `).join('')}
                    </div>
                  </div>
                ` : `<div class="muted-xs">No care logged yet today — tap any quick button above!</div>`}
              </div>
            `;
          }).join('')}
        </div>
      `}
    </div>
  `;
}

function openPetModal(petId) {
  const ex = petId ? hubState.pets.find(p => p.id === petId) : null;
  openModal(`
    <h2 style="font-family:'Space Grotesk',sans-serif;margin-bottom:12px;">${ex ? '✏️ Edit Pet' : '🐾 Add Household Pet'}</h2>
    <form onsubmit="submitPetModal(event, ${ex ? ex.id : 'null'})">
      <div class="form-row">
        <div class="form-group">
          <label>Pet Name *</label>
          <input name="name" value="${esc(ex?.name || '')}" placeholder="e.g. Bella" required maxlength="50" />
        </div>
        <div class="form-group">
          <label>Species</label>
          <input name="species" value="${esc(ex?.species || 'Dog')}" placeholder="Dog, Cat, Rabbit..." maxlength="30" />
        </div>
      </div>
      <div class="form-row">
        <div class="form-group">
          <label>Emoji Icon</label>
          <input name="icon" value="${esc(ex?.icon || '🐶')}" maxlength="8" />
        </div>
        <div class="form-group">
          <label>Breed (optional)</label>
          <input name="breed" value="${esc(ex?.breed || '')}" placeholder="e.g. Labrador" maxlength="60" />
        </div>
      </div>
      <div class="form-group">
        <label>Vet Name &amp; Phone (optional)</label>
        <input name="vet_contact" value="${esc(ex?.vet_contact || '')}" placeholder="e.g. Vets4Pets 01234 567890" maxlength="100" />
      </div>
      <div class="form-group">
        <label>Feeding / Care Notes (optional)</label>
        <input name="notes" value="${esc(ex?.notes || '')}" placeholder="e.g. 1 scoop kibble morning &amp; evening" maxlength="260" />
      </div>
      <div style="display:flex;justify-content:flex-end;gap:8px;margin-top:12px;">
        <button type="button" class="btn" onclick="closeModal()">Cancel</button>
        <button type="submit" class="btn btn-primary">${ex ? 'Save' : 'Add Pet'}</button>
      </div>
    </form>
  `);
}

async function submitPetModal(e, id) {
  e.preventDefault();
  const fd = new FormData(e.target);
  try {
    await api(id ? `/api/hub/pets/${id}` : '/api/hub/pets', {
      method: id ? 'PATCH' : 'POST',
      body: JSON.stringify(Object.fromEntries(fd.entries())),
    });
    closeModal();
    toast(id ? 'Pet updated!' : '🐾 Pet added!', 'gold');
    await fetchHubSubTab('pets');
    renderCurrentTab();
  } catch (err) {
    toast(err.message, 'error');
  }
}

async function deletePet(id) {
  if (!confirm('Remove this pet and its care logs?')) return;
  try {
    await api(`/api/hub/pets/${id}`, { method: 'DELETE' });
    await fetchHubSubTab('pets');
    renderCurrentTab();
  } catch (err) {
    toast(err.message, 'error');
  }
}

async function logPetCare(petId, actionType) {
  try {
    await api(`/api/hub/pets/${petId}/log`, { method: 'POST', body: JSON.stringify({ action_type: actionType }) });
    toast('🐾 Pet care logged!', 'gold');
    await fetchHubSubTab('pets');
    renderCurrentTab();
  } catch (err) {
    toast(err.message, 'error');
  }
}

function openPetMedModal(petId, petName) {
  openModal(`
    <h2 style="font-family:'Space Grotesk',sans-serif;margin-bottom:6px;">💊 Add Recurring Medication</h2>
    <p class="muted-xs" style="margin-bottom:12px;">For <strong>${esc(petName)}</strong> — appears on Calendar &amp; Overview when due!</p>
    <form onsubmit="submitPetMedModal(event, ${petId})">
      <div class="form-group">
        <label>Treatment / Medication *</label>
        <input name="title" placeholder="e.g. Flea Spot-On / Worming Tablet / Annual Booster" required maxlength="80" />
      </div>
      <div class="form-row">
        <div class="form-group">
          <label>Repeat Every (Days)</label>
          <select name="interval_days">
            <option value="7">Every 7 days (Weekly)</option>
            <option value="28">Every 28 days (4 Weeks)</option>
            <option value="30" selected>Every 30 days (Monthly)</option>
            <option value="90">Every 90 days (3 Months)</option>
            <option value="180">Every 180 days (6 Months)</option>
            <option value="365">Every 365 days (Yearly)</option>
          </select>
        </div>
        <div class="form-group">
          <label>Next Due Date *</label>
          ${renderDatePickerField('next_due_date', isoDateOffset(7), true)}
        </div>
      </div>
      <div class="form-group">
        <label>Notes (optional)</label>
        <input name="notes" placeholder="e.g. Apply to back of neck after bath" maxlength="180" />
      </div>
      <div style="display:flex;justify-content:flex-end;gap:8px;margin-top:12px;">
        <button type="button" class="btn" onclick="closeModal()">Cancel</button>
        <button type="submit" class="btn btn-primary">Add Schedule</button>
      </div>
    </form>
  `);
}

async function submitPetMedModal(e, petId) {
  e.preventDefault();
  const fd = new FormData(e.target);
  try {
    await api(`/api/hub/pets/${petId}/meds`, {
      method: 'POST',
      body: JSON.stringify({
        title: fd.get('title'),
        interval_days: Number(fd.get('interval_days')) || 30,
        next_due_date: fd.get('next_due_date'),
        notes: fd.get('notes'),
      }),
    });
    closeModal();
    toast('💊 Medication schedule added!', 'gold');
    await fetchHubSubTab('pets');
    renderCurrentTab();
  } catch (err) {
    toast(err.message, 'error');
  }
}

async function givePetMed(id) {
  try {
    const r = await api(`/api/hub/pet-meds/${id}/give`, { method: 'POST', body: '{}' });
    toast(`💊 Logged! Next dose due ${formatFriendlyDate(r.next_due_date)}`, 'gold');
    if (state.tab === 'calendar') await fetchCalendar(state.calendarMonth);
    else await fetchHubSubTab('pets');
    renderCurrentTab();
  } catch (err) {
    toast(err.message, 'error');
  }
}

async function deletePetMed(id) {
  try {
    await api(`/api/hub/pet-meds/${id}`, { method: 'DELETE' });
    await fetchHubSubTab('pets');
    renderCurrentTab();
  } catch (err) {
    toast(err.message, 'error');
  }
}

async function togglePetCareEnabled(enabled) {
  try {
    await api('/api/settings', { method: 'PATCH', body: JSON.stringify({ pet_care_enabled: Boolean(enabled) }) });
    toast(enabled ? '🐾 Pet Care enabled in Home Hub!' : '🐾 Pet Care hidden for this household.', 'gold');
    await refreshAll();
  } catch (err) {
    toast(err.message, 'error');
  }
}

// ============================================================================
// 7. PANTRY & FREEZER INVENTORY (EMBEDDED SUB-TAB IN MEAL PLANNER)
// ============================================================================
function renderPantrySubView() {
  if (!hubState.loaded.pantry) {
    fetchPantry().then(() => renderCurrentTab());
    return `<div class="card" style="padding:28px;text-align:center;">Loading Pantry &amp; Freezer…</div>`;
  }
  const all = hubState.pantry || [];
  const f = hubState.pantryFilter || 'all';
  const q = (hubState.pantrySearch || '').trim().toLowerCase();
  const filtered = all.filter(it => {
    if (f !== 'all' && it.location !== f) return false;
    if (!q) return true;
    return String(it.name || '').toLowerCase().includes(q) || String(it.notes || '').toLowerCase().includes(q);
  });

  const locMeta = {
    freezer:  { icon: '🧊', label: 'Freezer' },
    fridge:   { icon: '❄️', label: 'Fridge' },
    cupboard: { icon: '🥫', label: 'Cupboard' },
    supplies: { icon: '🧴', label: 'Supplies' },
  };
  const expiringCount = all.filter(it => it.days_left !== null && it.days_left <= 3).length;

  return `
    <div class="card">
      <div style="display:flex;justify-content:space-between;align-items:center;gap:10px;flex-wrap:wrap;margin-bottom:12px;">
        <div>
          <h2 style="font-size:1.1rem;font-weight:800;margin:0;">🥫 Pantry &amp; Freezer Inventory (${all.length})</h2>
          <div class="muted-xs">Track stocked food &amp; use-by dates — recipes automatically skip items you already have in stock!${expiringCount ? ` <strong style="color:var(--text-red);">(${expiringCount} expiring soon!)</strong>` : ''}</div>
        </div>
        <button type="button" class="btn btn-primary btn-sm" onclick="openPantryModal(null)">+ Add Item</button>
      </div>

      <form onsubmit="submitQuickPantryAdd(event)" style="display:flex;gap:6px;flex-wrap:wrap;margin-bottom:12px;">
        <input name="name" placeholder="Quick add e.g. Chicken Breast, Pasta, Frozen Peas..." required maxlength="80"
               style="flex:1 1 200px;padding:8px 10px;border-radius:9px;border:1px solid var(--border-strong);background:var(--input-bg);color:var(--text);" />
        <select name="location" style="padding:8px 10px;border-radius:9px;border:1px solid var(--border-strong);background:var(--input-bg);color:var(--text);">
          <option value="freezer">🧊 Freezer</option>
          <option value="fridge">❄️ Fridge</option>
          <option value="cupboard" selected>🥫 Cupboard</option>
          <option value="supplies">🧴 Supplies</option>
        </select>
        <input name="quantity" placeholder="Qty (e.g. 2 packs)" style="width:120px;padding:8px 10px;border-radius:9px;border:1px solid var(--border-strong);background:var(--input-bg);color:var(--text);" />
        <button type="submit" class="btn btn-gold btn-sm">+ Stock</button>
      </form>

      <div style="display:flex;gap:8px;flex-wrap:wrap;align-items:center;margin-bottom:12px;">
        <div style="display:flex;gap:5px;flex-wrap:wrap;flex:1;">
          <button type="button" class="btn btn-xs ${f === 'all' ? 'btn-gold' : ''}" onclick="hubState.pantryFilter='all';renderCurrentTab();">All (${all.length})</button>
          ${Object.entries(locMeta).map(([id, m]) => `
            <button type="button" class="btn btn-xs ${f === id ? 'btn-gold' : ''}" onclick="hubState.pantryFilter='${id}';renderCurrentTab();">
              ${m.icon} ${m.label} (${all.filter(x => x.location === id).length})
            </button>
          `).join('')}
        </div>
        <input class="fridge-search-input" style="max-width:200px;" placeholder="🔍 Filter pantry..." value="${esc(hubState.pantrySearch)}"
               oninput="hubState.pantrySearch=this.value;renderCurrentTab();" />
      </div>

      ${!filtered.length ? `
        <div class="muted-xs" style="text-align:center;padding:24px;">No pantry or freezer items matching this view.</div>
      ` : `
        <div class="cal-agenda-list">
          ${filtered.map(it => {
            const m = locMeta[it.location] || locMeta.cupboard;
            const expired = it.days_left !== null && it.days_left < 0;
            const soon = it.days_left !== null && it.days_left >= 0 && it.days_left <= 3;
            return `
              <div class="cal-agenda-row" style="${expired ? 'border-color:rgba(239,68,68,0.55);' : soon ? 'border-color:rgba(245,158,11,0.5);' : ''}">
                <div style="min-width:0;flex:1;">
                  <div style="font-weight:800;display:flex;align-items:center;gap:6px;flex-wrap:wrap;">
                    <span>${m.icon} ${esc(it.name)}</span>
                    ${it.quantity ? `<span class="tag-pill tag-daily" style="font-size:0.68rem;">${esc(it.quantity)}</span>` : ''}
                    ${it.low_stock ? `<span class="status-badge status-pending">⚠️ Low Stock</span>` : ''}
                    ${expired ? `<span class="status-badge" style="background:var(--chip-red-bg);color:var(--text-red);">Expired ${Math.abs(it.days_left)}d ago</span>` : soon ? `<span class="status-badge status-pending">Use in ${it.days_left === 0 ? 'today!' : `${it.days_left}d`}</span>` : ''}
                  </div>
                  <div class="muted-xs" style="margin-top:2px;">
                    ${m.label}${it.expiry_date ? ` • Use by ${esc(formatFriendlyDate(it.expiry_date))}` : ''}${it.notes ? ` • ${esc(it.notes)}` : ''}
                  </div>
                </div>
                <div style="display:flex;gap:5px;flex-wrap:wrap;flex-shrink:0;">
                  <button type="button" class="btn btn-gold btn-xs" onclick="pantryRanOutToShopping(${it.id})" title="Mark finished &amp; add straight to Shared Shopping List">🛒 Ran Out → Shop</button>
                  <button type="button" class="btn btn-xs" onclick="openPantryModal(${it.id})">✏️</button>
                  <button type="button" class="btn btn-danger btn-xs" onclick="deletePantryItem(${it.id})">✕</button>
                </div>
              </div>
            `;
          }).join('')}
        </div>
      `}
    </div>
  `;
}

function openPantryModal(itemId) {
  const ex = itemId ? hubState.pantry.find(i => i.id === itemId) : null;
  openModal(`
    <h2 style="font-family:'Space Grotesk',sans-serif;margin-bottom:12px;">${ex ? '✏️ Edit Pantry Item' : '🥫 Add Pantry / Freezer Item'}</h2>
    <form onsubmit="submitPantryModal(event, ${ex ? ex.id : 'null'})">
      <div class="form-row">
        <div class="form-group">
          <label>Item Name *</label>
          <input name="name" value="${esc(ex?.name || '')}" placeholder="e.g. Chicken Breasts" required maxlength="80" />
        </div>
        <div class="form-group">
          <label>Location</label>
          <select name="location">
            <option value="freezer" ${ex?.location === 'freezer' ? 'selected' : ''}>🧊 Freezer</option>
            <option value="fridge" ${ex?.location === 'fridge' ? 'selected' : ''}>❄️ Fridge</option>
            <option value="cupboard" ${(!ex || ex.location === 'cupboard') ? 'selected' : ''}>🥫 Cupboard</option>
            <option value="supplies" ${ex?.location === 'supplies' ? 'selected' : ''}>🧴 Household Supplies</option>
          </select>
        </div>
      </div>
      <div class="form-row">
        <div class="form-group">
          <label>Quantity</label>
          <input name="quantity" value="${esc(ex?.quantity || '1')}" placeholder="e.g. 500g, 2 boxes" maxlength="32" />
        </div>
        <div class="form-group">
          <label>Use-By / Expiry Date (optional)</label>
          ${renderDatePickerField('expiry_date', ex?.expiry_date || '', false)}
        </div>
      </div>
      <label style="display:flex;align-items:center;gap:8px;font-size:0.84rem;font-weight:700;margin:4px 0 10px;cursor:pointer;">
        <input type="checkbox" name="low_stock" value="1" ${ex?.low_stock ? 'checked' : ''} style="width:auto;" />
        ⚠️ Running Low (still include in recipe shopping lists)
      </label>
      <div class="form-group">
        <label>Notes (optional)</label>
        <input name="notes" value="${esc(ex?.notes || '')}" placeholder="e.g. Top freezer drawer" maxlength="200" />
      </div>
      <div style="display:flex;justify-content:flex-end;gap:8px;margin-top:12px;">
        <button type="button" class="btn" onclick="closeModal()">Cancel</button>
        <button type="submit" class="btn btn-primary">${ex ? 'Save' : 'Add Item'}</button>
      </div>
    </form>
  `);
}

async function submitQuickPantryAdd(e) {
  e.preventDefault();
  const fd = new FormData(e.target);
  try {
    await api('/api/hub/pantry', {
      method: 'POST',
      body: JSON.stringify({ name: fd.get('name'), location: fd.get('location'), quantity: fd.get('quantity') || '1' }),
    });
    toast('🥫 Added to Pantry!', 'gold');
    await fetchPantry();
    renderCurrentTab();
  } catch (err) {
    toast(err.message, 'error');
  }
}

async function submitPantryModal(e, id) {
  e.preventDefault();
  const fd = new FormData(e.target);
  try {
    await api(id ? `/api/hub/pantry/${id}` : '/api/hub/pantry', {
      method: id ? 'PATCH' : 'POST',
      body: JSON.stringify({
        name: fd.get('name'),
        location: fd.get('location'),
        quantity: fd.get('quantity'),
        expiry_date: fd.get('expiry_date'),
        low_stock: fd.get('low_stock') === '1',
        notes: fd.get('notes'),
      }),
    });
    closeModal();
    toast(id ? 'Pantry item updated!' : '🥫 Saved to Pantry!', 'gold');
    await fetchPantry();
    renderCurrentTab();
  } catch (err) {
    toast(err.message, 'error');
  }
}

async function pantryRanOutToShopping(id) {
  try {
    const r = await api(`/api/hub/pantry/${id}/to-shopping`, { method: 'POST', body: JSON.stringify({ remove: true }) });
    toast(r.added ? '🛒 Added to Shared Shopping List & removed from Pantry!' : 'Already on Shared Shopping List — removed from Pantry!', 'gold');
    await Promise.all([fetchPantry(), refreshAll(true)]);
    renderCurrentTab();
  } catch (err) {
    toast(err.message, 'error');
  }
}

async function deletePantryItem(id) {
  try {
    await api(`/api/hub/pantry/${id}`, { method: 'DELETE' });
    await fetchPantry();
    renderCurrentTab();
  } catch (err) {
    toast(err.message, 'error');
  }
}

// ============================================================================
// 8. CALENDAR FAMILY EVENTS & DELIVERIES MODAL + HELPERS
// ============================================================================
function openFamilyEventModal(defaultDate = '', existing = null) {
  const users = realPlayers();
  const dVal = existing?.event_date || defaultDate || isoDateOffset(0);
  openModal(`
    <h2 style="font-family:'Space Grotesk',sans-serif;margin-bottom:12px;">${existing ? '✏️ Edit Calendar Event' : '📅 Add Family Event or Delivery'}</h2>
    <form onsubmit="submitFamilyEventModal(event, ${existing ? existing.id : 'null'})">
      <div class="form-row">
        <div class="form-group">
          <label>Title *</label>
          <input name="title" value="${esc(existing?.title || '')}" placeholder="e.g. Amazon Delivery / Dentist / Guests" required maxlength="90" />
        </div>
        <div class="form-group">
          <label>Type</label>
          <select name="event_type">
            <option value="event" ${(!existing || existing.event_type === 'event') ? 'selected' : ''}>📅 Family Event</option>
            <option value="delivery" ${existing?.event_type === 'delivery' ? 'selected' : ''}>📦 Delivery Expected</option>
            <option value="appointment" ${existing?.event_type === 'appointment' ? 'selected' : ''}>🩺 Appointment</option>
            <option value="guests" ${existing?.event_type === 'guests' ? 'selected' : ''}>👥 Guests Visiting</option>
            <option value="travel" ${existing?.event_type === 'travel' ? 'selected' : ''}>🚗 Travel / Work Shift</option>
            <option value="reminder" ${existing?.event_type === 'reminder' ? 'selected' : ''}>📌 General Reminder</option>
          </select>
        </div>
      </div>
      <div class="form-row">
        <div class="form-group">
          <label>Date *</label>
          ${renderDatePickerField('event_date', dVal, true)}
        </div>
        <div class="form-group">
          <label>Time (optional)</label>
          <input name="event_time" type="time" value="${esc(existing?.event_time || '')}" />
        </div>
      </div>
      <div class="form-row">
        <div class="form-group">
          <label>End Date (optional, multi-day)</label>
          ${renderDatePickerField('end_date', existing?.end_date || '', false)}
        </div>
        <div class="form-group">
          <label>Who (optional)</label>
          <select name="assigned_user_id">
            <option value="">Everyone / Whole House</option>
            ${users.map(u => `<option value="${u.id}" ${Number(existing?.assigned_user_id) === Number(u.id) ? 'selected' : ''}>${esc(u.avatar)} ${esc(u.name)}</option>`).join('')}
          </select>
        </div>
      </div>
      <div class="form-group">
        <label>Notes (optional)</label>
        <input name="notes" value="${esc(existing?.notes || '')}" placeholder="e.g. Leave in safe place / Bring insurance card" maxlength="260" />
      </div>
      <div style="display:flex;justify-content:flex-end;gap:8px;margin-top:12px;">
        <button type="button" class="btn" onclick="closeModal()">Cancel</button>
        <button type="submit" class="btn btn-primary">${existing ? 'Save Event' : 'Add to Calendar'}</button>
      </div>
    </form>
  `);
}

async function submitFamilyEventModal(e, id) {
  e.preventDefault();
  const fd = new FormData(e.target);
  const type = fd.get('event_type');
  const iconMap = { delivery: '📦', appointment: '🩺', guests: '👥', travel: '🚗', reminder: '📌', event: '📅' };
  try {
    await api(id ? `/api/hub/events/${id}` : '/api/hub/events', {
      method: id ? 'PATCH' : 'POST',
      body: JSON.stringify({
        title: fd.get('title'),
        event_type: type,
        icon: iconMap[type] || '📅',
        event_date: fd.get('event_date'),
        end_date: fd.get('end_date') || null,
        event_time: fd.get('event_time') || '',
        assigned_user_id: fd.get('assigned_user_id') ? Number(fd.get('assigned_user_id')) : null,
        notes: fd.get('notes'),
      }),
    });
    closeModal();
    toast(id ? 'Event updated!' : '📅 Added to Calendar!', 'gold');
    if (state.tab === 'calendar') await fetchCalendar(state.calendarMonth);
    else if (state.tab === 'overview' && typeof fetchOverview === 'function') await fetchOverview();
    renderCurrentTab();
  } catch (err) {
    toast(err.message, 'error');
  }
}

async function deleteFamilyEvent(id) {
  if (!confirm('Remove this calendar event?')) return;
  try {
    await api(`/api/hub/events/${id}`, { method: 'DELETE' });
    toast('Event removed.');
    if (state.tab === 'calendar') await fetchCalendar(state.calendarMonth);
    renderCurrentTab();
  } catch (err) {
    toast(err.message, 'error');
  }
}

// Inject Hub chips & dots onto each Calendar month cell
function appendCalendarHubChipsAndDots(ev, chips, dots, filterMode) {
  if (filterMode !== 'all' && filterMode !== 'home') return;
  for (const fe of (ev.family_events || [])) {
    chips.push(`<div class="cal-chip is-hub-event" title="${esc(fe.icon)} ${esc(fe.title)}${fe.event_time ? ` (${fe.event_time})` : ''}">${esc(fe.icon || '📅')} ${fe.event_time ? `${esc(fe.event_time)} ` : ''}${esc(fe.title)}</div>`);
  }
  for (const b of (ev.bins || [])) {
    chips.push(`<div class="cal-chip is-hub-bin" title="Bin Day: ${esc(b.name)}">${esc(b.icon || '🗑️')} ${esc(b.name)}</div>`);
  }
  for (const oc of (ev.occasions || [])) {
    chips.push(`<div class="cal-chip is-hub-occasion" title="${esc(oc.title)}">${esc(oc.icon || '🎂')} ${esc(oc.title)}</div>`);
  }
  for (const bl of (ev.bills || [])) {
    chips.push(`<div class="cal-chip is-hub-bill" title="Bill: ${esc(bl.title)} (${gbp(bl.amount_pence)})">${esc(bl.icon || '🧾')} ${esc(bl.title)}</div>`);
  }
  for (const mt of (ev.maintenance || [])) {
    chips.push(`<div class="cal-chip is-hub-bill" title="${esc(mt.title)}">${esc(mt.icon || '🔧')} ${esc(mt.title)}</div>`);
  }
  for (const pm of (ev.pet_meds || [])) {
    chips.push(`<div class="cal-chip is-hub-pet" title="${esc(pm.pet_name)}: ${esc(pm.title)}">${esc(pm.pet_icon || '🐾')} ${esc(pm.title)}</div>`);
  }
  if ((ev.family_events || []).length || (ev.occasions || []).length) {
    dots.push(`<span class="cal-dot cal-dot-hub" title="Event / Birthday"></span>`);
  }
  if ((ev.bins || []).length || (ev.bills || []).length || (ev.maintenance || []).length || (ev.pet_meds || []).length) {
    dots.push(`<span class="cal-dot cal-dot-bin" title="Bin / Bill / Home Reminder"></span>`);
  }
}

// Render Hub items inside the Calendar's selected-day agenda panel
function renderCalendarHubAgendaBlocks(selEv) {
  const blocks = [];
  if ((selEv.family_events || []).length) {
    blocks.push(`
      <div style="margin-bottom:14px;">
        <div class="theme-section-label" style="margin-top:0;">📅 Family Events &amp; Deliveries</div>
        <div class="cal-agenda-list">
          ${selEv.family_events.map(fe => `
            <div class="cal-agenda-row" style="border-color:rgba(168,85,247,0.45);">
              <div>
                <div style="font-weight:800;">
                  ${esc(fe.icon || '📅')} ${esc(fe.title)}
                  ${fe.event_time ? `<span class="date-pill mono">${esc(fe.event_time)}</span>` : ''}
                  ${fe.assigned_name ? `<span class="muted-xs">• ${esc(fe.assigned_avatar || '')} ${esc(fe.assigned_name)}</span>` : ''}
                </div>
                ${fe.notes ? `<div class="muted-xs" style="margin-top:2px;">${esc(fe.notes)}</div>` : ''}
              </div>
              <button type="button" class="btn btn-danger btn-xs" onclick="deleteFamilyEvent(${fe.id})">✕</button>
            </div>
          `).join('')}
        </div>
      </div>`);
  }
  if ((selEv.bins || []).length) {
    blocks.push(`
      <div style="margin-bottom:14px;">
        <div class="theme-section-label" style="margin-top:0;">🗑️ Bin Collections</div>
        <div class="cal-agenda-list">
          ${selEv.bins.map(b => `
            <div class="cal-agenda-row" style="border-left:4px solid ${esc(b.color || '#64748b')};">
              <div><strong>${esc(b.icon)} ${esc(b.name)}</strong>${b.notes ? `<div class="muted-xs">${esc(b.notes)}</div>` : ''}</div>
              <button type="button" class="btn btn-xs" onclick="openHomeHubSection('bins')">Manage →</button>
            </div>
          `).join('')}
        </div>
      </div>`);
  }
  if ((selEv.occasions || []).length) {
    blocks.push(`
      <div style="margin-bottom:14px;">
        <div class="theme-section-label" style="margin-top:0;">🎂 Birthdays &amp; Special Dates</div>
        <div class="cal-agenda-list">
          ${selEv.occasions.map(o => `
            <div class="cal-agenda-row" style="border-color:rgba(236,72,153,0.45);">
              <div><strong>${esc(o.icon || '🎂')} ${esc(o.title)}</strong>${o.turning_age ? ` <span class="tag-pill tag-daily">Turning ${o.turning_age}</span>` : ''}</div>
              <button type="button" class="btn btn-xs" onclick="openHomeHubSection('occasions')">🎁 Gift Ideas →</button>
            </div>
          `).join('')}
        </div>
      </div>`);
  }
  if ((selEv.bills || []).length) {
    blocks.push(`
      <div style="margin-bottom:14px;">
        <div class="theme-section-label" style="margin-top:0;">🧾 Bills &amp; Renewals</div>
        <div class="cal-agenda-list">
          ${selEv.bills.map(bl => `
            <div class="cal-agenda-row">
              <div>
                <strong>${esc(bl.icon || '🧾')} ${esc(bl.title)}</strong>
                ${bl.amount_pence ? ` <span class="mono" style="color:var(--text-gold);font-weight:800;">${gbp(bl.amount_pence)}</span>` : ''}
                ${bl.auto_renew ? `<span class="tag-pill tag-daily" style="font-size:0.65rem;">🔄 Auto-Renews</span>` : ''}
              </div>
              ${!bl.is_projected ? `<button type="button" class="btn btn-green btn-xs" onclick="markBillPaid(${bl.id})">✓ Paid</button>` : `<span class="muted-xs">Projected</span>`}
            </div>
          `).join('')}
        </div>
      </div>`);
  }
  if ((selEv.maintenance || []).length) {
    blocks.push(`
      <div style="margin-bottom:14px;">
        <div class="theme-section-label" style="margin-top:0;">🔧 Home Maintenance &amp; Warranties</div>
        <div class="cal-agenda-list">
          ${selEv.maintenance.map(mt => `
            <div class="cal-agenda-row">
              <div><strong>${esc(mt.icon)} ${esc(mt.title)}</strong>${mt.room_or_area ? ` <span class="muted-xs">(${esc(mt.room_or_area)})</span>` : ''}</div>
              <button type="button" class="btn btn-xs" onclick="openHomeHubSection('vault')">Home Vault →</button>
            </div>
          `).join('')}
        </div>
      </div>`);
  }
  if ((selEv.pet_meds || []).length) {
    blocks.push(`
      <div style="margin-bottom:14px;">
        <div class="theme-section-label" style="margin-top:0;">🐾 Pet Meds Due</div>
        <div class="cal-agenda-list">
          ${selEv.pet_meds.map(pm => `
            <div class="cal-agenda-row">
              <div><strong>${esc(pm.pet_icon)} ${esc(pm.pet_name)}: ${esc(pm.title)}</strong></div>
              <button type="button" class="btn btn-green btn-xs" onclick="givePetMed(${pm.id})">✓ Given</button>
            </div>
          `).join('')}
        </div>
      </div>`);
  }
  return blocks;
}

// ============================================================================
// 9. OVERVIEW DASHBOARD "HOUSEHOLD RADAR" STRIP (Calm — only shows active items!)
// ============================================================================
function renderOverviewHubRadar(hub) {
  if (!hub) return '';
  const chips = [];

  if ((hub.bins_tomorrow || []).length) {
    chips.push(`
      <button type="button" class="hub-radar-chip is-gold" onclick="openHomeHubSection('bins')">
        <span>🌙</span>
        <span><strong>Tonight: Put out</strong> ${hub.bins_tomorrow.map(b => `${esc(b.icon)} ${esc(b.name)}`).join(', ')}</span>
      </button>`);
  }
  if ((hub.bins_today || []).length) {
    chips.push(`
      <button type="button" class="hub-radar-chip is-green" onclick="openHomeHubSection('bins')">
        <span>🚛</span>
        <span><strong>Bin Day Today:</strong> ${hub.bins_today.map(b => `${esc(b.icon)} ${esc(b.name)}`).join(', ')}</span>
      </button>`);
  }
  for (const ev of (hub.upcoming_events || []).slice(0, 2)) {
    chips.push(`
      <button type="button" class="hub-radar-chip is-purple" onclick="switchTab('calendar')">
        <span>${esc(ev.icon || '📅')}</span>
        <span><strong>${esc(ev.title)}</strong> (${esc(formatFriendlyDate(ev.event_date))}${ev.event_time ? ` ${esc(ev.event_time)}` : ''})</span>
      </button>`);
  }
  if ((hub.expiring_pantry || []).length) {
    const p = hub.expiring_pantry[0];
    const extra = hub.expiring_pantry.length > 1 ? ` +${hub.expiring_pantry.length - 1}` : '';
    chips.push(`
      <button type="button" class="hub-radar-chip is-red" onclick="hubState.mealsSubTab='pantry';switchTab('meals')">
        <span>🥫</span>
        <span><strong>Use Soon:</strong> ${esc(p.name)}${extra} (${p.days_left < 0 ? 'expired' : p.days_left === 0 ? 'today' : `${p.days_left}d`})</span>
      </button>`);
  }
  for (const bl of (hub.upcoming_bills || []).slice(0, 2)) {
    chips.push(`
      <button type="button" class="hub-radar-chip is-gold" onclick="openHomeHubSection('bills')">
        <span>${esc(bl.icon || '🧾')}</span>
        <span><strong>${esc(bl.title)}</strong> (${fmtDaysCountdown(bl.days_until)})</span>
      </button>`);
  }
  for (const oc of (hub.upcoming_occasions || []).slice(0, 2)) {
    chips.push(`
      <button type="button" class="hub-radar-chip is-pink" onclick="openHomeHubSection('occasions')">
        <span>${esc(oc.icon || '🎂')}</span>
        <span><strong>${esc(oc.title)}</strong> (${fmtDaysCountdown(oc.days_until)})</span>
      </button>`);
  }
  for (const pm of (hub.due_pet_meds || []).slice(0, 1)) {
    chips.push(`
      <button type="button" class="hub-radar-chip is-blue" onclick="openHomeHubSection('pets')">
        <span>${esc(pm.pet_icon || '🐾')}</span>
        <span><strong>${esc(pm.pet_name)}:</strong> ${esc(pm.title)} (${fmtDaysCountdown(pm.days_until)})</span>
      </button>`);
  }
  for (const pt of (hub.pets_today || []).slice(0, 2)) {
    chips.push(`
      <button type="button" class="hub-radar-chip is-blue" onclick="openHomeHubSection('pets')">
        <span>${esc(pt.icon || '🐾')}</span>
        <span><strong>${esc(pt.name)}:</strong> ${pt.last_feed_today ? `${esc(pt.last_feed_today.label)} (${esc(String(pt.last_feed_today.logged_at || '').slice(11, 16))})` : 'Not fed yet today'}</span>
      </button>`);
  }

  if (!chips.length) return '';
  const maxVisible = 4;
  const expanded = Boolean(hubState.radarExpanded);
  const visible = expanded ? chips : chips.slice(0, maxVisible);
  const hiddenCount = Math.max(0, chips.length - maxVisible);
  return `
    <div class="hub-radar-strip">
      ${visible.join('')}
      ${hiddenCount > 0 ? `
        <button type="button" class="hub-radar-chip hub-radar-more" onclick="hubState.radarExpanded=!hubState.radarExpanded;renderCurrentTab();">
          ${expanded ? 'Show less ▴' : `+${hiddenCount} more ▾`}
        </button>
      ` : ''}
    </div>
  `;
}

// ============================================================================
// 10. DESKTOP COLLAPSIBLE SIDEBAR (ICONS-ONLY MINI-RAIL)
// ============================================================================
function applySavedSidebarState() {
  try {
    const collapsed = localStorage.getItem('hq_rail_collapsed') === '1';
    const ws = document.querySelector('.workspace');
    const btn = document.getElementById('sidebar-collapse-btn');
    if (ws) ws.classList.toggle('rail-collapsed', collapsed);
    if (btn) {
      btn.textContent = collapsed ? '▶' : '◀';
      btn.title = collapsed ? 'Expand sidebar' : 'Collapse sidebar to icons';
    }
  } catch {}
}

function toggleDesktopSidebar() {
  const ws = document.querySelector('.workspace');
  if (!ws) return;
  const collapsed = ws.classList.toggle('rail-collapsed');
  try { localStorage.setItem('hq_rail_collapsed', collapsed ? '1' : '0'); } catch {}
  const btn = document.getElementById('sidebar-collapse-btn');
  if (btn) {
    btn.textContent = collapsed ? '▶' : '◀';
    btn.title = collapsed ? 'Expand sidebar' : 'Collapse sidebar to icons';
  }
}

// ============================================================================
// 11. GLOBAL QUICK SEARCH COMMAND PALETTE (Ctrl+K / Topbar 🔍)
// ============================================================================
const globalSearchState = {
  open: false,
  query: '',
  results: [],
  loading: false,
  timer: null,
};

function openGlobalSearch() {
  closeQuickAddMenu();
  globalSearchState.open = true;
  globalSearchState.query = '';
  const root = document.getElementById('cmd-palette-root');
  if (!root) return;
  root.classList.remove('hidden');
  root.innerHTML = `
    <div class="cmd-palette-box" onclick="event.stopPropagation()">
      <div class="cmd-palette-head">
        <span>🔍</span>
        <input id="cmd-palette-input" class="cmd-palette-input" type="text"
               placeholder="Search chores, Home Vault (boiler, paint), bills, recipes, shopping, notes…"
               autocomplete="off" spellcheck="false"
               oninput="onGlobalSearchInput(this.value)" />
        <button type="button" class="btn btn-xs" onclick="closeGlobalSearch()">ESC</button>
      </div>
      <div id="cmd-palette-results" class="cmd-palette-list">
        <div class="muted-xs" style="text-align:center;padding:22px;">Loading quick suggestions…</div>
      </div>
    </div>
  `;
  const inp = document.getElementById('cmd-palette-input');
  if (inp) setTimeout(() => inp.focus(), 20);
  runGlobalSearchFetch('');
}

function closeGlobalSearch() {
  globalSearchState.open = false;
  const root = document.getElementById('cmd-palette-root');
  if (root) {
    root.classList.add('hidden');
    root.innerHTML = '';
  }
}

function onGlobalSearchInput(val) {
  globalSearchState.query = String(val || '');
  if (globalSearchState.timer) clearTimeout(globalSearchState.timer);
  globalSearchState.timer = setTimeout(() => runGlobalSearchFetch(globalSearchState.query), 140);
}

async function runGlobalSearchFetch(q) {
  const listEl = document.getElementById('cmd-palette-results');
  if (!listEl) return;
  try {
    const res = await api(`/api/hub/search?q=${encodeURIComponent(q || '')}`);
    globalSearchState.results = res.results || [];
    if (!globalSearchState.open) return;
    if (!globalSearchState.results.length) {
      listEl.innerHTML = `<div class="muted-xs" style="text-align:center;padding:26px 12px;">No matches found for "${esc(q)}".</div>`;
      return;
    }
    listEl.innerHTML = globalSearchState.results.map((item, idx) => `
      <button type="button" class="cmd-palette-row" onclick="jumpToSearchResult(${idx})">
        <span class="cmd-row-ico">${esc(item.icon || '🔎')}</span>
        <div class="cmd-row-main">
          <div class="cmd-row-title">${esc(item.title)}</div>
          <div class="muted-xs">${esc(item.subtitle || '')}</div>
        </div>
        <span class="cmd-row-tag">${esc(item.tag)} →</span>
      </button>
    `).join('');
  } catch (err) {
    if (listEl) listEl.innerHTML = `<div class="muted-xs" style="text-align:center;padding:20px;color:var(--text-red);">${esc(err.message)}</div>`;
  }
}

async function jumpToSearchResult(idx) {
  const item = globalSearchState.results[idx];
  closeGlobalSearch();
  if (!item) return;
  if (item.kind === 'chore') {
    if (item.room_id) state.questsRoomFilter = String(item.room_id);
    await switchTab('quests');
  } else if (item.kind === 'vault') {
    hubState.vaultFilter = 'all';
    hubState.vaultSearch = item.title;
    await openHomeHubSection('vault');
  } else if (item.kind === 'bill') {
    await openHomeHubSection('bills');
  } else if (item.kind === 'bin') {
    await openHomeHubSection('bins');
  } else if (item.kind === 'occasion') {
    hubState.expandedOccasionIds.add(item.id);
    await openHomeHubSection('occasions');
  } else if (item.kind === 'pet') {
    await openHomeHubSection('pets');
  } else if (item.kind === 'recipe') {
    hubState.mealsSubTab = 'recipes';
    await switchTab('meals');
    if (typeof openViewRecipeModal === 'function') openViewRecipeModal(item.id);
  } else if (item.kind === 'pantry') {
    hubState.mealsSubTab = 'pantry';
    hubState.pantrySearch = item.title;
    await switchTab('meals');
  } else if (item.kind === 'shopping') {
    await switchTab('shopping');
  } else if (item.kind === 'note') {
    await switchTab('notes');
  } else if (item.kind === 'event') {
    await switchTab('calendar');
  }
}

// ============================================================================
// 12. TOPBAR QUICK-ADD MENU & MOBILE FLOATING QUICK-ADD SHEET
// ============================================================================
function toggleQuickAddMenu(ev) {
  if (ev) ev.stopPropagation();
  const menu = document.getElementById('quick-add-menu');
  if (menu) menu.classList.toggle('hidden');
}

function closeQuickAddMenu() {
  const menu = document.getElementById('quick-add-menu');
  if (menu) menu.classList.add('hidden');
}

function openMobileQuickAddSheet() {
  const petBtn = isPetCareEnabled()
    ? `<button type="button" class="btn" style="width:100%;justify-content:flex-start;padding:12px 14px;" onclick="closeModal();runQuickAddAction('pet')">🐾 Quick Log Pet Care</button>`
    : '';
  openModal(`
    <h2 style="font-family:'Space Grotesk',sans-serif;margin-bottom:12px;">＋ Quick Add</h2>
    <div style="display:flex;flex-direction:column;gap:8px;">
      <button type="button" class="btn btn-gold" style="width:100%;justify-content:flex-start;padding:12px 14px;" onclick="closeModal();runQuickAddAction('shopping')">🛒 Add Shopping Item</button>
      <button type="button" class="btn" style="width:100%;justify-content:flex-start;padding:12px 14px;" onclick="closeModal();runQuickAddAction('note')">📝 Stick Fridge Note</button>
      <button type="button" class="btn" style="width:100%;justify-content:flex-start;padding:12px 14px;" onclick="closeModal();runQuickAddAction('event')">📅 Add Calendar Event / Delivery</button>
      ${petBtn}
      <button type="button" class="btn btn-primary" style="width:100%;justify-content:flex-start;padding:12px 14px;" onclick="closeModal();runQuickAddAction('blitz')">⏱️ Start 15m Speed Clean Blitz</button>
    </div>
  `);
}

async function runQuickAddAction(action) {
  closeQuickAddMenu();
  if (action === 'shopping') {
    openQuickShoppingModal();
  } else if (action === 'note') {
    if (typeof openNoteModal === 'function') openNoteModal(null);
    else await switchTab('notes');
  } else if (action === 'event') {
    openFamilyEventModal(isoDateOffset(0));
  } else if (action === 'pet') {
    await openQuickPetLogModal();
  } else if (action === 'blitz') {
    if (typeof openSpeedCleanModal === 'function') openSpeedCleanModal();
  }
}

function openQuickShoppingModal() {
  openModal(`
    <h2 style="font-family:'Space Grotesk',sans-serif;margin-bottom:12px;">🛒 Quick Add to Shopping List</h2>
    <form onsubmit="submitQuickShoppingModal(event)">
      <div class="form-row">
        <div class="form-group">
          <label>Item *</label>
          <input name="name" placeholder="e.g. Milk, Bread, Batteries…" required maxlength="100" autofocus />
        </div>
        <div class="form-group">
          <label>Quantity</label>
          <input name="quantity" placeholder="e.g. 2, 500g" maxlength="40" />
        </div>
      </div>
      <div class="form-row">
        <div class="form-group">
          <label>List</label>
          <select name="list_scope">
            <option value="shared" selected>🏠 Shared Household List</option>
            ${!isHouseholdAccount() ? `<option value="private">🔒 My Private List</option>` : ''}
          </select>
        </div>
        <div class="form-group">
          <label>Category</label>
          <select name="category">
            <option value="Groceries">Groceries</option>
            <option value="Produce">Produce</option>
            <option value="Dairy & Eggs">Dairy &amp; Eggs</option>
            <option value="Meat & Fish">Meat &amp; Fish</option>
            <option value="Bakery">Bakery</option>
            <option value="Household">Household</option>
          </select>
        </div>
      </div>
      <div style="display:flex;justify-content:flex-end;gap:8px;margin-top:12px;">
        <button type="button" class="btn" onclick="closeModal()">Cancel</button>
        <button type="submit" class="btn btn-gold">+ Add to List</button>
      </div>
    </form>
  `);
}

async function submitQuickShoppingModal(e) {
  e.preventDefault();
  const fd = new FormData(e.target);
  try {
    await api('/api/shopping', {
      method: 'POST',
      body: JSON.stringify({
        list_scope: fd.get('list_scope') || 'shared',
        name: fd.get('name'),
        quantity: fd.get('quantity') || '',
        category: fd.get('category') || 'Groceries',
      }),
    });
    closeModal();
    toast('🛒 Added to Shopping List!', 'gold');
    await refreshAll(true);
  } catch (err) {
    toast(err.message, 'error');
  }
}

async function openQuickPetLogModal() {
  try {
    const r = await api('/api/hub/pets');
    const pets = r.pets || [];
    if (!pets.length) {
      await openHomeHubSection('pets');
      openPetModal(null);
      return;
    }
    const acts = [
      { id: 'breakfast', label: '🥣 Breakfast' },
      { id: 'dinner', label: '🍖 Dinner' },
      { id: 'walk', label: '🦮 Walked' },
      { id: 'meds', label: '💊 Meds' },
      { id: 'litter', label: '🧼 Litter/Cage' },
    ];
    openModal(`
      <h2 style="font-family:'Space Grotesk',sans-serif;margin-bottom:12px;">🐾 Quick Log Pet Care</h2>
      <div style="display:flex;flex-direction:column;gap:10px;">
        ${pets.map(p => `
          <div style="padding:10px 12px;border-radius:12px;background:var(--surface-inset);border:1px solid var(--border);">
            <div style="font-weight:800;margin-bottom:8px;">${esc(p.icon || '🐶')} ${esc(p.name)}</div>
            <div style="display:flex;gap:6px;flex-wrap:wrap;">
              ${acts.map(a => `<button type="button" class="btn btn-xs" onclick="quickLogPetAndClose(${p.id}, '${a.id}')">${a.label}</button>`).join('')}
            </div>
          </div>
        `).join('')}
      </div>
    `);
  } catch (err) {
    toast(err.message, 'error');
  }
}

async function quickLogPetAndClose(petId, actionType) {
  try {
    await api(`/api/hub/pets/${petId}/log`, { method: 'POST', body: JSON.stringify({ action_type: actionType }) });
    closeModal();
    toast('🐾 Pet care logged!', 'gold');
    await refreshAll(true);
  } catch (err) {
    toast(err.message, 'error');
  }
}

// ============================================================================
// 13. KITCHEN TABLET / WALL DISPLAY MODE (Fullscreen Clock + Auto-Refresh 60s)
// ============================================================================
const wallModeState = {
  active: false,
  clockTimer: null,
  refreshTimer: null,
};

function updateWallClockDom() {
  const el = document.getElementById('hq-wall-clock');
  if (!el) return;
  const now = new Date();
  el.textContent = now.toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' });
}

function enterWallMode() {
  closeQuickAddMenu();
  closeGlobalSearch();
  wallModeState.active = true;
  document.body.classList.add('wall-mode');
  if (state.tab !== 'overview') {
    switchTab('overview');
  } else {
    renderCurrentTab();
  }
  updateWallClockDom();
  if (wallModeState.clockTimer) clearInterval(wallModeState.clockTimer);
  if (wallModeState.refreshTimer) clearInterval(wallModeState.refreshTimer);
  wallModeState.clockTimer = setInterval(updateWallClockDom, 15000);
  wallModeState.refreshTimer = setInterval(() => {
    if (wallModeState.active && !document.hidden) {
      refreshAll(true).catch(() => {});
    }
  }, 60000);
}

function exitWallMode() {
  wallModeState.active = false;
  document.body.classList.remove('wall-mode');
  if (wallModeState.clockTimer) { clearInterval(wallModeState.clockTimer); wallModeState.clockTimer = null; }
  if (wallModeState.refreshTimer) { clearInterval(wallModeState.refreshTimer); wallModeState.refreshTimer = null; }
  renderCurrentTab();
}

function renderWallDisplayView(d, ov, avgHp, friendlyToday, urgentChores, dueTodos, shopItems, notes, dinner, tomorrowDinner) {
  const hub = ov.hub || {};
  const binsBanner = (hub.bins_tomorrow || []).length
    ? { title: '🌙 PUT OUT TONIGHT', text: hub.bins_tomorrow.map(b => `${b.icon} ${b.name}`).join(' • '), cls: 'is-gold' }
    : (hub.bins_today || []).length
    ? { title: '🚛 BIN DAY TODAY', text: hub.bins_today.map(b => `${b.icon} ${b.name}`).join(' • '), cls: 'is-green' }
    : null;
  const nowTime = new Date().toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' });
  const comingUp = [
    ...(hub.upcoming_events || []).slice(0, 3).map(e => `${esc(e.icon || '📅')} <strong>${esc(e.title)}</strong> <span class="muted-xs">(${esc(formatFriendlyDate(e.event_date))}${e.event_time ? ` ${esc(e.event_time)}` : ''})</span>`),
    ...(hub.upcoming_bills || []).slice(0, 2).map(b => `${esc(b.icon || '🧾')} <strong>${esc(b.title)}</strong> <span class="muted-xs">(${fmtDaysCountdown(b.days_until)})</span>`),
    ...(hub.upcoming_occasions || []).slice(0, 2).map(o => `${esc(o.icon || '🎂')} <strong>${esc(o.title)}</strong> <span class="muted-xs">(${fmtDaysCountdown(o.days_until)})</span>`),
    ...(hub.expiring_pantry || []).slice(0, 2).map(p => `🥫 Use Soon: <strong>${esc(p.name)}</strong> <span class="muted-xs">(${p.days_left <= 0 ? 'today' : `${p.days_left}d`})</span>`),
  ].slice(0, 5);

  return `
    <div class="wall-display-shell">
      <div class="wall-top">
        <div>
          <div id="hq-wall-clock" class="wall-clock">${esc(nowTime)}</div>
          <div class="wall-date">${esc(friendlyToday)} • ${esc(d.household_icon || '⚡')} ${esc(d.household_name || 'HouseQuest HQ')}</div>
        </div>
        <div class="wall-top-badges">
          ${binsBanner ? `
            <div class="wall-pill ${binsBanner.cls}">
              <div class="wall-pill-kicker">${binsBanner.title}</div>
              <div class="wall-pill-val">${esc(binsBanner.text)}</div>
            </div>
          ` : ''}
          <div class="wall-pill ${avgHp <= 35 ? 'is-red' : avgHp <= 65 ? 'is-gold' : 'is-green'}">
            <div class="wall-pill-kicker">HOUSE HP</div>
            <div class="wall-pill-val mono">${avgHp}%</div>
          </div>
          <button type="button" class="btn btn-sm" onclick="exitWallMode()">✕ Exit Wall Mode <span class="muted-xs">↻ 60s</span></button>
        </div>
      </div>

      <div class="wall-grid">
        <div class="card wall-tile">
          <h3>🧹 Urgent Today</h3>
          <div style="display:flex;flex-direction:column;gap:8px;">
            ${urgentChores.slice(0, 4).map(c => `
              <div class="dash-task-row">
                <div style="min-width:0;flex:1;">
                  <div class="dash-task-title">${esc(c.room_icon)} ${esc(c.title)}</div>
                  <div class="muted-xs">${esc(c.room_name)} • ${c.health?.hp ?? 100}% HP</div>
                </div>
                <button type="button" class="btn btn-green btn-xs" onclick="completeChore(${c.id})">✓ Done</button>
              </div>
            `).join('')}
            ${dueTodos.slice(0, 2).map(t => `
              <div class="dash-task-row">
                <div style="min-width:0;flex:1;">
                  <div class="dash-task-title">📋 ${esc(t.title)}</div>
                  <div class="muted-xs">Quest Due Today</div>
                </div>
                <button type="button" class="btn btn-primary btn-xs" onclick="completeTodo(${t.id})">✓ Done</button>
              </div>
            `).join('')}
            ${(hub.pets_today || []).map(pt => `
              <div class="wall-pet-row">
                <span>${esc(pt.icon || '🐾')} <strong>${esc(pt.name)}:</strong> ${pt.last_feed_today ? `${esc(pt.last_feed_today.label)} (${esc(String(pt.last_feed_today.logged_at || '').slice(11, 16))})` : 'Not fed yet today'}</span>
              </div>
            `).join('')}
          </div>
        </div>

        <div class="card wall-tile">
          <h3>🍽️ Meals &amp; Coming Up</h3>
          <div class="wall-dinner-box">
            <div class="muted-xs" style="font-weight:800;letter-spacing:0.05em;">TONIGHT'S DINNER</div>
            <div style="font-size:1.2rem;font-weight:800;margin-top:3px;">
              ${dinner ? `${esc(dinner.icon)} ${esc(dinner.title)}` : 'Not planned yet'}
            </div>
            ${tomorrowDinner ? `<div class="muted-xs" style="margin-top:4px;">Tomorrow: <strong>${esc(tomorrowDinner.icon)} ${esc(tomorrowDinner.title)}</strong></div>` : ''}
          </div>
          <div style="display:flex;flex-direction:column;gap:7px;margin-top:10px;">
            ${comingUp.length ? comingUp.map(line => `<div class="wall-event-row">${line}</div>`).join('') : `<div class="muted-xs">Nothing else upcoming — enjoy your day!</div>`}
          </div>
        </div>

        <div class="card wall-tile">
          <h3>📝 Fridge Notes &amp; 🛒 Shopping</h3>
          ${notes.length ? notes.slice(0, 2).map(n => `
            <div class="wall-postit note-${esc(n.color || 'yellow')}">
              <div style="font-weight:800;">${esc(n.magnet_emoji || '📌')} ${esc(n.title || 'Note')}</div>
              <div style="margin-top:3px;font-size:0.84rem;">${esc(String(n.body || '').slice(0, 140))}</div>
            </div>
          `).join('') : ''}
          <div style="margin-top:10px;">
            <div class="muted-xs" style="font-weight:800;margin-bottom:6px;">🛒 SHARED SHOPPING (${shopItems.length})</div>
            ${shopItems.length ? `
              <div style="display:flex;flex-direction:column;gap:5px;">
                ${shopItems.slice(0, 6).map(it => `
                  <button type="button" class="dash-shop-row" onclick="toggleOverviewShopItem(${it.id})">
                    <span class="dash-shop-box"></span>
                    <span style="flex:1;text-align:left;">${esc(it.name)}</span>
                    ${it.quantity ? `<span class="muted-xs">${esc(it.quantity)}</span>` : ''}
                  </button>
                `).join('')}
              </div>
            ` : `<div class="muted-xs">All clear!</div>`}
          </div>
        </div>
      </div>
    </div>
  `;
}

// Global keyboard shortcuts (Ctrl+K for Quick Search, Escape closes Search / Quick Add / Wall Mode)
document.addEventListener('keydown', (e) => {
  if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
    if (document.getElementById('app') && !document.getElementById('app').classList.contains('hidden')) {
      e.preventDefault();
      if (globalSearchState.open) closeGlobalSearch();
      else openGlobalSearch();
    }
  } else if (e.key === 'Escape') {
    if (globalSearchState.open) closeGlobalSearch();
    closeQuickAddMenu();
    if (wallModeState.active) exitWallMode();
  }
});

document.addEventListener('click', (e) => {
  if (!e.target.closest('#quick-add-wrap')) closeQuickAddMenu();
});
