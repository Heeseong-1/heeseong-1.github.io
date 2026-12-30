/*! NumberGauge — Affiliate Program Profit Calculator · UI wiring */
(function () {
  'use strict';

  var NGAP = window.NGAP;
  if (!NGAP) return;

  var $ = function (id) { return document.getElementById(id); };

  var NUMBER_IDS = ['price', 'marginPct', 'commissionPct', 'commissionFixed', 'referredCustomers', 'referredVisits', 'conversionPct', 'softwareCost', 'fixedCost', 'refundPct', 'churnPct'];

  // Short query keys keep share links readable.
  var URL_KEYS = {
    price: 'p',
    marginPct: 'm',
    commissionPct: 'r',
    commissionFixed: 'f',
    commissionDuration: 'd',
    referredCustomers: 'n',
    referredVisits: 'v',
    conversionPct: 'cv',
    softwareCost: 's',
    fixedCost: 'x',
    refundPct: 'rf',
    churnPct: 'ch'
  };

  var ENUM_KEYS = { billing: 'b', commissionType: 'ct', volumeMode: 'vm' };
  var ENUMS = {
    billing: ['recurring', 'onetime'],
    commissionType: ['percent', 'fixed'],
    volumeMode: ['customers', 'visits']
  };
  var DURATIONS = [0, 12, 24, -1];

  var form = $('calcForm');
  var status = $('formStatus');

  /* ---------- state <-> form ---------- */

  function checkedValue(name) {
    var el = document.querySelector('input[name="' + name + '"]:checked');
    return el ? el.value : '';
  }

  function readForm() {
    var state = {
      billing: checkedValue('billing'),
      commissionType: checkedValue('commissionType'),
      volumeMode: checkedValue('volumeMode'),
      commissionDuration: Number($('commissionDuration').value),
      currency: $('currency').value
    };
    NUMBER_IDS.forEach(function (id) {
      var el = $(id);
      state[id] = el.value === '' ? '' : Number(el.value);
    });
    return state;
  }

  function writeForm(state) {
    Object.keys(ENUMS).forEach(function (name) {
      if (state[name] === undefined) return;
      var radios = document.querySelectorAll('input[name="' + name + '"]');
      for (var i = 0; i < radios.length; i++) {
        radios[i].checked = radios[i].value === state[name];
      }
    });
    NUMBER_IDS.forEach(function (id) {
      if (state[id] !== undefined && state[id] !== null && state[id] !== '') {
        $(id).value = state[id];
      }
    });
    if (state.commissionDuration !== undefined && state.commissionDuration !== null) {
      $('commissionDuration').value = String(state.commissionDuration);
    }
    if (state.currency) $('currency').value = state.currency;
  }

  /* ---------- conditional fields ---------- */

  function syncVisibility() {
    var billing = checkedValue('billing');
    var commissionType = checkedValue('commissionType');
    var volumeMode = checkedValue('volumeMode');

    document.querySelectorAll('[data-show-billing]').forEach(function (el) {
      el.hidden = el.getAttribute('data-show-billing') !== billing;
    });
    document.querySelectorAll('[data-show-commission]').forEach(function (el) {
      el.hidden = el.getAttribute('data-show-commission') !== commissionType;
    });
    document.querySelectorAll('[data-show-volume]').forEach(function (el) {
      el.hidden = el.getAttribute('data-show-volume') !== volumeMode;
    });

    setText('priceUnit', billing === 'recurring' ? 'per customer / month' : 'one-time purchase');
    setText('priceHint', billing === 'recurring'
      ? 'Average revenue from a referred customer each month.'
      : 'What a referred customer pays once — no renewals.');
  }

  /* ---------- rendering ---------- */

  function setText(id, text) {
    var el = $(id);
    if (el) el.textContent = text;
  }

  function formatCount(v) {
    if (v === Infinity) return '∞';
    if (v === null || v === undefined || isNaN(v)) return '—';
    return Math.abs(v - Math.round(v)) > 1e-9 ? NGAP.formatNumber(v, 1) : NGAP.formatNumber(v, 0);
  }

  function roiDigits(fraction) {
    if (fraction === null || !isFinite(fraction)) return 0;
    return Math.abs(fraction) < 0.1 ? 1 : 0;
  }

  /** "1 referred customer" / "25 referred customers" */
  function customerCountText(n) {
    return formatCount(n) + (Math.abs(n - 1) < 1e-9 ? ' referred customer' : ' referred customers');
  }

  /** "63 referred customers a month (62.7 exact)" — null means no volume breaks even. */
  function customersPerMonthText(n) {
    if (n === null || n === undefined || isNaN(n) || !isFinite(n)) return 'never at this price and commission';
    if (n <= 0) return 'none — no software or admin cost to cover';
    var whole = Math.ceil(n - 1e-9);
    var label = whole === 1 ? '1 referred customer a month' : NGAP.formatNumber(whole) + ' referred customers a month';
    return label + (Math.abs(n - whole) > 1e-9 ? ' (' + NGAP.formatNumber(n, n < 10 ? 1 : 0) + ' exact)' : '');
  }

  function render() {
    syncVisibility();

    var state = readForm();
    var r = NGAP.compute(state);
    var cur = state.currency || 'USD';
    var money = function (v) { return NGAP.formatMoney(v, cur, Math.abs(v) >= 100 ? 0 : 2); };
    var moneyFine = function (v) { return NGAP.formatMoney(v, cur, 2); };
    var pct = function (v, d) { return NGAP.formatPercent(v, d === undefined ? 0 : d); };
    var isRecurring = r.input.billing === 'recurring';

    /* headline: first-month profit first, the lifetime-average contribution below it */
    var profitEl = $('resultProfit');
    profitEl.textContent = money(r.firstMonthProfit);
    profitEl.classList.toggle('is-bad', r.firstMonthProfit < 0);

    if (r.referredCustomers <= 0) {
      setText('resultSentence', 'No referred customers yet — enter the signups you expect a month.');
    } else {
      setText('resultSentence',
        customerCountText(r.referredCustomers) + ' a month × ' + moneyFine(r.firstMonthNetPerCustomer) +
        ' in month one (after refunds and commission), less ' + money(r.fixedMonthly) + ' of software and admin. ' +
        'Renewals from existing customers are not counted here.');
    }

    var longEl = $('resultLongTerm');
    longEl.textContent = money(r.monthlyProfit);
    longEl.classList.toggle('is-bad', r.monthlyProfit < 0);
    if (r.referredCustomers <= 0) {
      setText('resultLongTermSentence', 'Enter the signups you expect a month to see the lifetime average.');
    } else {
      setText('resultLongTermSentence',
        formatCount(r.referredCustomers) + ' a month × ' + moneyFine(r.netLtv) + ' net each over their lifetime, after ' +
        money(r.monthlyCommission) + ' in commission and ' + money(r.fixedMonthly) + ' of software and admin.');
    }

    var v = r.verdict;
    $('verdictPill').className = 'verdict verdict--' + v.key;
    setText('verdictLabel', v.label);
    setText('verdictText', v.text);

    /* KPIs */
    setText('roiValue', r.roi === null ? '—' : pct(r.roi, roiDigits(r.roi)));
    setText('ltvCacValue', NGAP.formatMultiple(r.ltvToCac));
    setText('cacValue', money(r.affiliateCac));
    setText('keptValue', r.keptPerDollar === null ? '—' : NGAP.formatMoney(r.keptPerDollar, cur, 2));

    /* one referred customer */
    setText('revOut', money(r.lifetimeRevenue));
    setText('marginOut', pct(r.input.margin, 0));
    setText('lifetimeGpOut', money(r.lifetimeGrossProfit));
    setText('commissionOut', '−' + money(r.commissionPerCustomer));
    setText('netLtvOut', money(r.netLtv));
    setText('netRevenueOut', money(r.netRevenueAfterCommission));
    setText('commShareOut', r.commissionShareOfRevenue === null ? '—' : pct(r.commissionShareOfRevenue, 1));

    var paymentText;
    if (!isRecurring) {
      paymentText = '1 payment per customer';
    } else if (r.commissionMonths === Infinity) {
      paymentText = 'every month the customer stays (' + NGAP.formatMonths(r.lifetimeMonths) + ')';
    } else if (r.commissionMonths === 1) {
      paymentText = 'first payment only';
    } else {
      paymentText = 'up to ' + NGAP.formatNumber(r.commissionMonths) + ' monthly payments · ' +
        NGAP.formatNumber(r.commissionPaymentsExpected, 1) + ' expected · ' +
        NGAP.formatMonths(r.lifetimeMonths) + ' average life';
    }
    setText('commPaymentsOut', paymentText);

    var commissionDesc = r.input.commissionType === 'percent'
      ? pct(r.input.commissionPct, 0) + ' of ' + moneyFine(r.input.price) + (isRecurring ? ' a month' : ' once')
      : 'a flat ' + moneyFine(r.commissionPerPayment) + (isRecurring ? ' a month' : ' once');
    var durationDesc = '';
    if (isRecurring) {
      if (r.commissionMonths === Infinity) durationDesc = ', paid for as long as the customer stays';
      else if (r.commissionMonths === 1) durationDesc = ', paid on the first payment only';
      else durationDesc = ', paid for ' + NGAP.formatNumber(r.commissionMonths) + ' months';
    }
    setText('priceLine',
      moneyFine(r.commissionPerPayment) + ' per payment — ' + commissionDesc + durationDesc + '. ' +
      'Refunded customers (' + pct(r.input.refund, 0) + ') are removed before anything is counted. Amounts in ' + cur + '.');

    /* first month — this month's new customers only */
    setText('fmReferredOut', customerCountText(r.referredCustomers));
    setText('fmGpOut', money(r.firstMonthGrossProfit));
    setText('fmCommissionOut', '−' + money(r.firstMonthCommission));
    setText('fmNetOut', moneyFine(r.firstMonthNetPerCustomer) + ' each');
    setText('fmSoftwareOut', '−' + money(r.input.softwareCost));
    setText('fmFixedOut', '−' + money(r.input.fixedCost));
    setText('fmProfitOut', money(r.firstMonthProfit));
    $('fmProfitOut').classList.toggle('is-bad', r.firstMonthProfit < 0);
    setText('fmBreakEvenOut', customersPerMonthText(r.breakEvenCustomersFirstMonth));

    /* programme as a whole — lifetime average */
    setText('referredOut', formatCount(r.referredCustomers) + ' customers');
    setText('monthlyGpOut', money(r.monthlyGrossProfit));
    setText('monthlyCommissionOut', '−' + money(r.monthlyCommission));
    setText('softwareOut', '−' + money(r.input.softwareCost));
    setText('fixedOut', '−' + money(r.input.fixedCost));
    setText('monthlyProfitOut', money(r.monthlyProfit));
    $('monthlyProfitOut').classList.toggle('is-bad', r.monthlyProfit < 0);

    var breakEvenText;
    if (r.fixedMonthly <= 0) {
      breakEvenText = 'none — no software or admin cost entered';
    } else if (r.breakEvenCustomers === null) {
      breakEvenText = 'never — commission is more than the gross profit per customer';
    } else if (r.breakEvenCustomers < 1) {
      breakEvenText = 'under 1 referred customer a month (' + NGAP.formatNumber(r.breakEvenCustomers, 2) + ')';
    } else {
      breakEvenText = NGAP.formatNumber(r.breakEvenCustomers, r.breakEvenCustomers < 10 ? 1 : 0) + ' referred customers a month';
    }
    setText('breakEvenOut', breakEvenText);

    /* scenarios */
    var body = $('scenarioBody');
    body.innerHTML = '';
    r.scenarios.forEach(function (s) {
      var tr = document.createElement('tr');
      var th = document.createElement('th');
      th.scope = 'row';
      th.textContent = s.label;
      var tdSignups = document.createElement('td');
      tdSignups.textContent = formatCount(s.referredCustomers);
      var tdRoi = document.createElement('td');
      tdRoi.textContent = s.roi === null ? '—' : pct(s.roi, roiDigits(s.roi));
      var tdProfit = document.createElement('td');
      tdProfit.textContent = money(s.monthlyProfit);
      if (s.monthlyProfit < 0) { tdRoi.classList.add('is-bad'); tdProfit.classList.add('is-bad'); }
      tr.appendChild(th);
      tr.appendChild(tdSignups);
      tr.appendChild(tdRoi);
      tr.appendChild(tdProfit);
      body.appendChild(tr);
    });
    setText('scenarioNote', 'Same price, margin, refund and churn. "50% fewer signups" halves the referrals (or conversion), "Commission ×1.5" raises the commission by half, and the stress test does both at once.');

    /* 12-month cohort */
    setText('cohort12Out', money(r.cohort12Profit));
    setText('payout12Out', money(r.payoutLiability12));
    setText('cohortCommissionOut', money(r.cohortTotalCommission));

    var cohortBody = $('cohortBody');
    cohortBody.innerHTML = '';
    [1, 3, 6, 12].forEach(function (n) {
      var row = r.cohortMonths[n - 1];
      var tr = document.createElement('tr');
      var th = document.createElement('th');
      th.scope = 'row';
      th.textContent = 'Month ' + n;
      var tdComm = document.createElement('td');
      tdComm.textContent = money(row.commission);
      var tdNet = document.createElement('td');
      tdNet.textContent = money(row.net);
      var tdCum = document.createElement('td');
      tdCum.textContent = money(row.cumulative);
      if (row.cumulative < 0) tdCum.classList.add('is-bad');
      tr.appendChild(th);
      tr.appendChild(tdComm);
      tr.appendChild(tdNet);
      tr.appendChild(tdCum);
      cohortBody.appendChild(tr);
    });
    setText('cohortNote',
      'One month\'s cohort (' + formatCount(r.referredCustomers) +
      ' referred customers) followed from its first month. The full ' + money(r.fixedMonthly) + ' of software and admin is charged to this cohort every month. ' +
      (r.steadyState12Profit === 0 || !isFinite(r.steadyState12Profit) || Math.abs(r.steadyState12Profit - r.cohort12Profit) > 0.5
        ? 'In a steady state with the same signups every month, 12 months of contribution would be ' + money(r.steadyState12Profit) + '.'
        : ''));

    /* partner CTA only while the program is in profit on both views and there is a commission to track.
       Otherwise the CTA is hidden and the break-even conditions take its place. */
    var showCta = r.recommendTrackingTool;
    var showBreakEven = r.referredCustomers > 0 && !showCta && (r.firstMonthProfit <= 0 || r.monthlyProfit <= 0);
    $('partnerSection').hidden = !(showCta || showBreakEven);
    $('partnerCta').hidden = !showCta;
    $('breakEvenBox').hidden = !showBreakEven;
    $('start').hidden = !showCta;

    if (showBreakEven) {
      setText('beFirstMonthOut', customersPerMonthText(r.breakEvenCustomersFirstMonth));
      setText('beLongTermOut', customersPerMonthText(r.breakEvenCustomers));
      if (r.maxCommissionPerPaymentFirstMonth === null) {
        setText('beMaxCommissionOut', '—');
      } else if (r.maxCommissionPerPaymentFirstMonth < 0) {
        setText('beMaxCommissionOut', 'not possible at this volume — even a 0% commission loses money in month one');
      } else {
        setText('beMaxCommissionOut',
          'up to ' + moneyFine(r.maxCommissionPerPaymentFirstMonth) + ' per payment' +
          (r.maxCommissionRateFirstMonth !== null ? ' (' + pct(r.maxCommissionRateFirstMonth, 1) + ' of the ' + moneyFine(r.input.price) + ' price)' : '') +
          ' at ' + formatCount(r.referredCustomers) + ' a month');
      }

      var summary;
      if (r.firstMonthProfit === 0) {
        summary = 'Month one is exactly at break-even ($0) at these inputs — ' +
          customersPerMonthText(r.breakEvenCustomersFirstMonth) + '. One more referred customer a month turns month one positive.';
      } else if (r.firstMonthProfit < 0 && r.monthlyProfit < 0) {
        summary = 'At these inputs the program loses ' + money(r.firstMonthProfit) + ' in month one and ' +
          money(r.monthlyProfit) + ' a month on a lifetime basis. It needs ' + customersPerMonthText(r.breakEvenCustomersFirstMonth) +
          ' to break even in month one, or ' + customersPerMonthText(r.breakEvenCustomers) + ' once each customer\'s lifetime is counted.';
      } else if (r.firstMonthProfit < 0) {
        summary = 'Month one is down ' + money(r.firstMonthProfit) + ', although the lifetime numbers work (' +
          money(r.monthlyProfit) + ' a month). Month one needs ' + customersPerMonthText(r.breakEvenCustomersFirstMonth) +
          '; on a lifetime basis break-even is ' + customersPerMonthText(r.breakEvenCustomers) + '.';
      } else {
        summary = 'Month one breaks even, but the commission paid over the customer\'s lifetime turns the program negative (' +
          money(r.monthlyProfit) + ' a month). Lifetime-basis break-even is ' + customersPerMonthText(r.breakEvenCustomers) + '.';
      }
      setText('breakEvenSummary', summary);
    }

    /* mobile summary */
    setText('mProfit', money(r.firstMonthProfit));
    setText('mRoi', r.roi === null ? '—' : pct(r.roi, roiDigits(r.roi)));

    syncMoneySymbols(cur);
    syncUrl(state);
  }

  function syncMoneySymbols(cur) {
    var symbol = (NGAP.CURRENCY_META[cur] || NGAP.CURRENCY_META.USD).symbol;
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
      if (v === '' || v === null || v === undefined) return;
      if (String(v) !== String(NGAP.DEFAULTS[id])) params.set(URL_KEYS[id], String(v));
    });
    Object.keys(ENUM_KEYS).forEach(function (id) {
      if (state[id] && state[id] !== NGAP.DEFAULTS[id]) params.set(ENUM_KEYS[id], state[id]);
    });
    if ((state.currency || 'USD') !== NGAP.DEFAULTS.currency) params.set('cur', state.currency);
    var query = params.toString();
    history.replaceState(null, '', location.pathname + (query ? '?' + query : ''));
  }

  function loadFromUrl() {
    var params = new URLSearchParams(location.search);
    if (!params.toString()) return false;
    var state = {};
    Object.keys(URL_KEYS).forEach(function (id) {
      var raw = params.get(URL_KEYS[id]);
      if (raw === null || raw === '') return;
      if (id === 'commissionDuration') {
        var d = Number(raw);
        if (DURATIONS.indexOf(d) >= 0) state.commissionDuration = d;
      } else if (isFinite(Number(raw))) {
        state[id] = Number(raw);
      }
    });
    Object.keys(ENUM_KEYS).forEach(function (id) {
      var raw = params.get(ENUM_KEYS[id]);
      if (raw && ENUMS[id].indexOf(raw) >= 0) state[id] = raw;
    });
    var cur = params.get('cur');
    if (cur && NGAP.CURRENCY_META[cur]) state.currency = cur;
    if (!Object.keys(state).length) return false;
    writeForm(state);
    return true;
  }

  /* ---------- events ---------- */

  NUMBER_IDS.forEach(function (id) {
    var el = $(id);
    if (!el) return;
    el.addEventListener('input', render);
    el.addEventListener('change', render);
  });

  $('commissionDuration').addEventListener('change', render);
  $('currency').addEventListener('change', render);

  ['billing', 'commissionType', 'volumeMode'].forEach(function (name) {
    document.querySelectorAll('input[name="' + name + '"]').forEach(function (radio) {
      radio.addEventListener('change', render);
    });
  });

  form.addEventListener('submit', function (e) {
    e.preventDefault();
    render();
    status.textContent = 'Result updated.';
    window.setTimeout(function () { status.textContent = ''; }, 2400);
  });

  $('resetBtn').addEventListener('click', function () {
    var d = NGAP.DEFAULTS;
    Object.keys(ENUMS).forEach(function (name) {
      document.querySelectorAll('input[name="' + name + '"]').forEach(function (radio) {
        radio.checked = radio.value === d[name];
      });
    });
    NUMBER_IDS.forEach(function (id) { $(id).value = d[id]; });
    $('commissionDuration').value = String(d.commissionDuration);
    $('currency').value = d.currency;
    if (history.replaceState) history.replaceState(null, '', location.pathname);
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
  render();

  // Expose a tiny hook for the automated checks.
  window.NGAP_UI = { render: render, readForm: readForm, loadFromUrl: loadFromUrl };
}());
