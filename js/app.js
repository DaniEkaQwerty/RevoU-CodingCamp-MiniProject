/**
 * app.js — Budget Tracker
 *
 * This is the single JavaScript file that powers the entire application.
 * It handles:
 *  - Reading/writing data to Local Storage
 *  - Rendering the expense list and summary
 *  - Adding, deleting, filtering expenses
 *  - Managing custom categories
 *  - Budget limit logic and visual alerts
 *  - Dark/Light theme toggle
 *
 * How Local Storage works (quick overview):
 * ─────────────────────────────────────────
 * Local Storage is a browser API that lets you save key-value pairs
 * that persist even after the browser tab is closed.
 *
 * The main methods we use:
 *   localStorage.setItem(key, value)  → Saves a string under a key
 *   localStorage.getItem(key)         → Retrieves the string (or null)
 *   localStorage.removeItem(key)      → Deletes a key
 *
 * Since Local Storage only stores strings, we convert our JavaScript
 * objects/arrays to JSON strings before saving, and parse them back
 * when loading:
 *   JSON.stringify(data)  → converts JS object → string
 *   JSON.parse(string)    → converts string → JS object
 */

'use strict';

/* ==========================================================================
   CONSTANTS & CONFIGURATION
   ========================================================================== */

/**
 * LOCAL STORAGE KEYS
 * Defining them as constants prevents typos. If we mistype a key name,
 * JavaScript will throw a ReferenceError instead of silently failing.
 */
const LS_KEYS = {
  EXPENSES:   'bt_expenses',    // Array of expense objects
  CATEGORIES: 'bt_categories',  // Array of custom category name strings
  BUDGET:     'bt_budget',      // Number (the spending limit)
  THEME:      'bt_theme',       // String: 'light' or 'dark'
};

/**
 * DEFAULT CATEGORIES
 * These are always present and cannot be deleted by the user.
 */
const DEFAULT_CATEGORIES = [
  '🍔 Food',
  '🚗 Transport',
  '🛍️ Shopping',
  '🏠 Housing',
  '💊 Health',
  '🎮 Entertainment',
  '📚 Education',
  '⚡ Utilities',
  '✈️ Travel',
  '🔧 Other',
];

/**
 * BUDGET WARNING THRESHOLD
 * Show an orange warning when spending reaches this % of the budget.
 */
const BUDGET_WARNING_THRESHOLD = 0.8; // 80%


/* ==========================================================================
   DOM ELEMENT REFERENCES
   We cache all DOM queries here once at startup, which is faster than
   querying the DOM every time we need an element.
   ========================================================================== */

const dom = {
  // Theme
  themeToggleBtn:   document.getElementById('theme-toggle-btn'),
  themeIcon:        document.getElementById('theme-icon'),

  // Budget section
  budgetInput:      document.getElementById('budget-input'),
  setBudgetBtn:     document.getElementById('set-budget-btn'),
  budgetStatus:     document.getElementById('budget-status'),

  // Summary row
  totalSpent:       document.getElementById('total-spent'),
  budgetRemaining:  document.getElementById('budget-remaining'),
  transactionCount: document.getElementById('transaction-count'),

  // Category section
  newCategoryInput:   document.getElementById('new-category-input'),
  addCategoryBtn:     document.getElementById('add-category-btn'),
  customCategoryList: document.getElementById('custom-category-list'),

  // Add Expense form
  expenseForm:        document.getElementById('expense-form'),
  expenseAmount:      document.getElementById('expense-amount'),
  expenseCategory:    document.getElementById('expense-category'),
  expenseDate:        document.getElementById('expense-date'),
  expenseDescription: document.getElementById('expense-description'),
  formError:          document.getElementById('form-error'),

  // Expense list & filters
  expenseList:      document.getElementById('expense-list'),
  emptyState:       document.getElementById('empty-state'),
  searchInput:      document.getElementById('search-input'),
  filterCategory:   document.getElementById('filter-category'),
  clearAllBtn:      document.getElementById('clear-all-btn'),

  // Toast notification
  toast:            document.getElementById('toast'),
};


/* ==========================================================================
   APPLICATION STATE
   A single state object holds all the in-memory data.
   Any time we change state, we also save it to Local Storage.
   ========================================================================== */

const state = {
  expenses:         [],     // Array of expense objects
  customCategories: [],     // Array of custom category strings
  budget:           null,   // Number | null (null = no budget set)
  theme:            'light',// 'light' | 'dark'
};


/* ==========================================================================
   LOCAL STORAGE — READ & WRITE
   ========================================================================== */

/**
 * loadFromLocalStorage()
 * Reads all persisted data from Local Storage into the `state` object.
 * Called once when the app starts.
 *
 * Why JSON.parse?
 *   Local Storage stores everything as strings. Our expenses array is an
 *   object, so we stored it as a JSON string. JSON.parse turns it back
 *   into a usable JavaScript array.
 *
 *   We use `|| []` / `|| null` as fallbacks in case the key doesn't exist
 *   yet (e.g., first time the user opens the app).
 */
function loadFromLocalStorage() {
  // Parse expenses — default to empty array if nothing saved yet
  const savedExpenses = localStorage.getItem(LS_KEYS.EXPENSES);
  state.expenses = savedExpenses ? JSON.parse(savedExpenses) : [];

  // Parse custom categories — default to empty array
  const savedCategories = localStorage.getItem(LS_KEYS.CATEGORIES);
  state.customCategories = savedCategories ? JSON.parse(savedCategories) : [];

  // Parse budget — default to null (no budget set)
  const savedBudget = localStorage.getItem(LS_KEYS.BUDGET);
  state.budget = savedBudget ? parseFloat(savedBudget) : null;

  // Parse theme — default to 'light'
  state.theme = localStorage.getItem(LS_KEYS.THEME) || 'light';
}

/**
 * saveExpenses()
 * Persists the current expenses array to Local Storage.
 *
 * We call this every time an expense is added or deleted so data
 * is never lost on page refresh.
 *
 * JSON.stringify converts our array of objects into a string like:
 *   '[{"id":1,"amount":25.99,"category":"Food",...}]'
 */
function saveExpenses() {
  localStorage.setItem(LS_KEYS.EXPENSES, JSON.stringify(state.expenses));
}

/**
 * saveCategories()
 * Persists custom categories to Local Storage.
 */
function saveCategories() {
  localStorage.setItem(LS_KEYS.CATEGORIES, JSON.stringify(state.customCategories));
}

/**
 * saveBudget()
 * Persists the budget limit to Local Storage.
 * We store it as a plain string (numbers auto-convert to strings).
 */
function saveBudget() {
  if (state.budget !== null) {
    localStorage.setItem(LS_KEYS.BUDGET, state.budget);
  } else {
    localStorage.removeItem(LS_KEYS.BUDGET);
  }
}

/**
 * saveTheme()
 * Persists the user's preferred theme.
 */
function saveTheme() {
  localStorage.setItem(LS_KEYS.THEME, state.theme);
}


/* ==========================================================================
   THEME TOGGLE
   ========================================================================== */

/**
 * applyTheme(theme)
 * Sets the data-theme attribute on <html>, which CSS uses to switch
 * between light and dark CSS variable values.
 */
function applyTheme(theme) {
  document.documentElement.setAttribute('data-theme', theme);
  // Update the icon in the toggle button
  dom.themeIcon.textContent = theme === 'dark' ? '☀️' : '🌙';
}

/**
 * toggleTheme()
 * Flips between light and dark, saves to state and Local Storage.
 */
function toggleTheme() {
  state.theme = state.theme === 'light' ? 'dark' : 'light';
  applyTheme(state.theme);
  saveTheme();
}


/* ==========================================================================
   CATEGORY HELPERS
   ========================================================================== */

/**
 * getAllCategories()
 * Returns a merged array of default categories + user's custom categories.
 * Default ones always appear first.
 */
function getAllCategories() {
  return [...DEFAULT_CATEGORIES, ...state.customCategories];
}

/**
 * renderCategoryDropdown(selectEl)
 * Populates a <select> element with <option> elements for each category.
 * We use this for both the "Add Expense" form and the filter dropdown.
 *
 * @param {HTMLSelectElement} selectEl - The <select> to populate
 * @param {boolean} includeAll - Whether to add an "All Categories" option first
 * @param {string} selectedValue - The value to mark as selected
 */
function renderCategoryDropdown(selectEl, includeAll = false, selectedValue = '') {
  // Remember which category was selected before we clear the list
  const currentValue = selectedValue || selectEl.value;
  selectEl.innerHTML = '';

  if (includeAll) {
    const allOpt = document.createElement('option');
    allOpt.value = 'all';
    allOpt.textContent = 'All Categories';
    selectEl.appendChild(allOpt);
  }

  getAllCategories().forEach(cat => {
    const opt = document.createElement('option');
    opt.value = cat;
    opt.textContent = cat;
    if (cat === currentValue) opt.selected = true;
    selectEl.appendChild(opt);
  });
}

/**
 * renderCustomCategoryList()
 * Renders the list of user-created custom categories as deletable tags
 * in the sidebar.
 */
function renderCustomCategoryList() {
  dom.customCategoryList.innerHTML = '';

  if (state.customCategories.length === 0) {
    dom.customCategoryList.innerHTML =
      '<li style="font-size:12px;color:var(--color-text-secondary)">No custom categories yet.</li>';
    return;
  }

  state.customCategories.forEach(cat => {
    const li = document.createElement('li');
    li.className = 'tag';
    li.innerHTML = `
      <span>${cat}</span>
      <button class="tag-remove-btn" data-category="${cat}" aria-label="Remove ${cat}">✕</button>
    `;
    dom.customCategoryList.appendChild(li);
  });
}

/**
 * addCustomCategory()
 * Reads the category input, validates it, adds it to state, saves,
 * and re-renders everything that depends on the category list.
 */
function addCustomCategory() {
  const name = dom.newCategoryInput.value.trim();

  if (!name) {
    showToast('Please enter a category name.');
    return;
  }

  // Prevent duplicates (case-insensitive check)
  const allCats = getAllCategories().map(c => c.toLowerCase());
  if (allCats.includes(name.toLowerCase())) {
    showToast('That category already exists!');
    return;
  }

  state.customCategories.push(name);
  saveCategories();

  // Re-render everything that uses categories
  renderCustomCategoryList();
  renderCategoryDropdown(dom.expenseCategory);
  renderCategoryDropdown(dom.filterCategory, true);

  dom.newCategoryInput.value = '';
  showToast(`Category "${name}" added!`);
}

/**
 * deleteCustomCategory(name)
 * Removes a custom category. Called when user clicks a tag's ✕ button.
 * @param {string} name - The category name to remove
 */
function deleteCustomCategory(name) {
  state.customCategories = state.customCategories.filter(c => c !== name);
  saveCategories();
  renderCustomCategoryList();
  renderCategoryDropdown(dom.expenseCategory);
  renderCategoryDropdown(dom.filterCategory, true);
  showToast(`Category "${name}" removed.`);
}


/* ==========================================================================
   EXPENSE HELPERS
   ========================================================================== */

/**
 * generateId()
 * Creates a unique numeric ID for each expense.
 * We use Date.now() which returns milliseconds since epoch — good enough
 * for a client-side app where concurrency isn't a concern.
 */
function generateId() {
  return Date.now();
}

/**
 * getTotalSpent()
 * Sums up the amount of all expenses in state.
 * Array.reduce() accumulates the sum, starting at 0.
 * @returns {number}
 */
function getTotalSpent() {
  return state.expenses.reduce((sum, expense) => sum + expense.amount, 0);
}

/**
 * formatCurrency(amount)
 * Formats a number as a USD currency string (e.g., 1234.5 → "$1,234.50").
 * Uses the built-in Intl.NumberFormat API for locale-aware formatting.
 * @param {number} amount
 * @returns {string}
 */
function formatCurrency(amount) {
  return new Intl.NumberFormat('en-US', {
    style: 'currency',
    currency: 'USD',
  }).format(amount);
}

/**
 * formatDate(dateString)
 * Converts an ISO date string (YYYY-MM-DD) to a human-readable format.
 * We add 'T00:00:00' to avoid timezone offset issues.
 * @param {string} dateString
 * @returns {string}
 */
function formatDate(dateString) {
  if (!dateString) return '';
  const date = new Date(dateString + 'T00:00:00');
  return date.toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' });
}

/**
 * getCategoryEmoji(category)
 * Extracts just the emoji from a category string like "🍔 Food" → "🍔".
 * Falls back to a receipt emoji if no emoji is found.
 * @param {string} category
 * @returns {string}
 */
function getCategoryEmoji(category) {
  // Regex to match emoji characters at the start of the string
  const match = category.match(/^\p{Emoji}/u);
  return match ? match[0] : '🧾';
}


/* ==========================================================================
   BUDGET LOGIC
   ========================================================================== */

/**
 * updateBudgetUI()
 * Recalculates budget status and updates the sidebar status box
 * and the summary row values. Called after any expense change or
 * when a new budget is set.
 */
function updateBudgetUI() {
  const total = getTotalSpent();
  const budget = state.budget;

  // --- Update Summary Row ---
  dom.totalSpent.textContent = formatCurrency(total);

  // Remove all budget-related color classes first
  dom.totalSpent.classList.remove(
    'summary-value--over-budget',
    'summary-value--near-budget',
    'summary-value--under-budget'
  );

  if (budget !== null && budget > 0) {
    const remaining = budget - total;
    const ratio = total / budget; // e.g. 0.85 = 85% of budget used

    dom.budgetRemaining.textContent = formatCurrency(remaining);

    // Color-code the total spent and remaining values
    if (ratio >= 1) {
      dom.totalSpent.classList.add('summary-value--over-budget');
      dom.budgetRemaining.classList.add('summary-value--over-budget');
      dom.budgetRemaining.classList.remove('summary-value--near-budget', 'summary-value--under-budget');
    } else if (ratio >= BUDGET_WARNING_THRESHOLD) {
      dom.totalSpent.classList.add('summary-value--near-budget');
      dom.budgetRemaining.classList.add('summary-value--near-budget');
      dom.budgetRemaining.classList.remove('summary-value--over-budget', 'summary-value--under-budget');
    } else {
      dom.totalSpent.classList.add('summary-value--under-budget');
      dom.budgetRemaining.classList.add('summary-value--under-budget');
      dom.budgetRemaining.classList.remove('summary-value--over-budget', 'summary-value--near-budget');
    }

    // --- Update Budget Status Box ---
    dom.budgetStatus.className = 'budget-status'; // Reset classes

    const percent = Math.min(ratio * 100, 100).toFixed(0);

    if (ratio >= 1) {
      dom.budgetStatus.classList.add('budget-status--danger', 'animate-pulse');
      dom.budgetStatus.textContent =
        `⚠️ Over budget! You've spent ${formatCurrency(total)} of your ${formatCurrency(budget)} limit (${(ratio * 100).toFixed(0)}%).`;
    } else if (ratio >= BUDGET_WARNING_THRESHOLD) {
      dom.budgetStatus.classList.add('budget-status--warning');
      dom.budgetStatus.textContent =
        `🔔 ${percent}% of budget used. ${formatCurrency(remaining)} remaining.`;
    } else {
      dom.budgetStatus.classList.add('budget-status--safe');
      dom.budgetStatus.textContent =
        `✅ ${percent}% of budget used. ${formatCurrency(remaining)} remaining.`;
    }
  } else {
    // No budget set
    dom.budgetRemaining.textContent = '—';
    dom.budgetRemaining.className = 'summary-value'; // Clear color classes
    dom.budgetStatus.className = 'budget-status';
    dom.budgetStatus.textContent = 'No budget limit set.';
  }

  // Update transaction count
  dom.transactionCount.textContent = state.expenses.length;
}

/**
 * setBudget()
 * Reads the budget input, validates, saves to state and Local Storage,
 * then refreshes the budget UI.
 */
function setBudget() {
  const value = parseFloat(dom.budgetInput.value);

  if (isNaN(value) || value <= 0) {
    showToast('Please enter a valid positive budget amount.');
    return;
  }

  state.budget = value;
  saveBudget();
  updateBudgetUI();
  showToast(`Budget set to ${formatCurrency(value)}.`);
}


/* ==========================================================================
   EXPENSE RENDERING
   ========================================================================== */

/**
 * getFilteredExpenses()
 * Returns expenses filtered by the current search text and category filter.
 * Both filters are applied together (AND logic).
 * @returns {Array}
 */
function getFilteredExpenses() {
  const searchTerm = dom.searchInput.value.toLowerCase().trim();
  const selectedCategory = dom.filterCategory.value;

  return state.expenses.filter(expense => {
    // Category filter: skip if a specific category is selected and doesn't match
    const categoryMatch =
      selectedCategory === 'all' || expense.category === selectedCategory;

    // Search filter: check description, category, and amount
    const searchMatch =
      !searchTerm ||
      expense.description.toLowerCase().includes(searchTerm) ||
      expense.category.toLowerCase().includes(searchTerm) ||
      expense.amount.toString().includes(searchTerm);

    return categoryMatch && searchMatch;
  });
}

/**
 * renderExpenseList()
 * Clears and re-renders the entire expense list based on current filters.
 * This is called after any data change (add, delete, filter).
 *
 * We rebuild the list from scratch each time (simple approach that works
 * well for small data sets like this one).
 */
function renderExpenseList() {
  const filtered = getFilteredExpenses();

  // Clear the existing list
  dom.expenseList.innerHTML = '';

  // Show/hide the empty state placeholder
  if (filtered.length === 0) {
    dom.emptyState.classList.remove('hidden');
  } else {
    dom.emptyState.classList.add('hidden');

    // Render newest expenses first (reverse the array)
    [...filtered].reverse().forEach((expense, index) => {
      const li = createExpenseElement(expense, index === 0);
      dom.expenseList.appendChild(li);
    });
  }
}

/**
 * createExpenseElement(expense, isNew)
 * Builds and returns a single <li> element for one expense.
 * We construct it with innerHTML for readability.
 *
 * @param {Object} expense - The expense data object
 * @param {boolean} isNew  - If true, adds an animation class
 * @returns {HTMLLIElement}
 */
function createExpenseElement(expense, isNew = false) {
  const li = document.createElement('li');
  li.className = 'expense-item' + (isNew ? ' expense-item--new' : '');
  li.dataset.id = expense.id;

  const emoji = getCategoryEmoji(expense.category);
  const dateStr = expense.date ? formatDate(expense.date) : '';
  const description = expense.description || expense.category;

  li.innerHTML = `
    <div class="expense-category-badge" aria-hidden="true">${emoji}</div>
    <div class="expense-info">
      <p class="expense-description" title="${escapeHtml(description)}">${escapeHtml(description)}</p>
      <p class="expense-meta">${dateStr}</p>
    </div>
    <span class="expense-category-label">${escapeHtml(expense.category)}</span>
    <span class="expense-amount">${formatCurrency(expense.amount)}</span>
    <button
      class="expense-delete-btn"
      data-id="${expense.id}"
      aria-label="Delete expense: ${escapeHtml(description)}"
      title="Delete"
    >🗑️</button>
  `;

  return li;
}

/**
 * escapeHtml(str)
 * Prevents XSS by converting special HTML characters to their entities.
 * Always escape user-provided strings before injecting into innerHTML.
 * @param {string} str
 * @returns {string}
 */
function escapeHtml(str) {
  const div = document.createElement('div');
  div.appendChild(document.createTextNode(str));
  return div.innerHTML;
}


/* ==========================================================================
   ADD EXPENSE
   ========================================================================== */

/**
 * handleAddExpense(event)
 * Form submit handler. Validates inputs, creates an expense object,
 * pushes it to state, saves to Local Storage, and refreshes the UI.
 * @param {Event} event
 */
function handleAddExpense(event) {
  event.preventDefault(); // Stop the form from reloading the page
  dom.formError.textContent = ''; // Clear any previous error

  // --- Validation ---
  const amountValue = parseFloat(dom.expenseAmount.value);
  if (isNaN(amountValue) || amountValue <= 0) {
    dom.formError.textContent = 'Please enter a valid amount greater than $0.';
    dom.expenseAmount.focus();
    return;
  }

  const category = dom.expenseCategory.value;
  if (!category) {
    dom.formError.textContent = 'Please select a category.';
    return;
  }

  // --- Build the expense object ---
  const expense = {
    id:          generateId(),
    amount:      amountValue,
    category:    category,
    description: dom.expenseDescription.value.trim(),
    date:        dom.expenseDate.value, // ISO string YYYY-MM-DD
  };

  // --- Persist to state and Local Storage ---
  state.expenses.push(expense);
  saveExpenses();

  // --- Refresh the UI ---
  renderExpenseList();
  updateBudgetUI();

  // --- Reset the form ---
  dom.expenseAmount.value      = '';
  dom.expenseDescription.value = '';
  // Keep category and date as-is for faster repeated entry

  dom.expenseAmount.focus();
  showToast(`Added ${formatCurrency(expense.amount)} expense!`);
}


/* ==========================================================================
   DELETE EXPENSE
   ========================================================================== */

/**
 * handleDeleteExpense(id)
 * Removes an expense from state by its ID, saves, and re-renders.
 * @param {number} id - The expense ID to delete
 */
function handleDeleteExpense(id) {
  state.expenses = state.expenses.filter(expense => expense.id !== id);
  saveExpenses();
  renderExpenseList();
  updateBudgetUI();
  showToast('Expense deleted.');
}

/**
 * handleClearAll()
 * Deletes every expense after user confirmation.
 * We use window.confirm() for a simple, built-in confirmation dialog.
 */
function handleClearAll() {
  if (state.expenses.length === 0) {
    showToast('No transactions to clear.');
    return;
  }

  const confirmed = window.confirm(
    `Are you sure you want to delete all ${state.expenses.length} transaction(s)? This cannot be undone.`
  );

  if (confirmed) {
    state.expenses = [];
    saveExpenses();
    renderExpenseList();
    updateBudgetUI();
    showToast('All transactions cleared.');
  }
}


/* ==========================================================================
   TOAST NOTIFICATION
   ========================================================================== */

// Timer reference so we can cancel a pending hide
let toastTimer = null;

/**
 * showToast(message, duration)
 * Briefly displays a floating notification at the bottom of the screen.
 * Uses CSS transitions — we add/remove a class to trigger the animation.
 *
 * @param {string} message  - Text to display
 * @param {number} duration - How long to show it in milliseconds (default 2.5s)
 */
function showToast(message, duration = 2500) {
  // Clear any existing timer so messages don't stack
  if (toastTimer) clearTimeout(toastTimer);

  dom.toast.textContent = message;
  dom.toast.classList.add('toast--visible');

  toastTimer = setTimeout(() => {
    dom.toast.classList.remove('toast--visible');
  }, duration);
}


/* ==========================================================================
   EVENT LISTENERS
   We attach all event listeners here, grouped by feature.
   ========================================================================== */

/**
 * bindEvents()
 * Sets up all the event listeners for the application.
 * Keeping them in one place makes it easy to see how user interactions
 * map to handler functions.
 */
function bindEvents() {

  // --- Theme Toggle ---
  dom.themeToggleBtn.addEventListener('click', toggleTheme);

  // --- Budget ---
  dom.setBudgetBtn.addEventListener('click', setBudget);

  // Allow pressing Enter in the budget field to set it
  dom.budgetInput.addEventListener('keydown', e => {
    if (e.key === 'Enter') setBudget();
  });

  // --- Custom Categories ---
  dom.addCategoryBtn.addEventListener('click', addCustomCategory);

  // Allow pressing Enter in the category input to add
  dom.newCategoryInput.addEventListener('keydown', e => {
    if (e.key === 'Enter') addCustomCategory();
  });

  /**
   * Event delegation for category delete buttons.
   * Instead of attaching a listener to each tag button, we attach ONE
   * listener to the parent <ul> and check if the clicked element is
   * a remove button. This is more efficient and works even for
   * dynamically-added items.
   */
  dom.customCategoryList.addEventListener('click', e => {
    const btn = e.target.closest('.tag-remove-btn');
    if (btn) {
      deleteCustomCategory(btn.dataset.category);
    }
  });

  // --- Add Expense Form ---
  dom.expenseForm.addEventListener('submit', handleAddExpense);

  /**
   * Event delegation for expense list (delete buttons).
   * Same pattern as above — one listener on the parent handles
   * clicks on all dynamically-rendered delete buttons.
   */
  dom.expenseList.addEventListener('click', e => {
    const btn = e.target.closest('.expense-delete-btn');
    if (btn) {
      const id = parseInt(btn.dataset.id, 10);
      handleDeleteExpense(id);
    }
  });

  // --- Clear All ---
  dom.clearAllBtn.addEventListener('click', handleClearAll);

  // --- Filters (re-render list on any change) ---
  dom.searchInput.addEventListener('input', renderExpenseList);
  dom.filterCategory.addEventListener('change', renderExpenseList);
}


/* ==========================================================================
   INITIALIZATION
   ========================================================================== */

/**
 * init()
 * Entry point — runs once when the page loads.
 * Order matters:
 *   1. Load persisted data from Local Storage into state
 *   2. Apply the saved theme immediately to prevent a flash
 *   3. Populate the UI with the loaded data
 *   4. Bind event listeners
 */
function init() {
  // 1. Hydrate state from Local Storage
  loadFromLocalStorage();

  // 2. Apply the saved theme before rendering to prevent a light-flash
  applyTheme(state.theme);

  // 3. Populate dropdowns (both the form one and the filter one)
  renderCategoryDropdown(dom.expenseCategory);
  renderCategoryDropdown(dom.filterCategory, true); // true = include "All Categories"

  // 4. Render the custom category tag list in the sidebar
  renderCustomCategoryList();

  // 5. Set the budget input to the saved value (if any)
  if (state.budget !== null) {
    dom.budgetInput.value = state.budget;
  }

  // 6. Set the date field to today's date as default
  const today = new Date().toISOString().split('T')[0]; // "YYYY-MM-DD"
  dom.expenseDate.value = today;

  // 7. Render the expense list
  renderExpenseList();

  // 8. Update the budget summary
  updateBudgetUI();

  // 9. Attach all event listeners
  bindEvents();
}

// Kick everything off once the DOM is fully parsed
document.addEventListener('DOMContentLoaded', init);
