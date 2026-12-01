
/*
 * LAAN — Personal Budget Tracker
 *
 * Frontend application
 * - Object-oriented architecture
 * - Supabase authentication
 * - Express REST API
 * - Persistent page navigation
 * - Skeleton loading
 * - Transactions and budgets
 * - Trip planning and currency conversion
 */

'use strict';

// ============================================
// 1. GLOBAL UTILITIES
// ============================================

const $ = (selector) => document.querySelector(selector);

const $$ = (selector) =>
  Array.from(document.querySelectorAll(selector));

const PAGES = new Set([
  'home',
  'overview',
  'transactions',
  'trips'
]);

const DATA_LISTS = [
  '#recent-list',
  '#transaction-list',
  '#trip-list'
];

const peso = (value) =>
  new Intl.NumberFormat('en-PH', {
    style: 'currency',
    currency: 'PHP'
  }).format(Number(value) || 0);

function money(value, currency) {
  try {
    return new Intl.NumberFormat('en-US', {
      style: 'currency',
      currency
    }).format(Number(value) || 0);
  } catch {
    return `${Number(value).toFixed(2)} ${currency}`;
  }
}

function escapeHtml(value) {
  const entities = {
    '&': '&amp;',
    '<': '&lt;',
    '>': '&gt;',
    '"': '&quot;',
    "'": '&#39;'
  };

  return String(value ?? '').replace(
    /[&<>"']/g,
    (character) => entities[character]
  );
}

function localDate() {
  const date = new Date();

  const year = date.getFullYear();

  const month = String(
    date.getMonth() + 1
  ).padStart(2, '0');

  const day = String(
    date.getDate()
  ).padStart(2, '0');

  return `${year}-${month}-${day}`;
}

function displayDate(value) {
  if (!value) {
    return 'Date not set';
  }

  const date = new Date(`${value}T12:00:00`);

  if (Number.isNaN(date.getTime())) {
    return 'Date not set';
  }

  return date.toLocaleDateString('en-PH', {
    month: 'short',
    day: 'numeric',
    year: 'numeric'
  });
}

// ============================================
// 2. API SERVICE CLASS
// ============================================

class LaanApi {
  constructor(supabaseClient) {
    this.client = supabaseClient;
  }

  async request(url, options = {}) {
    const {
      data,
      error: sessionError
    } = await this.client.auth.getSession();

    if (
      sessionError ||
      !data.session?.access_token
    ) {
      throw new Error('Please sign in again.');
    }

    const response = await fetch(url, {
      ...options,

      headers: {
        Authorization:
          `Bearer ${data.session.access_token}`,

        ...(options.body
          ? { 'Content-Type': 'application/json' }
          : {}),

        ...options.headers
      }
    });

    const result = await response
      .json()
      .catch(() => ({}));

    if (!response.ok) {
      throw new Error(
        result.error ||
        `Request failed (${response.status}).`
      );
    }

    return result;
  }
}

// ============================================
// 3. USER INTERFACE CLASS
// ============================================

class LaanUI {
  constructor() {
    this.toastTimer = null;
  }

  // ------------------------------------------
  // Notifications
  // ------------------------------------------

  toast(message) {
    const element = $('#toast');

    element.textContent = message;
    element.hidden = false;

    clearTimeout(this.toastTimer);

    this.toastTimer = setTimeout(() => {
      element.hidden = true;
    }, 3700);
  }

  // ------------------------------------------
  // Modal management
  // ------------------------------------------

  openModal(markup) {
    $('#modal-content').innerHTML = markup;

    $('#modal-backdrop').hidden = false;

    document.body.style.overflow = 'hidden';

    $('#modal-content input')?.focus();
  }

  closeModal() {
    $('#modal-backdrop').hidden = true;

    document.body.style.overflow = '';

    $('#modal-content').replaceChildren();
  }

  modalError(message) {
    const error = $('#modal-error');

    if (!error) {
      return this.toast(message);
    }

    error.textContent = message;
    error.hidden = false;
  }

  // ------------------------------------------
  // Page navigation
  // ------------------------------------------

  showPage(view) {
    $$('.nav-link').forEach((link) => {
      const selected =
        link.dataset.view === view;

      link.classList.toggle(
        'active',
        selected
      );

      link.setAttribute(
        'aria-current',
        selected ? 'page' : 'false'
      );
    });

    $$('.view').forEach((section) => {
      const visible =
        section.id === `view-${view}`;

      section.hidden = !visible;

      section.classList.toggle(
        'active',
        visible
      );
    });

    window.scrollTo({
      top: 0,
      behavior: 'auto'
    });
  }

  // ------------------------------------------
  // Account display
  // ------------------------------------------

  updateAccount(user) {
    $('#account-button').textContent =
      user ? 'Sign out' : 'Log in';

    $('#account-name').hidden = !user;

    $('#account-name').textContent =
      user?.email?.split('@')[0] || '';

    $('#hero-start').textContent =
      user
        ? 'Go to dashboard ↗'
        : 'Start budgeting ↗';
  }

  // ------------------------------------------
  // Skeleton loading
  // ------------------------------------------

  showSkeletons() {
    const skeleton = `
      <div class="skeleton"></div>
      <div class="skeleton"></div>
      <div class="skeleton"></div>
    `;

    DATA_LISTS.forEach((selector) => {
      const element = $(selector);

      if (element) {
        element.innerHTML = skeleton;
      }
    });
  }

  showLoadError() {
    DATA_LISTS.forEach((selector) => {
      const element = $(selector);

      if (element) {
        element.textContent =
          'Unable to load data. Check your Supabase configuration and try again.';
      }
    });
  }

  // ------------------------------------------
  // Clear private information
  // ------------------------------------------

  resetPrivateData() {
    $('#stat-balance').textContent = peso(0);
    $('#stat-income').textContent = peso(0);
    $('#stat-expense').textContent = peso(0);

    $('#budget-spent').textContent = peso(0);
    $('#budget-cap').textContent =
      'no monthly budget set';

    $('#budget-progress').style.width = '0%';

    $('#budget-progress').classList.remove(
      'over'
    );

    $('#budget-hint').textContent =
      'Set a budget to start tracking progress.';

    $('#category-bars').textContent =
      'No expenses yet.';

    DATA_LISTS.forEach((selector) => {
      $(selector)?.replaceChildren();
    });
  }
}

// ============================================
// 4. MAIN APPLICATION CLASS
// ============================================

class LaanApp {
  constructor() {
    this.ui = new LaanUI();

    this.client = null;
    this.api = null;

    this.user = null;

    this.view = 'home';
    this.pendingView = null;

    this.transactions = [];
    this.trips = [];
    this.budget = null;

    this.loaded = false;
    this.loadingPromise = null;

    this.dataGeneration = 0;

    this.ready = false;
  }

  // ==========================================
  // 5. NAVIGATION MANAGEMENT
  // ==========================================

  pageFromUrl() {
    const page = location.hash.slice(1);

    return PAGES.has(page)
      ? page
      : 'home';
  }

  syncUrl(view, mode) {
    if (mode === 'none') {
      return;
    }

    const target = `#${view}`;

    if (location.hash === target) {
      return;
    }

    const method =
      mode === 'replace'
        ? 'replaceState'
        : 'pushState';

    history[method](
      null,
      '',
      target
    );
  }

  async navigate(
    view,
    { historyMode = 'push' } = {}
  ) {
    if (!PAGES.has(view)) {
      return;
    }

    // Protected pages require authentication.
    if (view !== 'home' && !this.user) {
      this.pendingView = view;

      this.ui.showPage('home');
      this.view = 'home';

      this.openAuth('login');

      return;
    }

    const changed = this.view !== view;

    this.view = view;

    if (
      changed ||
      historyMode !== 'none'
    ) {
      this.ui.showPage(view);
    }

    this.syncUrl(
      view,
      historyMode
    );

    // Reuse cached data whenever possible.
    if (
      view !== 'home' &&
      !this.loaded
    ) {
      await this.loadData();
    }
  }

  // ==========================================
  // 6. AUTHENTICATION MANAGEMENT
  // ==========================================

  resetData() {
    this.dataGeneration += 1;

    this.transactions = [];
    this.trips = [];
    this.budget = null;

    this.loaded = false;
    this.loadingPromise = null;

    this.ui.resetPrivateData();
  }

  applySession(session) {
    const nextUser =
      session?.user || null;

    const changed =
      this.user?.id !== nextUser?.id;

    this.user = nextUser;

    if (changed) {
      this.resetData();
    }

    this.ui.updateAccount(this.user);

    return changed;
  }

  async handleSignedIn(session) {
    const changed =
      this.applySession(session);

    if (
      !changed ||
      !this.ready
    ) {
      return;
    }

    const destination =
      this.pendingView ||
      (
        this.view === 'home'
          ? 'overview'
          : this.view
      );

    this.pendingView = null;

    this.ui.closeModal();

    await this.navigate(
      destination,
      {
        historyMode: 'replace'
      }
    );
  }

  handleSignedOut() {
    this.applySession(null);

    this.pendingView = null;

    this.ui.closeModal();

    if (this.ready) {
      void this.navigate(
        'home',
        {
          historyMode: 'replace'
        }
      );
    }
  }

  // ==========================================
  // 7. DATABASE LOADING
  // ==========================================

  async loadData() {
    if (
      !this.user ||
      this.loaded
    ) {
      return;
    }

    // Prevent duplicate database requests.
    if (this.loadingPromise) {
      return this.loadingPromise;
    }

    const owner = this.user.id;

    const generation =
      this.dataGeneration;

    // Display skeletons before fetching.
    this.ui.showSkeletons();

    const work = Promise.all([
      this.api.request('/api/transactions'),
      this.api.request('/api/trips'),
      this.api.request('/api/budget')
    ])
      .then(([
        transactions,
        trips,
        budget
      ]) => {
        // Ignore responses from an old session.
        if (
          this.user?.id !== owner ||
          this.dataGeneration !== generation
        ) {
          return;
        }

        this.transactions =
          transactions.items || [];

        this.trips =
          trips.items || [];

        this.budget =
          Number(budget.monthly_limit) || null;

        this.loaded = true;

        // Replace skeletons with actual content.
        this.render();
      })
      .catch((error) => {
        if (
          this.user?.id !== owner ||
          this.dataGeneration !== generation
        ) {
          return;
        }

        this.ui.toast(error.message);

        this.ui.showLoadError();
      })
      .finally(() => {
        if (this.loadingPromise === work) {
          this.loadingPromise = null;
        }
      });

    this.loadingPromise = work;

    return work;
  }

  // ==========================================
  // 8. TRANSACTION RENDERING
  // ==========================================

  transactionRow(item) {
    const income =
      item.kind === 'income';

    return `
      <div class="transaction-row">
        <div class="transaction-icon ${income ? '' : 'expense'}">
          ${income ? '↗' : '↙'}
        </div>

        <div class="transaction-details">
          <strong>
            ${escapeHtml(item.note || item.category)}
          </strong>

          <small>
            ${escapeHtml(item.category)}
            ·
            ${escapeHtml(displayDate(item.occurred_on))}
          </small>
        </div>

        <span class="transaction-amount ${income ? 'income' : ''}">
          ${income ? '+' : '−'}${peso(item.amount)}
        </span>

        <button
          class="delete-icon"
          data-delete-transaction="${escapeHtml(item.id)}"
          aria-label="Delete transaction"
          title="Delete transaction"
        >
          ×
        </button>
      </div>
    `;
  }

  // ==========================================
  // 9. OVERVIEW RENDERING
  // ==========================================

  renderOverview() {
    const income = this.transactions
      .filter((item) =>
        item.kind === 'income'
      )
      .reduce(
        (sum, item) =>
          sum + Number(item.amount),
        0
      );

    const expenses = this.transactions
      .filter((item) =>
        item.kind === 'expense'
      )
      .reduce(
        (sum, item) =>
          sum + Number(item.amount),
        0
      );

    $('#stat-balance').textContent =
      peso(income - expenses);

    $('#stat-income').textContent =
      peso(income);

    $('#stat-expense').textContent =
      peso(expenses);

    // Monthly expenses.
    const month =
      localDate().slice(0, 7);

    const monthlySpent = this.transactions
      .filter((item) =>
        item.kind === 'expense' &&
        String(item.occurred_on).startsWith(month)
      )
      .reduce(
        (sum, item) =>
          sum + Number(item.amount),
        0
      );

    const ratio = this.budget
      ? monthlySpent / this.budget
      : 0;

    $('#budget-spent').textContent =
      peso(monthlySpent);

    $('#budget-cap').textContent =
      this.budget
        ? `of ${peso(this.budget)} budget`
        : 'no monthly budget set';

    $('#budget-progress').style.width =
      `${Math.min(100, ratio * 100)}%`;

    $('#budget-progress').classList.toggle(
      'over',
      ratio > 1
    );

    $('#budget-hint').textContent =
      this.budget
        ? ratio > 1
          ? `You've exceeded this month's limit by ${peso(monthlySpent - this.budget)}.`
          : `${peso(Math.max(0, this.budget - monthlySpent))} remaining for this month.`
        : 'Set a budget to start tracking progress.';

    // Spending categories.
    const categories = new Map();

    this.transactions
      .filter((item) =>
        item.kind === 'expense'
      )
      .forEach((item) => {
        categories.set(
          item.category,
          (categories.get(item.category) || 0) +
          Number(item.amount)
        );
      });

    const greatest = Math.max(
      1,
      ...categories.values()
    );

    const rows = [...categories.entries()]
      .sort((a, b) => b[1] - a[1])
      .slice(0, 6);

    $('#category-bars').innerHTML =
      rows.map(([category, amount]) => `
        <div class="category-row">
          <span class="category-label">
            ${escapeHtml(category)}
          </span>

          <div class="category-track">
            <div
              class="category-fill"
              style="width:${Math.round(amount / greatest * 100)}%"
            ></div>
          </div>

          <span class="category-amount">
            ${peso(amount)}
          </span>
        </div>
      `).join('') || 'No expenses yet.';

    $('#recent-list').innerHTML =
      this.transactions
        .slice(0, 5)
        .map((item) =>
          this.transactionRow(item)
        )
        .join('') ||
      'No transactions yet. Add your first one!';
  }

  // ==========================================
  // 10. TRANSACTIONS PAGE
  // ==========================================

  renderTransactions() {
    const search = $('#transaction-search')
      .value
      .trim()
      .toLowerCase();

    const filter =
      $('#transaction-filter').value;

    const matches =
      this.transactions.filter((item) => {
        const typeMatches =
          filter === 'all' ||
          item.kind === filter;

        const textMatches =
          `${item.note || ''} ${item.category || ''}`
            .toLowerCase()
            .includes(search);

        return (
          typeMatches &&
          textMatches
        );
      });

    $('#transaction-list').innerHTML =
      matches.map((item) =>
        this.transactionRow(item)
      ).join('') ||
      'No matching transactions.';
  }

  // ==========================================
  // 11. TRIP RENDERING
  // ==========================================

  renderTrips() {
    $('#trip-list').innerHTML =
      this.trips.map((trip) => `
        <article class="trip-card">
          <div>
            <span class="eyebrow">
              ${escapeHtml(trip.currency)}
              · Travel plan
            </span>

            <h3>
              ${escapeHtml(trip.destination)}
            </h3>

            <p>
              ${escapeHtml(displayDate(trip.start_date))}
            </p>

            <strong>
              ${peso(trip.budget_php)}
            </strong>

            <small> travel budget</small>
          </div>

          <button
            class="delete-icon"
            data-delete-trip="${escapeHtml(trip.id)}"
            title="Delete trip"
            aria-label="Delete trip"
          >
            ×
          </button>
        </article>
      `).join('') ||
      'No trips planned yet. Start with a destination you love.';
  }

  // ==========================================
  // 12. MAIN RENDER METHOD
  // ==========================================

  render() {
    if (!this.loaded) {
      return;
    }

    this.renderOverview();
    this.renderTransactions();
    this.renderTrips();
  }

  // ==========================================
  // 13. SHARED FORM HANDLING
  // ==========================================

  bindForm(selector, submit) {
    $(selector).addEventListener(
      'submit',
      async (event) => {
        event.preventDefault();

        const form =
          event.currentTarget;

        const button =
          form.querySelector('[type="submit"]');

        button.disabled = true;

        try {
          await submit(form);
        } catch (error) {
          this.ui.modalError(error.message);
        } finally {
          button.disabled = false;
        }
      }
    );
  }

  // ==========================================
  // 14. LOGIN AND SIGNUP
  // ==========================================

  openAuth(mode = 'login') {
    const signup =
      mode === 'signup';

    this.ui.openModal(`
      <span class="eyebrow">
        Your little money ritual
      </span>

      <h2 id="modal-title">
        ${signup
        ? 'Create your account.'
        : 'Welcome back.'}
      </h2>

      <p>
        ${signup
        ? 'Start your Laan journey with a free account.'
        : 'Sign in to view your personal budget.'}
      </p>

      <form id="auth-form" class="form-stack">
        <label>
          Email address
          <input
            type="email"
            name="email"
            placeholder="you@example.com"
            autocomplete="email"
            required
            maxlength="254"
          >
        </label>

        <label>
          Password
          <input
            type="password"
            name="password"
            placeholder="At least 6 characters"
            autocomplete="${signup
        ? 'new-password'
        : 'current-password'}"
            minlength="6"
            required
          >
        </label>

        <div
          class="error-message"
          id="modal-error"
          hidden
        ></div>

        <button
          type="submit"
          class="button primary full"
        >
          ${signup
        ? 'Sign up ↗'
        : 'Log in ↗'}
        </button>
      </form>

      <div class="modal-switch">
        ${signup
        ? 'Already have an account?'
        : 'New to Laan?'}

        <button
          type="button"
          id="auth-switch"
        >
          ${signup
        ? 'Log in'
        : 'Create an account'}
        </button>
      </div>
    `);

    $('#auth-switch').addEventListener(
      'click',
      () => this.openAuth(
        signup ? 'login' : 'signup'
      )
    );

    this.bindForm(
      '#auth-form',
      async (form) => {
        if (!this.client) {
          throw new Error(
            'Supabase is not configured. Please set up .env.'
          );
        }

        const email =
          form.elements
            .namedItem('email')
            .value
            .trim();

        const password =
          form.elements
            .namedItem('password')
            .value;

        const method = signup
          ? 'signUp'
          : 'signInWithPassword';

        const {
          data,
          error
        } = await this.client.auth[method]({
          email,
          password
        });

        if (error) {
          throw error;
        }

        if (
          signup &&
          !data.session
        ) {
          this.ui.closeModal();

          this.ui.toast(
            'Account created! Check your email to confirm, then log in.'
          );

          return;
        }

        await this.handleSignedIn(
          data.session
        );

        this.ui.closeModal();

        this.ui.toast(
          signup
            ? 'Your account is ready!'
            : 'Signed in successfully.'
        );
      }
    );
  }

  // ==========================================
  // 15. BUDGET FORM
  // ==========================================

  openBudgetForm() {
    this.ui.openModal(`
      <span class="eyebrow">
        Your monthly goal
      </span>

      <h2 id="modal-title">
        Set your budget.
      </h2>

      <p>
        Choose a spending limit for each month.
      </p>

      <form
        id="budget-form"
        class="form-stack"
      >
        <label>
          Monthly spending limit (PHP)

          <input
            name="monthly_limit"
            type="number"
            min="0.01"
            step="0.01"
            value="${this.budget || ''}"
            required
          >
        </label>

        <div
          class="error-message"
          id="modal-error"
          hidden
        ></div>

        <button
          class="button primary full"
          type="submit"
        >
          Save budget ↗
        </button>
      </form>
    `);

    this.bindForm(
      '#budget-form',
      async (form) => {
        const owner = this.user.id;

        const response =
          await this.api.request(
            '/api/budget',
            {
              method: 'PUT',

              body: JSON.stringify({
                monthly_limit: Number(
                  form.elements
                    .namedItem('monthly_limit')
                    .value
                )
              })
            }
          );

        if (this.user?.id !== owner) {
          return;
        }

        this.budget =
          Number(response.monthly_limit);

        this.ui.closeModal();

        this.render();

        this.ui.toast(
          'Budget updated.'
        );
      }
    );
  }

  // ==========================================
  // 16. ADD TRANSACTION FORM
  // ==========================================

  openTransactionForm() {
    this.ui.openModal(`
      <span class="eyebrow">
        Every little thing counts
      </span>

      <h2 id="modal-title">
        Add transaction.
      </h2>

      <p>
        Keep a record of what's coming in and going out.
      </p>

      <form
        id="new-item-form"
        class="form-stack"
      >
        <label>
          Type

          <select name="kind">
            <option value="expense">
              Expense
            </option>

            <option value="income">
              Income
            </option>
          </select>
        </label>

        <div class="form-split">
          <label>
            Amount (PHP)

            <input
              name="amount"
              type="number"
              min="0.01"
              step="0.01"
              placeholder="0.00"
              required
            >
          </label>

          <label>
            Date

            <input
              name="occurred_on"
              type="date"
              value="${localDate()}"
              required
            >
          </label>
        </div>

        <label>
          Category

          <select name="category">
            <option>Food & Drinks</option>
            <option>Transport</option>
            <option>Shopping</option>
            <option>Bills</option>
            <option>Health</option>
            <option>Entertainment</option>
            <option>Travel</option>
            <option>Salary</option>
            <option>Savings</option>
            <option>Other</option>
          </select>
        </label>

        <label>
          Note (optional)

          <input
            name="note"
            type="text"
            maxlength="250"
            placeholder="What was it for?"
          >
        </label>

        <div
          class="error-message"
          id="modal-error"
          hidden
        ></div>

        <button
          class="button primary full"
          type="submit"
        >
          Save transaction ↗
        </button>
      </form>
    `);

    this.bindForm(
      '#new-item-form',
      async (form) => {
        const field = (name) =>
          form.elements.namedItem(name).value;

        const owner = this.user.id;

        const response =
          await this.api.request(
            '/api/transactions',
            {
              method: 'POST',

              body: JSON.stringify({
                kind: field('kind'),
                amount: Number(field('amount')),
                category: field('category'),
                note: field('note'),
                occurred_on: field('occurred_on')
              })
            }
          );

        if (this.user?.id !== owner) {
          return;
        }

        this.transactions.unshift(
          response.item
        );

        this.ui.closeModal();

        this.render();

        this.ui.toast(
          'Transaction saved.'
        );
      }
    );
  }

  // ==========================================
  // 17. ADD TRIP FORM
  // ==========================================

  openTripForm() {
    this.ui.openModal(`
      <span class="eyebrow">
        Somewhere new
      </span>

      <h2 id="modal-title">
        Plan a trip.
      </h2>

      <p>
        Give your next adventure a budget to work toward.
      </p>

      <form
        id="new-trip-form"
        class="form-stack"
      >
        <label>
          Destination

          <input
            name="destination"
            maxlength="100"
            placeholder="e.g., Tokyo, Japan"
            required
          >
        </label>

        <div class="form-split">
          <label>
            Trip budget (PHP)

            <input
              name="budget_php"
              type="number"
              min="0.01"
              step="0.01"
              required
              placeholder="15000"
            >
          </label>

          <label>
            Local currency

            <select name="currency">
              <option value="JPY">JPY · Yen</option>
              <option value="USD">USD · Dollar</option>
              <option value="EUR">EUR · Euro</option>
              <option value="SGD">SGD · Dollar</option>
              <option value="KRW">KRW · Won</option>
              <option value="THB">THB · Baht</option>
              <option value="MYR">MYR · Ringgit</option>
              <option value="AUD">AUD · Dollar</option>
              <option value="GBP">GBP · Pound</option>
              <option value="PHP">PHP · Peso</option>
            </select>
          </label>
        </div>

        <label>
          Start date (optional)

          <input
            name="start_date"
            type="date"
          >
        </label>

        <div
          class="error-message"
          id="modal-error"
          hidden
        ></div>

        <button
          class="button primary full"
          type="submit"
        >
          Save trip ↗
        </button>
      </form>
    `);

    this.bindForm(
      '#new-trip-form',
      async (form) => {
        const field = (name) =>
          form.elements.namedItem(name).value;

        const owner = this.user.id;

        const response =
          await this.api.request(
            '/api/trips',
            {
              method: 'POST',

              body: JSON.stringify({
                destination: field('destination'),
                currency: field('currency'),
                budget_php: Number(
                  field('budget_php')
                ),
                start_date:
                  field('start_date') || null
              })
            }
          );

        if (this.user?.id !== owner) {
          return;
        }

        this.trips.unshift(
          response.item
        );

        this.ui.closeModal();

        this.render();

        this.ui.toast(
          'Trip added.'
        );
      }
    );
  }

  // ==========================================
  // 18. FORM ROUTING
  // ==========================================

  openForm(type) {
    if (!this.user) {
      return this.openAuth('login');
    }

    switch (type) {
      case 'budget':
        this.openBudgetForm();
        break;

      case 'transaction':
        this.openTransactionForm();
        break;

      case 'trip':
        this.openTripForm();
        break;

      default:
        console.warn(
          'Unknown form type:',
          type
        );
    }
  }

  // ==========================================
  // 19. DELETE RECORDS
  // ==========================================

  async deleteItem(type, id) {
    const label =
      type === 'trip'
        ? 'trip'
        : 'transaction';

    const confirmed = window.confirm(
      `Delete this ${label}? This cannot be undone.`
    );

    if (!confirmed) {
      return;
    }

    try {
      const owner = this.user.id;

      const endpoint =
        type === 'trip'
          ? 'trips'
          : 'transactions';

      await this.api.request(
        `/api/${endpoint}/${encodeURIComponent(id)}`,
        {
          method: 'DELETE'
        }
      );

      if (this.user?.id !== owner) {
        return;
      }

      if (type === 'trip') {
        this.trips =
          this.trips.filter(
            (item) => item.id !== id
          );
      } else {
        this.transactions =
          this.transactions.filter(
            (item) => item.id !== id
          );
      }

      this.render();

      this.ui.toast(
        'Deleted successfully.'
      );

    } catch (error) {
      this.ui.toast(error.message);
    }
  }

  // ==========================================
  // 20. CURRENCY CONVERSION
  // ==========================================

  async convertCurrency(event) {
    event.preventDefault();

    const output =
      $('#currency-output');

    const from =
      $('#currency-from').value;

    const to =
      $('#currency-to').value;

    const amount = Number(
      $('#currency-amount').value
    );

    output.textContent =
      'Looking up the latest reference rate…';

    try {
      const params = new URLSearchParams({
        from,
        to,
        amount: String(amount)
      });

      const response = await fetch(
        `/api/currency?${params}`
      );

      const data = await response
        .json()
        .catch(() => ({}));

      if (!response.ok) {
        throw new Error(
          data.error ||
          'Unable to convert.'
        );
      }

      output.innerHTML = `
        <span class="muted">
          ${escapeHtml(money(amount, from))}
          equals approximately
        </span>

        <strong>
          ${escapeHtml(money(data.converted, to))}
        </strong>

        <small>
          1 ${escapeHtml(from)}
          ≈
          ${escapeHtml(data.rate)}
          ${escapeHtml(to)}

          · Rate date:
          ${escapeHtml(data.date)}
        </small>
      `;

    } catch (error) {
      output.textContent =
        error.message;
    }
  }
  // ==========================================
  // 21. SIGN OUT CONFIRMATION
  // ==========================================

  confirmSignOut() {
    if (!this.user) return;

    this.ui.openModal(`
      <span class="eyebrow">Your Laan account</span>
      <h2 id="modal-title">Leaving so soon?</h2>
      <p>
        Are you sure you want to sign out?
        Your saved transactions, budgets, and trips
        will be here when you return.
      </p>

      <div class="form-stack">
        <div class="error-message" id="modal-error" hidden></div>

        <button
          type="button"
          id="confirm-signout"
          class="button primary full"
        >
          Yes, sign me out
        </button>

        <button
          type="button"
          id="cancel-signout"
          class="button secondary full"
        >
          Stay on Laan
        </button>
      </div>
    `);

    const confirmButton = $('#confirm-signout');
    const cancelButton = $('#cancel-signout');

    cancelButton.focus();

    cancelButton.addEventListener('click', () => {
      this.ui.closeModal();
    });

    confirmButton.addEventListener('click', async () => {
      confirmButton.disabled = true;
      cancelButton.disabled = true;
      confirmButton.textContent = 'Signing out...';

      try {
        const { error } = await this.client.auth.signOut();

        if (error) throw error;

        this.handleSignedOut();
        this.ui.toast('You have signed out successfully.');
      } catch (error) {
        this.ui.modalError(error.message);
        confirmButton.disabled = false;
        cancelButton.disabled = false;
        confirmButton.textContent = 'Yes, sign me out';
      }
    });
  }

  // ==========================================
  // 22. EVENT LISTENERS
  // ==========================================

  bindEvents() {
    // Your existing navigation code continues here.
    // Page navigation.
    $$('[data-view]').forEach((link) => {
      link.addEventListener(
        'click',
        (event) => {
          event.preventDefault();

          void this.navigate(
            link.dataset.view
          );
        }
      );
    });

    // Browser history.
    window.addEventListener(
      'popstate',
      () => {
        void this.navigate(
          this.pageFromUrl(),
          {
            historyMode: 'none'
          }
        );
      }
    );

    window.addEventListener(
      'hashchange',
      () => {
        void this.navigate(
          this.pageFromUrl(),
          {
            historyMode: 'none'
          }
        );
      }
    );

    // Account button.
    // Browser history.
    // ... existing code remains unchanged ...

    // Account button: login or confirm sign-out.
    $('#account-button').addEventListener('click', () => {
      if (!this.user) {
        this.openAuth('login');
        return;
      }

      this.confirmSignOut();
    });

    // Landing page buttons.
    for (const selector of [
      '#hero-start',
      '#cta-start'
    ]) {
      $(selector).addEventListener(
        'click',
        () => {
          if (this.user) {
            void this.navigate('overview');
          } else {
            this.openAuth('signup');
          }
        }
      );
    }

    // Add transaction buttons.
    $$('[data-action="new-transaction"]')
      .forEach((button) => {
        button.addEventListener(
          'click',
          () => this.openForm(
            'transaction'
          )
        );
      });

    // Add trip buttons.
    $$('[data-action="new-trip"]')
      .forEach((button) => {
        button.addEventListener(
          'click',
          () => this.openForm('trip')
        );
      });

    // Budget button.
    $('#edit-budget').addEventListener(
      'click',
      () => this.openForm(
        'budget'
      )
    );

    // Close modal.
    $('#modal-close').addEventListener(
      'click',
      () => this.ui.closeModal()
    );

    $('#modal-backdrop').addEventListener(
      'click',
      (event) => {
        if (
          event.target ===
          event.currentTarget
        ) {
          this.ui.closeModal();
        }
      }
    );

    // Escape key closes modal.
    document.addEventListener(
      'keydown',
      (event) => {
        if (
          event.key === 'Escape' &&
          !$('#modal-backdrop').hidden
        ) {
          this.ui.closeModal();
        }
      }
    );

    // Delete buttons.
    document.addEventListener(
      'click',
      (event) => {
        const button =
          event.target.closest(
            '[data-delete-transaction],[data-delete-trip]'
          );

        if (!button) {
          return;
        }

        if (
          button.dataset.deleteTransaction
        ) {
          void this.deleteItem(
            'transaction',
            button.dataset.deleteTransaction
          );
        } else if (
          button.dataset.deleteTrip
        ) {
          void this.deleteItem(
            'trip',
            button.dataset.deleteTrip
          );
        }
      }
    );

    // Transaction filtering.
    $('#transaction-search').addEventListener(
      'input',
      () => this.renderTransactions()
    );

    $('#transaction-filter').addEventListener(
      'change',
      () => this.renderTransactions()
    );

    // Currency converter.
    $('#currency-form').addEventListener(
      'submit',
      (event) => {
        void this.convertCurrency(event);
      }
    );
  }

  // ==========================================
  // 22. APPLICATION INITIALIZATION
  // ==========================================

  async start() {
    $('#year').textContent =
      new Date().getFullYear();

    this.bindEvents();

    try {
      // --------------------------------------
      // Step 1: Load Supabase configuration
      // --------------------------------------

      const response =
        await fetch('/api/config');

      const config = await response
        .json()
        .catch(() => ({}));

      if (!response.ok) {
        throw new Error(
          config.error ||
          'Unable to load Supabase configuration.'
        );
      }

      // --------------------------------------
      // Step 2: Verify Supabase library
      // --------------------------------------

      if (!window.supabase) {
        throw new Error(
          'Unable to load the Supabase browser library. Check your internet connection.'
        );
      }

      // --------------------------------------
      // Step 3: Initialize Supabase
      // --------------------------------------

      this.client =
        window.supabase.createClient(
          config.supabaseUrl,
          config.supabasePublishableKey,
          {
            auth: {
              autoRefreshToken: true,
              persistSession: true,
              detectSessionInUrl: true
            }
          }
        );

      this.api =
        new LaanApi(this.client);

      // --------------------------------------
      // Step 4: Authentication listener
      // --------------------------------------

      this.client.auth.onAuthStateChange(
        (event, session) => {
          queueMicrotask(() => {
            if (
              event === 'INITIAL_SESSION'
            ) {
              return;
            }

            if (
              event === 'SIGNED_IN'
            ) {
              void this.handleSignedIn(
                session
              );
              return;
            }

            if (
              event === 'SIGNED_OUT'
            ) {
              this.handleSignedOut();
              return;
            }

            this.applySession(session);
          });
        }
      );

      // --------------------------------------
      // Step 5: Restore login session
      // --------------------------------------

      const {
        data,
        error
      } = await this.client.auth.getSession();

      if (error) {
        throw error;
      }

      this.applySession(
        data.session
      );

      this.ready = true;

      // --------------------------------------
      // Step 6: Restore selected page
      // --------------------------------------

      /*
       * IMPORTANT:
       *
       * navigate() synchronously prepares the
       * selected page and skeleton placeholders,
       * then starts asynchronous data loading.
       *
       * Do not await it before revealing the UI.
       */

      const navigation = this.navigate(
        this.pageFromUrl(),
        {
          historyMode: 'none'
        }
      );

      // --------------------------------------
      // Step 7: Reveal correct page
      // --------------------------------------

      /*
       * This allows skeletons to appear while
       * Supabase database requests are pending.
       *
       * It also prevents the Home page from
       * flashing during a page refresh.
       */

      document.documentElement.classList.add(
        'laan-ready'
      );

      // --------------------------------------
      // Step 8: Complete data loading
      // --------------------------------------

      await navigation;

    } catch (error) {
      console.error(
        'Laan initialization failed:',
        error
      );

      this.ui.toast(
        `Configuration: ${error.message}`
      );

      this.ui.updateAccount(
        this.user
      );

      // Never leave the application hidden.
      document.documentElement.classList.add(
        'laan-ready'
      );
    }
  }
}

// ============================================
// 23. START APPLICATION
// ============================================

document.addEventListener(
  'DOMContentLoaded',
  () => {
    const app = new LaanApp();

    app.start().finally(() => {
      // Fallback: reveal the interface even
      // if initialization encounters a problem.
      document.documentElement.classList.add(
        'laan-ready'
      );
    });
  }
);
