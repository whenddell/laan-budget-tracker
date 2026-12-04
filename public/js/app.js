function escapeHTML(value) {
  return String(value ?? '').replace(
    /[&<>"']/g,
    (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]
  );
}

const state = {
  activeView: 'overview',
  monthlyBudget: 0,
  txFilter: 'all',
  txModalType: 'expense',
  transactions: [],
  ratesFromPHP: { PHP: 1 },
  activeTripId: null,
  trips: [],
};
const el = (id) => document.getElementById(id);
const today = () => {
  const parts = new Intl.DateTimeFormat('en-US', {
    timeZone: 'Asia/Manila',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).formatToParts(new Date());
  return ['year', 'month', 'day'].map((k) => parts.find((p) => p.type === k).value).join('-');
};
const monthKey = () => today().slice(0, 7);
const monthLabel = () =>
  new Date(monthKey() + '-01T00:00:00').toLocaleDateString('en-US', {
    month: 'long',
    year: 'numeric',
  });
async function api(url, method = 'GET', body) {
  const r = await fetch(url, {
    method,
    headers: body ? { 'Content-Type': 'application/json' } : {},
    ...(body ? { body: JSON.stringify(body) } : {}),
  });
  if (r.status === 401) {
    window.handleSessionExpired?.();
    throw new Error('Please sign in.');
  }
  const data = await r.json();
  if (!r.ok) throw new Error(data.message || 'Request failed.');
  return data;
}
function notify(message) {
  el('app-message').textContent = message;
  el('app-message').hidden = false;
  clearTimeout(notify.timer);
  notify.timer = setTimeout(() => (el('app-message').hidden = true), 6000);
}
// Use an accessible native dialog with Laan styling, not a browser confirm popup.
function confirmDeletion(title, description, actionLabel) {
  const dialog = el('delete-dialog');
  if (dialog.open) return Promise.resolve(false);
  el('delete-title').textContent = title;
  el('delete-description').textContent = description;
  el('delete-confirm-button').textContent = actionLabel;
  dialog.returnValue = 'cancel';
  return new Promise((resolve) => {
    dialog.addEventListener('close', () => resolve(dialog.returnValue === 'delete'), {
      once: true,
    });
    dialog.showModal();
  });
}
let pendingActions = 0;
async function runAction(e, fn) {
  e?.preventDefault();
  const button = e?.submitter;
  if (button?.disabled) return;
  if (button) button.disabled = true;
  pendingActions++;
  try {
    await fn();
  } catch (err) {
    notify(err.message);
  } finally {
    pendingActions--;
    if (button) button.disabled = false;
  }
}
async function loadTransactions() {
  state.transactions = (await api('/api/transactions')).map((t) => ({
    ...t,
    id: Number(t.id),
    amount: Number(t.amount),
  }));
  const select = el('tx-month-select'),
    previous = select.value;
  select.replaceChildren(new Option('All months', 'all'));
  for (const m of [...new Set([monthKey(), ...state.transactions.map((t) => t.date.slice(0, 7))])]
    .sort()
    .reverse())
    select.add(
      new Option(
        new Date(m + '-01T00:00:00').toLocaleDateString('en-US', {
          month: 'long',
          year: 'numeric',
        }),
        m
      )
    );
  select.value = [...select.options].some((o) => o.value === previous) ? previous : 'all';
}
async function loadBudget() {
  const [year, month] = monthKey().split('-').map(Number);
  const rows = await api('/api/budgets');
  state.monthlyBudget = Number(rows.find((b) => b.year === year && b.month === month)?.amount || 0);
}
async function loadTrips() {
  state.trips = (await api('/api/trips')).map((t) => ({
    id: String(t.id),
    name: t.name,
    destination: t.destination,
    date: t.travel_date,
    currency: t.currency,
    targetBudgetPHP: Number(t.target_budget_php),
    expenses: (t.trip_expenses || []).map((e) => ({
      id: Number(e.id),
      category: e.category,
      description: e.description,
      amountLocal: Number(e.amount_local),
    })),
  }));
  if (!state.trips.some((t) => t.id === state.activeTripId))
    state.activeTripId = state.trips[0]?.id || null;
}

// --- UTILITIES ---
function formatPHP(val) {
  return (
    '₱' +
    Number(val).toLocaleString('en-PH', { minimumFractionDigits: 2, maximumFractionDigits: 2 })
  );
}
function formatPHPShort(val) {
  return '₱' + Math.round(val).toLocaleString('en-PH');
}
function formatDate(iso) {
  const d = new Date(iso + 'T00:00:00');
  return d.toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' });
}
function getCategoryIcon(cat) {
  const map = {
    'Groceries & Food': 'shopping_bag',
    'Housing & Utilities': 'bolt',
    Transport: 'local_taxi',
    'Leisure & Self-care': 'spa',
    'Freelance Income': 'arrow_downward',
    'Salary & Retainer': 'arrow_downward',
  };
  return map[cat] || 'receipt_long';
}

// --- NAVIGATION ---
function navigateTo(viewId) {
  window.chooseView(viewId);
}
function renderView(viewId) {
  state.activeView = viewId;
  document
    .querySelectorAll('.view-section')
    .forEach((node) => node.classList.toggle('hidden', node.id !== 'view-' + viewId));
  if (viewId === 'overview') renderOverview();
  if (viewId === 'transactions') renderTransactions();
  if (viewId === 'plan-a-trip') renderPlanATrip();
}

// --- OVERVIEW RENDERING ---
function renderOverview() {
  const incomeTx = state.transactions.filter(
    (t) => t.type === 'income' && t.date.startsWith(monthKey())
  );
  const expenseTx = state.transactions.filter(
    (t) => t.type === 'expense' && t.date.startsWith(monthKey())
  );

  const totalIncome = incomeTx.reduce((s, t) => s + t.amount, 0);
  const totalExpenses = expenseTx.reduce((s, t) => s + t.amount, 0);
  const balance = state.transactions.reduce(
    (a, t) => a + (t.type === 'income' ? t.amount : -t.amount),
    0
  );
  el('overview-balance-badge').textContent = balance >= 0 ? 'Current balance' : 'Negative balance';

  document.getElementById('overview-balance').textContent = formatPHP(balance);
  document.getElementById('overview-income').textContent = formatPHP(totalIncome);
  document.getElementById('overview-income-count').textContent =
    `${incomeTx.length} inflow${incomeTx.length === 1 ? '' : 's'} recorded this month`;
  document.getElementById('overview-expenses').textContent = formatPHP(totalExpenses);

  const remaining = Math.max(0, state.monthlyBudget - totalExpenses);
  const pct =
    state.monthlyBudget > 0 ? Math.min(100, (totalExpenses / state.monthlyBudget) * 100) : 0;
  const [y, m, d] = today().split('-').map(Number);
  const daysLeft = Math.max(1, new Date(y, m, 0).getDate() - d + 1);
  const dailySafe = Math.round(remaining / daysLeft);
  el('budget-days-left').textContent = `${daysLeft} day${daysLeft === 1 ? '' : 's'} left`;

  document.getElementById('overview-expenses-sub').textContent = !state.monthlyBudget
    ? 'Set a monthly budget to get started'
    : totalExpenses <= state.monthlyBudget
      ? `Tracking ${formatPHPShort(remaining)} under baseline`
      : `Over baseline by ${formatPHPShort(totalExpenses - state.monthlyBudget)}`;

  document.getElementById('budget-spent').textContent = formatPHPShort(totalExpenses);
  document.getElementById('budget-limit-label').textContent = state.monthlyBudget
    ? `spent of ${formatPHPShort(state.monthlyBudget)} limit`
    : '· No budget set';
  document.getElementById('budget-percent').textContent = state.monthlyBudget
    ? `${((totalExpenses / state.monthlyBudget) * 100).toFixed(1)}%`
    : '—';
  document.getElementById('budget-progress-bar').style.width = `${pct}%`;
  document.getElementById('budget-buffer-meta').textContent = state.monthlyBudget
    ? totalExpenses > state.monthlyBudget
      ? `${formatPHP(totalExpenses - state.monthlyBudget)} over budget`
      : `${formatPHP(remaining)} buffer left`
    : 'No limit set';
  document.getElementById('budget-remaining').textContent = formatPHP(remaining);
  document.getElementById('budget-daily').textContent = state.monthlyBudget
    ? `${formatPHPShort(dailySafe)} / day`
    : '—';

  // Category Breakdown & Donut
  const catTotals = Object.create(null);
  expenseTx.forEach((t) => {
    catTotals[t.category] = (catTotals[t.category] || 0) + t.amount;
  });
  const catEntries = Object.entries(catTotals).sort((a, b) => b[1] - a[1]);
  const colors = ['#52796F', '#3A6057', '#C86D5B', '#D9DBD6', '#799F94'];

  document.getElementById('category-bucket-count').textContent =
    `${catEntries.length} active bucket${catEntries.length === 1 ? '' : 's'}`;
  document.getElementById('donut-total').textContent =
    totalExpenses >= 1000
      ? `₱${(totalExpenses / 1000).toFixed(1)}k`
      : formatPHPShort(totalExpenses);

  const svg = document.getElementById('category-donut-svg');
  svg.innerHTML =
    '<circle class="text-surface-container" cx="80" cy="80" fill="transparent" r="62" stroke="currentColor" stroke-width="15"></circle>';
  const legend = document.getElementById('category-legend');
  legend.innerHTML = '';

  const circumference = 2 * Math.PI * 62; // ~389.56
  let offset = 0;

  catEntries.forEach(([cat, amt], idx) => {
    const share = totalExpenses > 0 ? amt / totalExpenses : 0;
    const dash = share * circumference;
    const color = colors[idx % colors.length];

    if (dash > 0) {
      const circle = document.createElementNS('http://www.w3.org/2000/svg', 'circle');
      circle.setAttribute('cx', '80');
      circle.setAttribute('cy', '80');
      circle.setAttribute('r', '62');
      circle.setAttribute('fill', 'transparent');
      circle.setAttribute('stroke', color);
      circle.setAttribute('stroke-width', '15');
      circle.setAttribute('stroke-dasharray', `${Math.max(0, dash - 4)} ${circumference}`);
      circle.setAttribute('stroke-dashoffset', `${-offset}`);
      circle.setAttribute('stroke-linecap', 'round');
      svg.appendChild(circle);
      offset += dash;
    }

    legend.innerHTML += `
          <div class="flex items-center justify-between text-body-sm py-1">
            <div class="flex items-center gap-space-xs">
              <span class="w-3 h-3 rounded-full" style="background-color: ${color}"></span>
              <span class="font-label-md text-label-md text-on-surface">${escapeHTML(cat)}</span>
            </div>
            <div class="flex items-center gap-space-sm">
              <span class="font-label-sm text-label-sm text-on-surface-variant">${(share * 100).toFixed(1)}%</span>
              <span class="font-label-md text-label-md text-on-surface font-semibold">${formatPHPShort(amt)}</span>
            </div>
          </div>
        `;
  });

  // Recent Transactions (top 5)
  const recentList = document.getElementById('overview-recent-list');
  const sorted = [...state.transactions].sort((a, b) => b.date.localeCompare(a.date)).slice(0, 5);
  recentList.innerHTML = sorted.length
    ? sorted
        .map((tx) => {
          const isInc = tx.type === 'income';
          return `
          <div class="recent-row flex items-center justify-between p-space-md rounded-xl hover:bg-surface-container-low transition-colors duration-150">
            <div class="flex items-center gap-space-md">
              <div class="w-10 h-10 rounded-xl ${isInc ? 'bg-on-tertiary-container text-tertiary' : 'bg-surface-container text-on-surface-variant'} flex items-center justify-center">
                <span class="material-symbols-outlined text-[20px]">${escapeHTML(getCategoryIcon(tx.category))}</span>
              </div>
              <div class="flex flex-col">
                <span class="font-headline-sm text-body-lg text-on-surface font-semibold leading-tight">${escapeHTML(tx.description)}</span>
                <span class="font-body-sm text-body-sm text-on-surface-variant">${escapeHTML(tx.category)} • ${formatDate(tx.date)}</span>
              </div>
            </div>
            <div class="flex flex-col items-end">
              <span class="font-headline-sm text-headline-sm ${isInc ? 'text-tertiary' : 'text-on-surface'} font-semibold">${isInc ? '+' : '-'}${formatPHP(tx.amount)}</span>
              <span class="font-label-sm text-label-sm ${isInc ? 'text-tertiary font-medium' : 'text-on-surface-variant'}">${escapeHTML(tx.account || 'Primary Account')}</span>
            </div>
          </div>
        `;
        })
        .join('')
    : '<p class="text-on-surface-variant p-4">No transactions yet. Add your first transaction.</p>';
}

// --- TRANSACTIONS RENDERING ---
function setTxFilter(filter) {
  state.txFilter = filter;
  document.querySelectorAll('.tx-filter-pill').forEach((pill) => {
    if (pill.dataset.filter === filter) {
      pill.className =
        'tx-filter-pill px-space-md py-1.5 rounded-full font-label-md text-label-md transition-colors bg-primary-container text-on-primary-container';
    } else {
      pill.className =
        'tx-filter-pill px-space-md py-1.5 rounded-full font-label-md text-label-md transition-colors text-on-surface-variant hover:text-on-surface';
    }
  });
  renderTransactions();
}

function renderTransactions() {
  const search = (document.getElementById('tx-search-input').value || '').toLowerCase();
  const month = document.getElementById('tx-month-select').value;

  const filtered = state.transactions
    .filter((t) => state.txFilter === 'all' || t.type === state.txFilter)
    .filter((t) => month === 'all' || t.date.startsWith(month))
    .filter(
      (t) =>
        t.description.toLowerCase().includes(search) || t.category.toLowerCase().includes(search)
    )
    .sort((a, b) => b.date.localeCompare(a.date));

  const tbody = document.getElementById('tx-table-body');
  const empty = document.getElementById('tx-empty-state');

  if (filtered.length === 0) {
    tbody.innerHTML = '';
    empty.classList.remove('hidden');
    return;
  }
  empty.classList.add('hidden');

  tbody.innerHTML = filtered
    .map((tx) => {
      const isInc = tx.type === 'income';
      return `
          <tr role="row" class="transaction-row hover:bg-surface-container-low/60 transition-colors">
            <td class="py-3.5 px-space-lg">
              <div class="flex items-center gap-space-sm">
                <div class="w-9 h-9 rounded-lg ${isInc ? 'bg-on-tertiary-container text-tertiary' : 'bg-surface-container text-on-surface-variant'} flex items-center justify-center shrink-0">
                  <span class="material-symbols-outlined text-[18px]">${escapeHTML(getCategoryIcon(tx.category))}</span>
                </div>
                <span class="font-label-lg text-label-lg text-on-surface font-semibold">${escapeHTML(tx.description)}</span>
              </div>
            </td>
            <td class="py-3.5 px-space-md">
              <span class="px-2.5 py-1 rounded-full bg-surface-container-low text-on-surface-variant font-label-sm text-label-sm">${escapeHTML(tx.category)}</span>
            </td>
            <td class="py-3.5 px-space-md font-body-sm text-body-sm text-on-surface-variant">${formatDate(tx.date)}</td>
            <td class="py-3.5 px-space-md text-right font-label-lg text-label-lg font-semibold ${isInc ? 'text-tertiary' : 'text-on-surface'}">
              ${isInc ? '+' : '-'}${formatPHP(tx.amount)}
            </td>
            <td class="py-3.5 px-space-lg text-right">
              <div class="inline-flex items-center gap-1">
                <button type="button" onclick="openTransactionModal(${tx.id})" title="Edit" aria-label="Edit transaction" class="p-1.5 rounded-lg text-on-surface-variant hover:text-primary hover:bg-surface-container transition-colors">
                  <span class="material-symbols-outlined text-[18px]">edit</span>
                </button>
                <button type="button" onclick="deleteTransaction(${tx.id})" title="Delete" aria-label="Delete transaction" class="p-1.5 rounded-lg text-on-surface-variant hover:text-error hover:bg-error-container/40 transition-colors">
                  <span class="material-symbols-outlined text-[18px]">delete</span>
                </button>
              </div>
            </td>
          </tr>
        `;
    })
    .join('');
}

// --- TRANSACTION MODAL ---
function openTransactionModal(editId = null) {
  const modal = document.getElementById('modal-transaction');
  modal.classList.remove('hidden');
  modal.classList.add('flex');

  if (editId) {
    const tx = state.transactions.find((t) => t.id === editId);
    document.getElementById('tx-modal-title').textContent = 'Edit Transaction';
    document.getElementById('tx-edit-id').value = tx.id;
    setTxModalType(tx.type);
    document.getElementById('tx-amount').value = tx.amount;
    if (![...el('tx-category').options].some((o) => o.value === tx.category))
      el('tx-category').add(new Option(tx.category, tx.category));
    el('tx-category').value = tx.category;
    document.getElementById('tx-desc').value = tx.description;
    document.getElementById('tx-date').value = tx.date;
  } else {
    document.getElementById('tx-modal-title').textContent = 'Add Transaction';
    document.getElementById('tx-edit-id').value = '';
    setTxModalType('expense');
    document.getElementById('tx-amount').value = '';
    document.getElementById('tx-desc').value = '';
    document.getElementById('tx-date').value = today();
    el('tx-category').value = 'Groceries & Food';
  }
}

function closeTransactionModal() {
  const modal = document.getElementById('modal-transaction');
  modal.classList.add('hidden');
  modal.classList.remove('flex');
}

function setTxModalType(type) {
  state.txModalType = type;
  const expBtn = document.getElementById('btn-type-expense');
  const incBtn = document.getElementById('btn-type-income');
  if (type === 'expense') {
    expBtn.className =
      'py-2 rounded-md font-label-md text-label-md transition-colors bg-surface-container-lowest text-on-surface shadow-sm';
    incBtn.className =
      'py-2 rounded-md font-label-md text-label-md transition-colors text-on-surface-variant';
  } else {
    incBtn.className =
      'py-2 rounded-md font-label-md text-label-md transition-colors bg-surface-container-lowest text-tertiary shadow-sm';
    expBtn.className =
      'py-2 rounded-md font-label-md text-label-md transition-colors text-on-surface-variant';
  }
}

function saveTransaction(e) {
  return runAction(e, async () => {
    const editId = el('tx-edit-id').value;
    const body = {
      type: state.txModalType,
      amount: Number(el('tx-amount').value),
      category: el('tx-category').value,
      description: el('tx-desc').value.trim(),
      date: el('tx-date').value,
    };
    await api('/api/transactions' + (editId ? '/' + editId : ''), editId ? 'PUT' : 'POST', body);
    closeTransactionModal();
    await loadTransactions();
    renderOverview();
    renderTransactions();
    notify('Transaction saved.');
  });
}

async function deleteTransaction(id) {
  if (
    !(await confirmDeletion(
      'Delete transaction?',
      'This transaction will be permanently removed from your records and your balance will be updated.',
      'Delete transaction'
    ))
  )
    return;
  return runAction(null, async () => {
    await api('/api/transactions/' + id, 'DELETE');
    await loadTransactions();
    renderOverview();
    renderTransactions();
    notify('Transaction deleted.');
  });
}

// --- BUDGET MODAL ---
function openBudgetModal() {
  document.getElementById('budget-limit-input').value = state.monthlyBudget || '';
  const modal = document.getElementById('modal-budget');
  modal.classList.remove('hidden');
  modal.classList.add('flex');
}
function closeBudgetModal() {
  const modal = document.getElementById('modal-budget');
  modal.classList.add('hidden');
  modal.classList.remove('flex');
}
function saveBudget(e) {
  return runAction(e, async () => {
    const [year, month] = monthKey().split('-').map(Number);
    await api('/api/budgets', 'POST', {
      amount: Number(el('budget-limit-input').value),
      year,
      month,
    });
    closeBudgetModal();
    await loadBudget();
    renderOverview();
    notify('Budget updated.');
  });
}

// --- PLAN A TRIP & CURRENCY CONVERTER ---
async function fetchLiveRates() {
  const badge = document.getElementById('fx-status-badge');
  badge.textContent = 'Updating...';
  try {
    const res = await fetch('/api/currency/rates');
    if (!res.ok) throw new Error('Network error');
    const data = await res.json();
    state.ratesFromPHP = { ...data.rates, PHP: 1 };
    state.rateDate = data.date;
    badge.textContent = 'Frankfurter rates';
  } catch (err) {
    badge.textContent = state.rateDate ? 'Offline · last fetched rates' : 'Rates unavailable';
  }
  updateConverter();
  renderPlanATrip();
}

function convertCurrency(amount, from, to) {
  if (from === to) return amount;
  const fromRate = state.ratesFromPHP[from];
  const toRate = state.ratesFromPHP[to];
  const inPHP = amount / fromRate;
  return inPHP * toRate;
}

function updateConverter() {
  const amount = parseFloat(document.getElementById('fx-amount').value) || 0;
  const from = document.getElementById('fx-from').value;
  const to = document.getElementById('fx-to').value;

  const converted = convertCurrency(amount, from, to);
  const unitRate = convertCurrency(1, from, to);

  if (!Number.isFinite(converted)) {
    el('fx-result').textContent = 'Unavailable';
    el('fx-rate-info').textContent = 'Exchange rates could not be loaded.';
    return;
  }
  document.getElementById('fx-result').textContent =
    `${to} ${converted.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
  document.getElementById('fx-rate-info').textContent =
    `1 ${from} = ${unitRate.toFixed(4)} ${to}${state.rateDate ? ` · ${state.rateDate}` : ''}`;
}

function swapCurrencies() {
  const fromEl = document.getElementById('fx-from');
  const toEl = document.getElementById('fx-to');
  const temp = fromEl.value;
  fromEl.value = toEl.value;
  toEl.value = temp;
  updateConverter();
}

function renderPlanATrip() {
  const activeTrip = state.trips.find((t) => t.id === state.activeTripId) || state.trips[0];
  el('trip-empty').hidden = !!activeTrip;
  el('trip-details').hidden = !activeTrip;
  if (!activeTrip) {
    el('saved-trips-list').textContent = 'No saved trips yet.';
    return;
  }
  state.activeTripId = activeTrip.id;
  document.getElementById('active-trip-name').textContent = activeTrip.name;
  document.getElementById('active-trip-date').textContent = activeTrip.date;
  document.getElementById('active-trip-dest').textContent =
    `${activeTrip.destination} • Currency: ${activeTrip.currency}`;

  let totalPHP = 0;
  const listEl = document.getElementById('trip-expenses-list');
  if (activeTrip.expenses.length === 0) {
    listEl.innerHTML =
      '<p class="text-body-sm text-on-surface-variant py-4 text-center">No planned expenses yet. Add one above!</p>';
  } else {
    listEl.innerHTML = activeTrip.expenses
      .map((exp) => {
        const phpVal = convertCurrency(exp.amountLocal, activeTrip.currency, 'PHP');
        totalPHP += phpVal;
        return `
            <div class="trip-expense-row flex items-center justify-between p-space-md rounded-xl hover:bg-surface-container-low transition-colors">
              <div class="flex items-center gap-space-sm">
                <span class="px-2.5 py-1 rounded-full bg-surface-container text-on-surface-variant font-label-sm text-label-sm">${escapeHTML(exp.category)}</span>
                <span class="font-label-lg text-label-lg text-on-surface font-medium">${escapeHTML(exp.description)}</span>
              </div>
              <div class="flex items-center gap-space-md">
                <div class="text-right">
                  <div class="font-label-lg text-label-lg text-on-surface font-semibold">${escapeHTML(activeTrip.currency)} ${exp.amountLocal.toLocaleString()}</div>
                  <div class="font-label-sm text-label-sm text-on-surface-variant">≈ ${Number.isFinite(phpVal) ? formatPHP(phpVal) : 'Rate unavailable'}</div>
                </div>
                <button type="button" onclick="deleteTripExpense(${exp.id})" class="p-1.5 rounded-lg text-on-surface-variant hover:text-error hover:bg-error-container/40 transition-colors">
                  <span class="material-symbols-outlined text-[18px]">delete</span>
                </button>
              </div>
            </div>
          `;
      })
      .join('');
  }

  const buffer = activeTrip.targetBudgetPHP - totalPHP;
  document.getElementById('trip-target-budget').textContent = formatPHP(activeTrip.targetBudgetPHP);
  document.getElementById('trip-estimated-total').textContent = Number.isFinite(totalPHP)
    ? formatPHP(totalPHP)
    : 'Unavailable';
  const bufEl = document.getElementById('trip-remaining-buffer');
  bufEl.textContent = Number.isFinite(buffer) ? formatPHP(buffer) : 'Unavailable';
  bufEl.className = `font-headline-sm text-headline-sm ${buffer >= 0 ? 'text-tertiary' : 'text-error'}`;

  // Other Saved Itineraries
  const savedList = document.getElementById('saved-trips-list');
  savedList.innerHTML = state.trips
    .filter((t) => t.id !== activeTrip.id)
    .map(
      (t) => `
          <button type="button" onclick="selectTrip('${t.id}')" class="w-full text-left p-space-md rounded-xl bg-surface-container-low hover:bg-surface-container transition-colors flex items-center justify-between">
            <div>
              <div class="font-label-lg text-label-lg text-on-surface font-semibold">${escapeHTML(t.name)}</div>
              <div class="font-label-sm text-label-sm text-on-surface-variant">${escapeHTML(t.destination)} • ${escapeHTML(t.date)}</div>
            </div>
            <span class="material-symbols-outlined text-primary">chevron_right</span>
          </button>
        `
    )
    .join('');
}

function selectTrip(tripId) {
  state.activeTripId = tripId;
  renderPlanATrip();
}

function addTripExpense(e) {
  return runAction(e, async () => {
    await api('/api/trips/' + state.activeTripId + '/expenses', 'POST', {
      category: el('trip-exp-cat').value,
      description: el('trip-exp-desc').value.trim(),
      amount_local: Number(el('trip-exp-amount').value),
    });
    el('trip-exp-desc').value = '';
    el('trip-exp-amount').value = '';
    await loadTrips();
    renderPlanATrip();
    notify('Expense saved.');
  });
}

async function deleteTripExpense(id) {
  const tripId = state.activeTripId;
  if (
    !tripId ||
    !(await confirmDeletion(
      'Delete planned expense?',
      'This expense will be removed from your trip budget. This cannot be undone.',
      'Delete expense'
    ))
  )
    return;
  return runAction(null, async () => {
    await api('/api/trips/' + tripId + '/expenses/' + id, 'DELETE');
    await loadTrips();
    renderPlanATrip();
    notify('Planned expense deleted.');
  });
}

// --- NEW TRIP MODAL ---
function openTripModal() {
  const modal = document.getElementById('modal-trip');
  modal.classList.remove('hidden');
  modal.classList.add('flex');
}
function closeTripModal() {
  const modal = document.getElementById('modal-trip');
  modal.classList.add('hidden');
  modal.classList.remove('flex');
}
function saveNewTrip(e) {
  return runAction(e, async () => {
    const t = await api('/api/trips', 'POST', {
      name: el('new-trip-name').value.trim(),
      destination: el('new-trip-dest').value.trim(),
      travel_date: el('new-trip-date').value.trim(),
      currency: el('new-trip-currency').value,
      target_budget_php: Number(el('new-trip-budget').value),
    });
    state.activeTripId = String(t.id);
    e.target.reset();
    closeTripModal();
    await loadTrips();
    renderPlanATrip();
    notify('Trip created.');
  });
}

async function deleteTrip() {
  const tripId = state.activeTripId;
  if (!tripId) return;
  const trip = state.trips.find((t) => t.id === tripId);
  if (
    !(await confirmDeletion(
      'Delete trip?',
      `“${trip?.name || 'This trip'}” and all its planned expenses will be permanently deleted. This cannot be undone.`,
      'Delete trip'
    ))
  )
    return;
  return runAction(null, async () => {
    await api('/api/trips/' + tripId, 'DELETE');
    await loadTrips();
    renderPlanATrip();
    notify('Trip deleted.');
  });
}
async function loadDashboard(user) {
  el('greeting').textContent = 'Hello, ' + user.name.split(' ')[0] + '!';
  el('overview-month').textContent = monthLabel();
  el('budget-cycle').textContent = 'Current month · ' + monthLabel();
  await Promise.all([loadTransactions(), loadBudget(), loadTrips()]);
  renderOverview();
  renderTransactions();
  renderPlanATrip();
  updateConverter();
}
