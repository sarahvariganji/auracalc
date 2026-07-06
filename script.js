/* ==========================================================================
   AuraCalc — Calculator Logic
   Handles: input building, evaluation, history, theme toggle, keyboard input
   ========================================================================== */

(() => {
  'use strict';

  // ---------- State ----------
  let expression = '';       // human-readable expression shown above the value, e.g. "12 + 4"
  let currentValue = '0';    // the live value shown big, e.g. "16"
  let justEvaluated = false; // true right after "=" was pressed
  let history = [];

  const MAX_DIGITS = 15;
  const HISTORY_STORAGE_KEY = 'auracalc_history';

  // ---------- DOM refs ----------
  const displayExpression = document.getElementById('display-expression');
  const displayValue = document.getElementById('display-value');
  const equalsIndicator = document.getElementById('equals-indicator');
  const calculator = document.getElementById('calculator');

  const themeToggle = document.getElementById('theme-toggle');
  const historyToggle = document.getElementById('history-toggle');
  const historyDrawer = document.getElementById('history-drawer');
  const historyList = document.getElementById('history-list');
  const closeHistoryBtn = document.getElementById('close-history');
  const clearHistoryBtn = document.getElementById('clear-history');

  const advancedToggle = document.getElementById('advanced-toggle');
  const advancedPanel = document.getElementById('advanced-keys-panel');
  const advChevron = document.getElementById('adv-chevron');

  const keys = document.querySelectorAll('.key');

  // ---------- Persistence (in-memory only fallback) ----------
  // Note: localStorage works fine in a real browser/file context (this is a
  // standalone static site, not a sandboxed artifact), but we guard it just
  // in case it's unavailable.
  function loadHistory() {
    try {
      const raw = localStorage.getItem(HISTORY_STORAGE_KEY);
      history = raw ? JSON.parse(raw) : [];
    } catch (e) {
      history = [];
    }
  }

  function saveHistory() {
    try {
      localStorage.setItem(HISTORY_STORAGE_KEY, JSON.stringify(history));
    } catch (e) {
      /* ignore quota / privacy-mode errors */
    }
  }

  // ---------- Theme ----------
  function loadTheme() {
    let theme = 'dark';
    try {
      theme = localStorage.getItem('auracalc_theme') || 'dark';
    } catch (e) { /* ignore */ }
    if (theme === 'light') {
      document.body.classList.add('light-theme');
    }
  }

  themeToggle.addEventListener('click', () => {
    document.body.classList.toggle('light-theme');
    const isLight = document.body.classList.contains('light-theme');
    try {
      localStorage.setItem('auracalc_theme', isLight ? 'light' : 'dark');
    } catch (e) { /* ignore */ }
  });

  // ---------- History Drawer ----------
  function renderHistory() {
    historyList.innerHTML = '';
    if (history.length === 0) {
      const empty = document.createElement('li');
      empty.className = 'history-empty';
      empty.textContent = 'No recent calculations';
      historyList.appendChild(empty);
      return;
    }

    // Most recent first
    [...history].reverse().forEach((entry) => {
      const li = document.createElement('li');
      li.className = 'history-item';
      li.innerHTML = `
        <div class="h-expr">${escapeHtml(entry.expression)}</div>
        <div class="h-result">${escapeHtml(entry.result)}</div>
      `;
      li.addEventListener('click', () => {
        currentValue = entry.result;
        expression = '';
        justEvaluated = true;
        updateDisplay();
        closeHistory();
      });
      historyList.appendChild(li);
    });
  }

  function escapeHtml(str) {
    const div = document.createElement('div');
    div.textContent = str;
    return div.innerHTML;
  }

  function openHistory() {
    renderHistory();
    historyDrawer.classList.add('open');
    historyToggle.classList.add('is-active');
  }

  function closeHistory() {
    historyDrawer.classList.remove('open');
    historyToggle.classList.remove('is-active');
  }

  historyToggle.addEventListener('click', () => {
    if (historyDrawer.classList.contains('open')) {
      closeHistory();
    } else {
      openHistory();
    }
  });

  closeHistoryBtn.addEventListener('click', closeHistory);

  clearHistoryBtn.addEventListener('click', () => {
    history = [];
    saveHistory();
    renderHistory();
  });

  // ---------- Advanced Panel ----------
  advancedToggle.addEventListener('click', () => {
    const isCollapsed = advancedPanel.classList.toggle('collapsed');
    advancedToggle.classList.toggle('expanded', !isCollapsed);
  });

  // ---------- Display ----------
  function formatForDisplay(numStr) {
    if (numStr === 'Error') return numStr;
    // Avoid scientific notation surprises for very large/small numbers by
    // trimming to a reasonable number of significant digits.
    const num = Number(numStr);
    if (!isFinite(num)) return 'Error';

    if (Math.abs(num) > 999999999999999) {
      return num.toExponential(6);
    }
    return numStr;
  }

  function updateDisplay() {
    displayExpression.textContent = expression;
    equalsIndicator.style.visibility = expression ? 'visible' : 'hidden';

    const formatted = formatForDisplay(currentValue);
    displayValue.textContent = formatted;
    displayValue.classList.toggle('error', formatted === 'Error');
  }

  function pulseValue() {
    displayValue.classList.remove('pulse');
    // Force reflow so the animation can retrigger
    void displayValue.offsetWidth;
    displayValue.classList.add('pulse');
  }

  // ---------- Input handling ----------
  function inputDigit(digit) {
    if (justEvaluated) {
      currentValue = digit === '.' ? '0.' : digit;
      expression = '';
      justEvaluated = false;
      updateDisplay();
      return;
    }

    if (currentValue.replace(/[-.]/g, '').length >= MAX_DIGITS) return;

    if (currentValue === '0' && digit !== '.') {
      currentValue = digit;
    } else if (digit === '.' && currentValue.includes('.')) {
      return; // already has a decimal point
    } else {
      currentValue += digit;
    }
    updateDisplay();
  }

  function inputOperator(opSymbol) {
    justEvaluated = false;

    // If there's already a pending expression + a fresh value, chain them.
    if (expression && !expression.trim().endsWith(' ')) {
      expression = `${expression} ${currentValue} ${opSymbol}`;
    } else if (expression) {
      // Replace trailing operator if user changes their mind
      expression = expression.replace(/[+\-×÷]\s*$/, `${opSymbol}`);
    } else {
      expression = `${currentValue} ${opSymbol}`;
    }
    currentValue = '0';
    updateDisplay();
  }

  function toSafeMathString(expr) {
    // Convert display symbols to JS-evaluable operators
    return expr
      .replace(/×/g, '*')
      .replace(/÷/g, '/')
      .replace(/−/g, '-');
  }

  function trimResult(num) {
    // Round to avoid floating point artifacts like 0.1 + 0.2 = 0.30000000000000004
    const rounded = Math.round((num + Number.EPSILON) * 1e10) / 1e10;
    return String(rounded);
  }

  function clearAll() {
    expression = '';
    currentValue = '0';
    justEvaluated = false;
    updateDisplay();
  }

  function backspace() {
    if (justEvaluated) {
      clearAll();
      return;
    }
    if (currentValue.length <= 1 || (currentValue.length === 2 && currentValue.startsWith('-'))) {
      currentValue = '0';
    } else {
      currentValue = currentValue.slice(0, -1);
    }
    updateDisplay();
  }

  function negate() {
    if (currentValue === '0') return;
    currentValue = currentValue.startsWith('-') ? currentValue.slice(1) : `-${currentValue}`;
    updateDisplay();
  }

  function applyPercent() {
    const num = parseFloat(currentValue);
    if (isNaN(num)) return;
    currentValue = trimResult(num / 100);
    updateDisplay();
  }

  function applySqrt() {
    const num = parseFloat(currentValue);
    if (isNaN(num) || num < 0) {
      currentValue = 'Error';
      updateDisplay();
      return;
    }
    const result = trimResult(Math.sqrt(num));
    history.push({ expression: `√(${currentValue})`, result });
    saveHistory();
    currentValue = result;
    justEvaluated = true;
    updateDisplay();
    pulseValue();
  }

  function inputPow() {
    justEvaluated = false;
    if (expression) {
      expression = `${expression} ${currentValue} ^`;
    } else {
      expression = `${currentValue} ^`;
    }
    currentValue = '0';
    updateDisplay();
  }

  function appendParen(paren) {
    if (justEvaluated) {
      expression = '';
      justEvaluated = false;
    }
    expression = expression ? `${expression} ${currentValue}${paren}` : `${currentValue === '0' ? '' : currentValue}${paren}`;
    currentValue = '0';
    updateDisplay();
  }

  // Handle the "^" pow operator specially at evaluation time since JS uses **
  function toSafeMathStringWithPow(expr) {
    return toSafeMathString(expr).replace(/\^/g, '**');
  }

  function evaluate() {
    let fullExpr = expression ? `${expression} ${currentValue}` : currentValue;
    const evalReady = toSafeMathStringWithPow(fullExpr);

    if (!/^[0-9+\-*/().\s]+$/.test(evalReady)) {
      currentValue = 'Error';
      expression = '';
      justEvaluated = true;
      updateDisplay();
      return;
    }

    try {
      // eslint-disable-next-line no-new-func
      const result = Function(`"use strict"; return (${evalReady})`)();
      if (result === undefined || Number.isNaN(result) || !isFinite(result)) {
        throw new Error('Invalid result');
      }

      const resultStr = trimResult(result);
      const historyExpr = fullExpr.trim();

      history.push({ expression: historyExpr, result: resultStr });
      if (history.length > 50) history.shift();
      saveHistory();

      currentValue = resultStr;
      expression = '';
      justEvaluated = true;
      updateDisplay();
      pulseValue();
    } catch (e) {
      currentValue = 'Error';
      expression = '';
      justEvaluated = true;
      updateDisplay();
    }
  }

  // ---------- Key press router ----------
  function handleKeyAction(action) {
    switch (action) {
      case 'clear':
        clearAll();
        break;
      case 'backspace':
        backspace();
        break;
      case 'negate':
        negate();
        break;
      case 'divide':
        inputOperator('÷');
        break;
      case 'multiply':
        inputOperator('×');
        break;
      case 'subtract':
        inputOperator('−');
        break;
      case 'add':
        inputOperator('+');
        break;
      case 'decimal':
        inputDigit('.');
        break;
      case 'equals':
        evaluate();
        break;
      case 'sqrt':
        applySqrt();
        break;
      case 'pow':
        inputPow();
        break;
      case 'percent':
        applyPercent();
        break;
      case '(':
        appendParen('(');
        break;
      case ')':
        appendParen(')');
        break;
      default:
        if (/^[0-9]$/.test(action)) {
          inputDigit(action);
        }
    }
  }

  // ---------- Button click wiring ----------
  keys.forEach((key) => {
    key.addEventListener('click', () => {
      const action = key.getAttribute('data-val');
      handleKeyAction(action);
      flashKey(key);
    });
  });

  function flashKey(key) {
    key.classList.add('key-active');
    setTimeout(() => key.classList.remove('key-active'), 120);
  }

  // ---------- Keyboard support ----------
  const keyMap = {
    '0': '0', '1': '1', '2': '2', '3': '3', '4': '4',
    '5': '5', '6': '6', '7': '7', '8': '8', '9': '9',
    '.': 'decimal',
    '+': 'add',
    '-': 'subtract',
    '*': 'multiply',
    '/': 'divide',
    'Enter': 'equals',
    '=': 'equals',
    'Backspace': 'backspace',
    'Escape': 'clear',
    '%': 'percent',
    '(': '(',
    ')': ')',
  };

  window.addEventListener('keydown', (e) => {
    const action = keyMap[e.key];
    if (!action) return;

    e.preventDefault();
    handleKeyAction(action);

    // Visual feedback: find matching key button and flash it
    const selector = `[data-val="${action}"]`;
    const matchedKey = document.querySelector(selector);
    if (matchedKey) flashKey(matchedKey);
  });

  // ---------- Init ----------
  loadTheme();
  loadHistory();
  updateDisplay();
})();
