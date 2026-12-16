/*! NumberGauge — Email List Value Calculator & Subject Line Pre-Check · UI wiring */
(function () {
  'use strict';

  var LIST = window.LIST;
  var SUBJ = window.SUBJ;
  if (!LIST || !SUBJ) return;

  var $ = function (id) { return document.getElementById(id); };

  var FIELD_IDS = [
    'subscribers', 'sendsPerMonth', 'deliveredPct', 'openPct', 'clickPct',
    'conversionPct', 'revenuePerConversion', 'planCost', 'lifetimeMonths'
  ];

  var URL_KEYS = {
    subscribers: 'n',
    sendsPerMonth: 's',
    deliveredPct: 'd',
    openPct: 'o',
    clickPct: 'k',
    conversionPct: 'c',
    revenuePerConversion: 'v',
    planCost: 'p',
    lifetimeMonths: 'l'
  };

  var SUBJECT_KEYS = { subject: 'q', preview: 't' };

  var GRADE_CLASS = { send: 'is-good', good: 'is-warn', risky: 'is-bad', filtered: 'is-bad' };

  var form = $('valueForm');
  var status = $('formStatus');

  function esc(str) {
    return String(str).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;').replace(/'/g, '&#39;');
  }

  function setText(id, text) {
    var el = $(id);
    if (el) el.textContent = text;
  }

  /* ---------- value form state ---------- */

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
  }

  function syncMoneySymbols(cur) {
    var symbol = (LIST.CURRENCY_META[cur] || LIST.CURRENCY_META.USD).symbol;
    document.querySelectorAll('[data-currency-symbol]').forEach(function (el) {
      el.textContent = symbol;
    });
  }

  /* ---------- value rendering ---------- */

  function renderValue() {
    var state = readForm();
    var r = LIST.compute(state);
    var cur = state.currency || 'USD';
    var digits = (Math.abs(r.monthlyRevenue) >= 100 || Math.abs(r.listValue) >= 100) ? 0 : 2;
    var money = function (v) { return LIST.formatMoney(v, cur, digits); };
    var moneyFine = function (v) { return LIST.formatMoneyFine(v, cur); };

    setText('monthlyRevenue', money(r.monthlyRevenue));
    var monthlyEl = $('monthlyRevenue');
    monthlyEl.classList.toggle('is-bad', r.monthlyRevenue <= 0);

    if (r.monthlyRevenue <= 0) {
      setText('monthlySentence', 'At these numbers a send earns nothing, so there is no list value to show.');
    } else {
      setText('monthlySentence', 'About ' + moneyFine(r.perSubscriberYear) + ' per subscriber a year, from ' +
        LIST.formatNumber(r.ordersPerSend, 1) + ' orders a send at ' +
        LIST.formatNumber(r.input.conversionRate * 100, 1) + '% of clicks.');
    }

    /* funnel */
    setText('nDelivered', LIST.formatNumber(r.deliveredPerSend));
    setText('nOpened', LIST.formatNumber(r.opensPerSend));
    setText('nClicked', LIST.formatNumber(r.clicksPerSend, 1));
    setText('nOrdered', LIST.formatNumber(r.ordersPerSend, 2));

    var base = r.deliveredPerSend > 0 ? r.deliveredPerSend : 1;
    function barWidth(value) {
      if (value <= 0) return 0;
      return Math.max(3, Math.min(100, (value / base) * 100));
    }
    $('barDelivered').style.width = barWidth(r.deliveredPerSend) + '%';
    $('barOpened').style.width = barWidth(r.opensPerSend) + '%';
    $('barClicked').style.width = barWidth(r.clicksPerSend) + '%';
    $('barOrdered').style.width = barWidth(r.ordersPerSend) + '%';

    if (r.clickToOpen !== null && isFinite(r.clickToOpen)) {
      setText('ctorLine', 'Click-to-open: ' + LIST.formatNumber(r.clickToOpen * 100, 1) +
        '% of the people who opened also clicked. That is the part the subject line and the first screen control.');
    } else {
      setText('ctorLine', 'Add an open rate to see the click-to-open ratio.');
    }

    /* KPIs */
    setText('listValue', money(r.listValue));
    setText('listValueNote', 'at ' + LIST.formatNumber(r.input.lifetimeMonths) + ' months of retention');
    setText('perSubMonth', moneyFine(r.perSubscriberMonth));
    setText('perSubYear', moneyFine(r.perSubscriberYear));
    setText('revPerSend', money(r.revenuePerSend));
    setText('ordersLine', LIST.formatNumber(r.ordersPerSend, 2) + ' orders · ' +
      moneyFine(r.revenuePerThousand) + ' per 1,000 subscribers');
    setText('roiMultiple', r.roiMultiple === null ? '—' : LIST.formatNumber(r.roiMultiple, 1) + '×');
    setText('costPerSubNote', r.costPerSubscriberMonth === null
      ? 'per month'
      : moneyFine(r.costPerSubscriberMonth) + ' per subscriber per month');

    /* month */
    setText('revenueOut', money(r.monthlyRevenue));
    setText('annualRevenueOut', money(r.annualRevenue));
    setText('costOut', '−' + money(r.monthlyCost));
    setText('netOut', money(r.netMonthly));
    setText('annualNetOut', money(r.annualNet));

    var be = r.breakEvenOrdersPerSend;
    if (be === null || !isFinite(be)) {
      setText('breakEvenLine', 'Enter a sends-per-month figure above zero to see the break-even order count.');
    } else if (r.coverage !== null && isFinite(r.coverage)) {
      setText('breakEvenLine', 'Break-even is ' + LIST.formatNumber(be, 2) +
        ' orders a send; you are at ' + LIST.formatNumber(r.ordersPerSend, 2) +
        ' — ' + LIST.formatNumber(r.coverage, 1) + '× the plan cost, before list growth.' +
        (r.breakEvenSubscribers && isFinite(r.breakEvenSubscribers)
          ? ' The plan pays for itself from about ' + LIST.formatNumber(r.breakEvenSubscribers) + ' subscribers at these rates.'
          : ''));
    } else {
      setText('breakEvenLine', 'Break-even is ' + LIST.formatNumber(be, 2) + ' orders a send.');
    }

    /* scenarios */
    var body = $('scenarioBody');
    body.innerHTML = '';
    r.scenarios.forEach(function (s, index) {
      var tr = document.createElement('tr');
      var th = document.createElement('th');
      th.scope = 'row';
      th.textContent = s.label;
      var tdRev = document.createElement('td');
      tdRev.textContent = money(s.monthlyRevenue);
      if (s.monthlyRevenue <= 0) tdRev.className = 'is-bad';
      var tdVal = document.createElement('td');
      tdVal.textContent = money(s.listValue);
      tr.appendChild(th);
      tr.appendChild(tdRev);
      tr.appendChild(tdVal);
      if (index === 1) tr.setAttribute('aria-current', 'true');
      body.appendChild(tr);
    });

    /* warnings */
    var warnBox = $('warnings');
    var warnList = $('warningList');
    warnList.innerHTML = '';
    if (r.warnings.length) {
      r.warnings.forEach(function (w) {
        var li = document.createElement('li');
        li.textContent = w.text;
        warnList.appendChild(li);
      });
      warnBox.hidden = false;
    } else {
      warnBox.hidden = true;
    }

    syncMoneySymbols(cur);
    setText('mRevenue', money(r.monthlyRevenue));
    syncUrl();
  }

  /* ---------- subject rendering ---------- */

  function renderSubject() {
    var subject = $('subjectInput').value;
    var preview = $('previewInput').value;
    var a = SUBJ.analyze(subject, preview);

    /* counter */
    var countText = a.length + ' characters';
    if (a.length > SUBJ.DESKTOP_CUT) countText += ' — past the desktop cut';
    else if (a.length > SUBJ.SAFE_MAX) countText += ' — past the phone cut';
    else if (a.length >= 30) countText += ' — inside the 30–50 sweet spot';
    else if (a.length > 0) countText += ' — shorter than 30';
    setText('subjCount', countText);
    var countEl = $('subjCount');
    countEl.classList.remove('is-good', 'is-warn', 'is-bad');
    if (a.length === 0 || a.length > SUBJ.DESKTOP_CUT) countEl.classList.add('is-bad');
    else if (a.length > SUBJ.SAFE_MAX) countEl.classList.add('is-warn');
    else if (a.length >= 30) countEl.classList.add('is-good');

    var cutHint;
    if (a.phone.truncated && a.desktop.truncated) {
      cutHint = 'Phone hides the last ' + a.phone.hidden + ' characters · desktop hides ' + a.desktop.hidden;
    } else if (a.phone.truncated) {
      cutHint = 'Phone hides the last ' + a.phone.hidden + ' characters · desktop shows it in full';
    } else if (a.length === 0) {
      cutHint = 'Nothing to measure yet';
    } else {
      cutHint = 'Fits phone and desktop in full';
    }
    setText('subjCutHint', cutHint);

    /* inbox previews */
    function paint(prefix, stage, snippetLimit) {
      var el = $(prefix + 'Subject');
      if (!a.subject.trim()) {
        el.innerHTML = '<span class="cut">(no subject)</span>';
      } else if (stage.truncated) {
        el.innerHTML = esc(stage.text) + '<span class="cut">…</span>';
      } else {
        el.textContent = stage.text;
      }
      var snippet = a.preview.trim();
      var snippetText;
      if (!snippet) {
        snippetText = 'Preview text is empty — the inbox shows the first line of the email.';
      } else {
        var t = SUBJ.truncate(snippet, snippetLimit);
        snippetText = t.cut ? t.text + '…' : t.text;
      }
      setText(prefix + 'Snippet', snippetText);
      setText(prefix + 'Count', stage.truncated
        ? stage.cut + ' of ' + a.length + ' chars'
        : 'shows in full');
    }
    paint('phone', a.phone, 58);
    paint('desktop', a.desktop, 108);

    /* rewrite */
    var box = $('rewriteBox');
    var safe = a.phoneSafe;
    box.classList.toggle('is-clean', !safe);
    if (safe) {
      setText('rewriteText', safe.text);
      $('useRewriteBtn').textContent = safe.cut ? 'Use phone-safe line (' + safe.length + ' chars)' : 'Use tightened line';
    } else {
      setText('rewriteText', 'Already fits a phone inbox and has no repeated punctuation to trim.');
    }

    /* score */
    var scoreEl = $('subjScore');
    scoreEl.innerHTML = String(a.score) + '<span>/100</span>';
    ['is-good', 'is-warn', 'is-bad'].forEach(function (c) { scoreEl.classList.remove(c); });
    scoreEl.classList.add(GRADE_CLASS[a.grade.key]);

    setText('gradeLabel', a.grade.label);
    setText('gradeNote', a.grade.note);

    var fill = $('scoreFill');
    fill.style.width = Math.max(2, a.score) + '%';
    ['is-good', 'is-warn', 'is-bad'].forEach(function (c) { fill.classList.remove(c); });
    fill.classList.add(GRADE_CLASS[a.grade.key]);

    /* issues */
    var list = $('issueList');
    list.innerHTML = '';
    if (!a.issues.length) {
      var empty = document.createElement('li');
      empty.className = 'issue-empty';
      empty.textContent = 'Nothing blocking. Send it and watch the first hour of opens.';
      list.appendChild(empty);
    } else {
      a.issues.forEach(function (issue) {
        var li = document.createElement('li');
        li.className = 'sev-' + issue.severity;
        var head = document.createElement('p');
        head.className = 'issue-title';
        var tag = document.createElement('span');
        tag.className = 'sev-tag';
        tag.textContent = issue.severity;
        var title = document.createElement('span');
        title.textContent = issue.title;
        head.appendChild(tag);
        head.appendChild(title);
        var detail = document.createElement('p');
        detail.className = 'issue-detail';
        detail.textContent = issue.detail;
        var fix = document.createElement('p');
        fix.className = 'issue-fix';
        fix.textContent = issue.fix;
        li.appendChild(head);
        li.appendChild(detail);
        li.appendChild(fix);
        list.appendChild(li);
      });
    }

    /* positives */
    var pos = $('positiveList');
    pos.innerHTML = '';
    if (!a.positives.length) {
      var none = document.createElement('li');
      none.className = 'none';
      none.textContent = 'Nothing yet — fix the list above and the positives follow.';
      pos.appendChild(none);
    } else {
      a.positives.slice(0, 5).forEach(function (p) {
        var li = document.createElement('li');
        li.textContent = p;
        pos.appendChild(li);
      });
    }

    setText('mScore', a.score + '/100');
    syncUrl();
    return a;
  }

  /* ---------- URL state ---------- */

  function syncUrl() {
    if (!history.replaceState) return;
    var params = new URLSearchParams();
    var state = readForm();
    Object.keys(URL_KEYS).forEach(function (id) {
      var v = state[id];
      if (v !== '' && v !== null && v !== undefined && String(v) !== String(LIST.DEFAULTS[id])) {
        params.set(URL_KEYS[id], String(v));
      }
    });
    if ((state.currency || 'USD') !== LIST.DEFAULTS.currency) params.set('cur', state.currency);

    var subject = $('subjectInput').value;
    var preview = $('previewInput').value;
    if (subject.trim() && subject !== SUBJ.DEFAULTS.subject) params.set(SUBJECT_KEYS.subject, subject.slice(0, 160));
    if (preview.trim() && preview !== SUBJ.DEFAULTS.preview) params.set(SUBJECT_KEYS.preview, preview.slice(0, 160));

    var query = params.toString();
    var next = location.pathname + (query ? '?' + query : '');
    if (next !== location.pathname + location.search) history.replaceState(null, '', next);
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
    if (cur && LIST.CURRENCY_META[cur]) state.currency = cur;
    writeForm(state);

    var q = params.get(SUBJECT_KEYS.subject);
    var t = params.get(SUBJECT_KEYS.preview);
    if (q) $('subjectInput').value = q;
    if (t) $('previewInput').value = t;
    return true;
  }

  /* ---------- events ---------- */

  FIELD_IDS.forEach(function (id) {
    var el = $(id);
    if (!el) return;
    el.addEventListener('input', renderValue);
    el.addEventListener('change', renderValue);
  });
  $('currency').addEventListener('change', renderValue);

  form.addEventListener('submit', function (e) {
    e.preventDefault();
    renderValue();
    status.textContent = 'Result updated.';
    window.setTimeout(function () { status.textContent = ''; }, 2400);
  });

  $('resetBtn').addEventListener('click', function () {
    FIELD_IDS.forEach(function (id) { $(id).value = LIST.DEFAULTS[id]; });
    $('currency').value = LIST.DEFAULTS.currency;
    $('subjectInput').value = SUBJ.DEFAULTS.subject;
    $('previewInput').value = SUBJ.DEFAULTS.preview;
    if (history.replaceState) history.replaceState(null, '', location.pathname);
    renderValue();
    renderSubject();
    status.textContent = 'Reset to the example numbers.';
  });

  $('printBtn').addEventListener('click', function () { window.print(); });

  $('copyLinkBtn').addEventListener('click', function () {
    function done() { status.textContent = 'Link copied — it carries your inputs and subject line, nothing else.'; }
    function fail() { status.textContent = 'Copy failed. The address bar already holds the shareable URL.'; }
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(location.href).then(done, fail);
    } else {
      fail();
    }
  });

  ['subjectInput', 'previewInput'].forEach(function (id) {
    $(id).addEventListener('input', renderSubject);
  });

  $('useRewriteBtn').addEventListener('click', function () {
    var a = SUBJ.analyze($('subjectInput').value, $('previewInput').value);
    if (!a.phoneSafe) return;
    $('subjectInput').value = a.phoneSafe.text;
    renderSubject();
    $('subjectInput').focus();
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
  renderValue();
  renderSubject();

  window.OPS_UI = {
    renderValue: renderValue,
    renderSubject: renderSubject,
    readForm: readForm,
    loadFromUrl: loadFromUrl
  };
}());
