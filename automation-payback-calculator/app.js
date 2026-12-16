/*! NumberGauge — Automation Payback Calculator · UI wiring */
(function () {
  'use strict';

  var OPS = window.OPS;
  if (!OPS) return;

  var $ = function (id) { return document.getElementById(id); };

  var FIELD_IDS = [
    'runsPerMonth', 'minutesPerRun', 'hourlyCost', 'timeSavedPct',
    'setupHours', 'planCost', 'manualErrorPct', 'costPerError', 'errorReductionPct'
  ];

  // Short query keys keep share links readable.
  var URL_KEYS = {
    runsPerMonth: 'r',
    minutesPerRun: 'm',
    hourlyCost: 'h',
    timeSavedPct: 's',
    setupHours: 'u',
    planCost: 'p',
    manualErrorPct: 'e',
    costPerError: 'c',
    errorReductionPct: 'x'
  };

  var form = $('calcForm');
  var status = $('formStatus');
  var range = $('timeSavedRange');
  var savedInput = $('timeSavedPct');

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
    var v = Number(savedInput.value);
    if (!isFinite(v)) v = 0;
    range.value = String(Math.min(100, Math.max(0, v)));
    range.style.setProperty('--range-progress', range.value + '%');
  }

  /* ---------- rendering ---------- */

  function setText(id, text) {
    var el = $(id);
    if (el) el.textContent = text;
  }

  function render() {
    var state = readForm();
    var r = OPS.compute(state);
    var cur = state.currency || 'USD';
    // One decimal policy for the whole panel so a column never mixes $850 and $20.00.
    var digits = (Math.abs(r.netBenefit) >= 100 || Math.abs(r.twelveMonthNet) >= 100) ? 0 : 2;
    var money = function (v) { return OPS.formatMoney(v, cur, digits); };
    var moneyFine = function (v) { return OPS.formatMoney(v, cur, 2); };

    var never = r.paybackDays === null || !isFinite(r.paybackDays);
    var paybackText = never ? 'Never' : OPS.formatPayback(r.paybackDays);
    var paybackEl = $('paybackValue');
    paybackEl.textContent = paybackText;
    paybackEl.classList.toggle('is-bad', never || r.paybackDays > 365);
    $('paybackValue').setAttribute('data-value', never ? 'never' : Math.round(r.paybackDays));

    if (never) {
      setText('paybackSentence', 'At these numbers the plan costs more than it saves, so the build never pays back. Raise the run count or the time saved.');
    } else if (r.paybackDays > 365) {
      setText('paybackSentence', 'You break even in ' + OPS.formatPayback(r.paybackDays) + ' — that is past a year, so treat it as a long bet rather than a quick win.');
    } else {
      setText('paybackSentence', 'You break even after about ' + OPS.formatNumber(r.paybackRuns) +
        (r.paybackRuns === 1 ? ' run' : ' runs') + ', roughly ' + OPS.formatPayback(r.paybackDays) + ' from starting.');
    }

    var pct = never ? 0 : Math.min(100, Math.max(0, (r.paybackDays / 90) * 100));
    $('timelineFill').style.width = pct + '%';
    $('timelineMarker').style.left = pct + '%';
    $('timelineMarker').style.opacity = never ? '0' : '1';

    setText('netBenefit', money(r.netBenefit));
    setText('mPayback', paybackText);
    setText('mNet', money(r.netBenefit));
    setText('hoursFreed', OPS.formatNumber(r.hoursFreedPerMonth, 1) + ' h');
    setText('hoursFreedYear', OPS.formatNumber(r.hoursFreedPerYear) + ' h');
    setText('twelveMonthNet', money(r.twelveMonthNet));
    setText('breakEvenRuns', r.breakEvenRunsPerMonth === null ? '—' : OPS.formatNumber(Math.ceil(r.breakEvenRunsPerMonth)));

    setText('roiNote', r.twelveMonthRoi === null
      ? 'after build cost'
      : (r.twelveMonthRoi >= 300
        ? OPS.formatNumber(r.twelveMonthNet / r.setupCost, 1) + '× the build cost'
        : OPS.formatNumber(r.twelveMonthRoi) + '% return on the build cost'));

    setText('laborSaved', money(r.laborSaved));
    setText('errorSaved', money(r.errorSaved));
    setText('planCostOut', '−' + money(r.input.planCost));
    setText('netBenefitOut', money(r.netBenefit));

    setText('perRunLine', 'Per run: ' +
      moneyFine(r.manualCostPerRun) + ' by hand → ' +
      moneyFine(r.automatedCostPerRun) + ' automated, before the plan fee. ' +
      'Build cost ' + money(r.setupCost) + ' (' + OPS.formatNumber(r.input.setupHours) + ' h).');

    var body = $('scenarioBody');
    body.innerHTML = '';
    r.scenarios.forEach(function (s) {
      var tr = document.createElement('tr');
      var th = document.createElement('th');
      th.scope = 'row';
      th.textContent = s.label;
      var tdNet = document.createElement('td');
      tdNet.textContent = money(s.netBenefit);
      var tdPay = document.createElement('td');
      tdPay.textContent = s.paybackDays === null ? 'never' : OPS.formatPayback(s.paybackDays);
      tr.appendChild(th);
      tr.appendChild(tdNet);
      tr.appendChild(tdPay);
      body.appendChild(tr);
    });

    setText('scenarioNote', 'Conservative halves your ' + OPS.formatNumber(r.input.timeSaved * 100) +
      '% time saving to ' + OPS.formatNumber(r.scenarios[0].timeSaved * 100) + '%; optimistic adds 30%. Errors, plan and build cost stay the same.');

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

  function shareUrl() {
    return location.origin === 'null' || location.protocol === 'file:'
      ? location.href
      : location.href;
  }

  /* ---------- events ---------- */

  function onInput() {
    syncRange();
    render();
  }

  FIELD_IDS.forEach(function (id) {
    var el = $(id);
    if (!el) return;
    el.addEventListener('input', function () {
      if (id === 'timeSavedPct') syncRange();
      render();
    });
    el.addEventListener('change', render);
  });

  $('currency').addEventListener('change', render);
  range.addEventListener('input', function () {
    savedInput.value = range.value;
    range.style.setProperty('--range-progress', range.value + '%');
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
    var url = shareUrl();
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

  var themeBtn = $('themeToggle');
  themeBtn.setAttribute('aria-pressed', document.documentElement.getAttribute('data-theme') === 'dark' ? 'true' : 'false');

  loadFromUrl();
  syncRange();
  render();

  // Expose a tiny hook for the automated checks.
  window.OPS_UI = { render: render, readForm: readForm, loadFromUrl: loadFromUrl };
}());
