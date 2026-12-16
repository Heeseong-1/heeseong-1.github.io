/*! NumberGauge — Subscription LTV & Churn Calculator · UI wiring */
(function () {
  'use strict';

  var OPS = window.OPS;
  if (!OPS) return;

  var $ = function (id) { return document.getElementById(id); };

  var FIELD_IDS = ['customers', 'arpu', 'churnPct', 'marginPct', 'cac'];

  // Short query keys keep share links readable.
  var URL_KEYS = {
    customers: 'c',
    arpu: 'a',
    churnPct: 'k',
    marginPct: 'g',
    cac: 'x'
  };

  var form = $('calcForm');
  var status = $('formStatus');
  var range = $('churnRange');
  var churnInput = $('churnPct');

  /* ---------- state <-> form ---------- */

  function readForm() {
    var state = { currency: $('currency').value };
    FIELD_IDS.forEach(function (id) {
      var el = $(id);
      state[id] = el.value === '' ? '' : Number(el.value);
    });
    return state;
  }

  function writeForm(state) {
    if (state.currency) $('currency').value = state.currency;
    FIELD_IDS.forEach(function (id) {
      if (state[id] !== undefined && state[id] !== null && state[id] !== '') {
        $(id).value = state[id];
      }
    });
    syncRange();
  }

  function syncRange() {
    var v = Number(churnInput.value);
    if (!isFinite(v)) v = 0;
    range.value = String(Math.min(20, Math.max(0, v)));
    range.style.setProperty('--range-progress', (Number(range.value) / 20 * 100) + '%');
  }

  /* ---------- rendering ---------- */

  function setText(id, text) {
    var el = $(id);
    if (el) el.textContent = text;
  }

  function pct(value, digits) {
    return OPS.formatNumber(value * 100, digits === undefined ? 1 : digits) + '%';
  }

  function render() {
    var state = readForm();
    var r = OPS.compute(state);
    var cur = state.currency || 'USD';
    var money = function (v) { return OPS.formatMoney(v, cur, Math.abs(v) >= 100 ? 0 : 2); };
    var moneyFine = function (v) { return OPS.formatMoney(v, cur, 2); };

    var never = r.ltv === null;
    var ltvEl = $('ltvValue');
    ltvEl.textContent = never ? '∞' : money(r.ltv);
    ltvEl.classList.toggle('is-bad', !never && r.ltvToCac !== null && r.ltvToCac < 1);
    ltvEl.setAttribute('data-value', never ? 'never' : String(Math.round(r.ltv)));

    if (never) {
      setText('ltvSentence', 'With no churn the average customer never leaves, so lifetime value has no ceiling. Even 1% a month turns this into a finite number.');
    } else {
      setText('ltvSentence', moneyFine(r.grossProfitPerCustomer) + ' gross profit per customer a month × ' +
        OPS.formatMonths(r.lifetimeMonths) + ' of average life.');
    }

    var v = r.verdict;
    $('verdictPill').className = 'verdict verdict--' + v.key;
    setText('verdictLabel', v.label);
    setText('verdictText', v.text);

    setText('ltvCac', OPS.formatMultiple(r.ltvToCac));
    setText('cacPayback', r.cacPaybackMonths === null ? '—' : OPS.formatMonths(r.cacPaybackMonths));
    setText('lifetime', never ? '∞' : OPS.formatMonths(r.lifetimeMonths));
    setText('revenueChurned', money(r.revenueChurnedPerMonth));
    setText('customersChurnedNote', OPS.formatNumber(r.customersChurnedPerMonth, r.customersChurnedPerMonth < 10 ? 1 : 0) +
      ' customers a month · ' + pct(r.input.churn, 1) + ' of the base');

    setText('arpuOut', moneyFine(r.input.arpu));
    setText('grossProfitOut', moneyFine(r.grossProfitPerCustomer) + '  (' + OPS.formatNumber(r.input.margin * 100) + '%)');
    setText('lifetimeOut', never ? '∞' : OPS.formatMonths(r.lifetimeMonths));
    setText('ltvOut', never ? '∞' : money(r.ltv));
    setText('cacOut', '−' + moneyFine(r.input.cac));
    setText('netLtvOut', never ? '∞' : money(r.netLtv));

    setText('mrrLine', 'MRR now ' + money(r.mrr) + ' — ' +
      OPS.formatNumber(r.input.customers) + ' customers at ' + moneyFine(r.input.arpu) +
      ' each. Amounts are in ' + cur + '.');

    var body = $('scenarioBody');
    body.innerHTML = '';
    r.scenarios.forEach(function (s) {
      var tr = document.createElement('tr');
      var th = document.createElement('th');
      th.scope = 'row';
      th.textContent = s.label;
      var tdLife = document.createElement('td');
      tdLife.textContent = s.lifetimeMonths === null ? '∞' : OPS.formatMonths(s.lifetimeMonths);
      var tdLtv = document.createElement('td');
      tdLtv.textContent = s.ltv === null ? '∞' : money(s.ltv);
      var tdRatio = document.createElement('td');
      tdRatio.textContent = OPS.formatMultiple(s.ltvToCac);
      if (s.ltvToCac !== null && s.ltvToCac < 1) tdRatio.classList.add('is-bad');
      tr.appendChild(th);
      tr.appendChild(tdLife);
      tr.appendChild(tdLtv);
      tr.appendChild(tdRatio);
      body.appendChild(tr);
    });

    setText('scenarioNote', 'Same base, margin and acquisition cost. Churn at ' +
      pct(r.scenarios[0].churn, 2) + ' (half), ' + pct(r.scenarios[1].churn, 2) +
      ' (yours) and ' + pct(r.scenarios[2].churn, 2) + ' (one and a half times).');

    setText('retained12', OPS.formatNumber(r.retainedCustomers12) + ' customers');
    setText('annualChurn', pct(r.annualChurn, 1));
    setText('revenue12', money(r.revenueFromBase12));

    setText('mLtv', never ? '∞' : money(r.ltv));
    setText('mRatio', OPS.formatMultiple(r.ltvToCac));

    syncMoneySymbols(cur);
    syncUrl(state);
  }

  function syncMoneySymbols(cur) {
    var symbol = (OPS.CURRENCY_META[cur] || OPS.CURRENCY_META.USD).symbol;
    document.querySelectorAll('[data-currency-symbol]').forEach(function (el) {
      el.textContent = symbol;
    });
  }

  /* ---------- URL state ---------- */

  function syncUrl(state) {
    if (!history.replaceState) return;
    var params = new URLSearchParams();
    Object.keys(URL_KEYS).forEach(function (id) {
      var v = state[id];
      if (v !== '' && v !== null && v !== undefined && String(v) !== String(OPS.DEFAULTS[id])) {
        params.set(URL_KEYS[id], String(v));
      }
    });
    if ((state.currency || 'USD') !== OPS.DEFAULTS.currency) params.set('cur', state.currency);
    var query = params.toString();
    history.replaceState(null, '', location.pathname + (query ? '?' + query : ''));
  }

  function loadFromUrl() {
    var params = new URLSearchParams(location.search);
    if (!params.toString()) return false;
    var state = {};
    Object.keys(URL_KEYS).forEach(function (id) {
      var raw = params.get(URL_KEYS[id]);
      if (raw !== null && raw !== '' && isFinite(Number(raw))) state[id] = Number(raw);
    });
    var cur = params.get('cur');
    if (cur && OPS.CURRENCY_META[cur]) state.currency = cur;
    if (!Object.keys(state).length) return false;
    writeForm(state);
    return true;
  }

  /* ---------- events ---------- */

  FIELD_IDS.forEach(function (id) {
    var el = $(id);
    if (!el) return;
    el.addEventListener('input', function () {
      if (id === 'churnPct') syncRange();
      render();
    });
    el.addEventListener('change', render);
  });

  $('currency').addEventListener('change', render);
  range.addEventListener('input', function () {
    churnInput.value = range.value;
    range.style.setProperty('--range-progress', (Number(range.value) / 20 * 100) + '%');
    render();
  });

  form.addEventListener('submit', function (e) {
    e.preventDefault();
    render();
    status.textContent = 'Result updated.';
    window.setTimeout(function () { status.textContent = ''; }, 2400);
  });

  $('resetBtn').addEventListener('click', function () {
    Object.keys(OPS.DEFAULTS).forEach(function (key) {
      if (key === 'currency') {
        $('currency').value = OPS.DEFAULTS.currency;
      } else if (URL_KEYS[key]) {
        $(key).value = OPS.DEFAULTS[key];
      }
    });
    if (history.replaceState) history.replaceState(null, '', location.pathname);
    syncRange();
    render();
    status.textContent = 'Reset to the example numbers.';
  });

  $('printBtn').addEventListener('click', function () { window.print(); });

  $('copyLinkBtn').addEventListener('click', function () {
    var url = location.href;
    function done() { status.textContent = 'Link copied — it carries your inputs, nothing else.'; }
    function fail() { status.textContent = 'Copy failed. The address bar already holds the shareable URL.'; }
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(url).then(done, fail);
    } else {
      fail();
    }
  });

  $('themeToggle').addEventListener('click', function () {
    var root = document.documentElement;
    var next = root.getAttribute('data-theme') === 'dark' ? 'light' : 'dark';
    root.setAttribute('data-theme', next);
    this.setAttribute('aria-pressed', next === 'dark' ? 'true' : 'false');
    try { localStorage.setItem('numbergauge-theme', next); } catch (e) { /* ignore */ }
  });

  /* ---------- boot ---------- */

  $('themeToggle').setAttribute('aria-pressed', document.documentElement.getAttribute('data-theme') === 'dark' ? 'true' : 'false');

  loadFromUrl();
  syncRange();
  render();

  // Expose a tiny hook for the automated checks.
  window.OPS_UI = { render: render, readForm: readForm, loadFromUrl: loadFromUrl };
}());
