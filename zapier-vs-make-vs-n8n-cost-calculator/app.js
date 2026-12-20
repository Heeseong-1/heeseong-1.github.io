/*! NumberGauge — Zapier vs Make vs n8n vs Pabbly Connect cost calculator · UI wiring */
(function () {
  'use strict';

  var NG = window.NGZC;
  if (!NG) return;

  var $ = function (id) { return document.getElementById(id); };

  var NUMBER_IDS = ['runs', 'steps', 'workflows', 'retryPct'];

  // Short query keys keep share links readable.
  var URL_KEYS = { runs: 'r', steps: 's', workflows: 'w', retryPct: 't' };
  var ENUM_KEYS = { billing: 'b', useFree: 'f' };
  var ENUMS = {
    billing: ['annual', 'monthly'],
    useFree: ['true', 'false']
  };

  var form = $('calcForm');
  var status = $('formStatus');

  function checkedValue(name) {
    var el = document.querySelector('input[name="' + name + '"]:checked');
    return el ? el.value : '';
  }

  function readForm() {
    var state = {
      billing: checkedValue('billing'),
      useFree: checkedValue('useFree') === 'true'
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
      var want = String(state[name]);
      var radios = document.querySelectorAll('input[name="' + name + '"]');
      for (var i = 0; i < radios.length; i++) radios[i].checked = radios[i].value === want;
    });
    NUMBER_IDS.forEach(function (id) {
      if (state[id] !== undefined && state[id] !== null && state[id] !== '') $(id).value = state[id];
    });
  }

  function setText(id, text) {
    var el = $(id);
    if (el) el.textContent = text;
  }

  function money(v) { return NG.formatMoney(v); }

  function annualOrDash(p) {
    return p.annual === null ? '—' : money(p.annual);
  }

  function monthlyOrDash(p) {
    return p.monthly === null ? '—' : money(p.monthly);
  }

  function render() {
    var state = readForm();
    var r = NG.compute(state);
    var m = r.input;
    var cheapest = r.cheapest || r.cheapestAny;

    /* headline */
    var big = $('resultBig');
    if (!r.hasVolume || !cheapest) {
      big.textContent = '—';
      big.classList.remove('is-bad');
      setText('resultSub', 'Enter the workflow runs you do in a month to see the cheapest platform.');
    } else if (cheapest.custom) {
      big.textContent = 'Custom';
      big.classList.remove('is-bad');
      setText('resultSub', cheapest.name + ' — ' + cheapest.planLabel);
    } else {
      big.textContent = money(cheapest.monthly) + '/mo';
      big.classList.remove('is-bad');
      var sub = cheapest.name + ' · ' + cheapest.planLabel + ' — ' + money(cheapest.annual) + ' a year';
      if (cheapest.key !== 'zapier' && r.zapier.annual !== null && cheapest.annual !== null) {
        var diff = r.zapier.annual - cheapest.annual;
        if (diff > 0) sub += ', ' + money(diff) + ' less than Zapier';
      }
      setText('resultSub', sub + '.');
    }

    var v = r.verdict;
    $('verdictPill').className = 'verdict verdict--' + v.key;
    setText('verdictLabel', v.label);
    setText('verdictText', v.text);

    /* KPIs */
    if (r.hasVolume && cheapest) {
      setText('cheapestValue', cheapest.name);
      setText('cheapestNote', cheapest.planLabel);
      if (cheapest.key === 'zapier' || r.zapier.annual === null || cheapest.annual === null) {
        setText('saveValue', '—');
        setText('saveNote', cheapest.key === 'zapier' ? 'Zapier is already the cheapest' : 'No published Zapier price at this volume');
      } else {
        var save = r.zapier.annual - cheapest.annual;
        setText('saveValue', (save > 0 ? money(save) : money(save)) + '/yr');
        setText('saveNote', r.zapier.annual > 0 && save > 0
          ? NG.formatPercent(save / r.zapier.annual, 0) + ' of Zapier\'s annual bill'
          : 'same as Zapier');
        $('saveValue').classList.toggle('is-bad', save < 0);
      }
      setText('zapierValue', r.zapier.annual === null ? 'Custom' : money(r.zapier.annual));
      setText('zapierNote', r.zapier.planLabel);
      setText('volumeValue', NG.formatNumber(cheapest.units) + ' ' + cheapest.unitLabel);
      setText('volumeNote', 'billed by ' + cheapest.name + ' at this workload');
    } else {
      setText('cheapestValue', '—');
      setText('cheapestNote', '—');
      setText('saveValue', '—');
      setText('saveNote', '—');
      setText('zapierValue', '—');
      setText('zapierNote', '—');
      setText('volumeValue', '—');
      setText('volumeNote', '—');
    }

    /* comparison table */
    var body = $('compareBody');
    body.innerHTML = '';
    r.platforms.forEach(function (p) {
      var tr = document.createElement('tr');
      if (p.cheapest) tr.className = 'is-best';

      var th = document.createElement('th');
      th.scope = 'row';
      var name = document.createElement('span');
      name.className = 'ct-name';
      name.textContent = p.name;
      if (p.cheapest) {
        var badge = document.createElement('span');
        badge.className = 'ct-badge';
        badge.textContent = 'Cheapest';
        name.appendChild(badge);
      }
      var plan = document.createElement('span');
      plan.className = 'ct-plan';
      plan.textContent = p.planLabel;
      th.appendChild(name);
      th.appendChild(plan);

      var tdM = document.createElement('td');
      tdM.textContent = monthlyOrDash(p);
      var tdY = document.createElement('td');
      tdY.textContent = annualOrDash(p);
      var tdS = document.createElement('td');
      if (p.key === 'zapier') {
        tdS.textContent = '—';
      } else if (p.savingsVsZapier === null) {
        tdS.textContent = '—';
      } else if (p.savingsVsZapier > 0.005) {
        tdS.textContent = '−' + money(p.savingsVsZapier);
        tdS.classList.add('is-save');
        if (p.savingsPct !== null) {
          var pct = document.createElement('span');
          pct.className = 'ct-pct';
          pct.textContent = ' (' + NG.formatPercent(p.savingsPct, 0) + ')';
          tdS.appendChild(pct);
        }
      } else if (p.savingsVsZapier < -0.005) {
        tdS.textContent = '+' + money(-p.savingsVsZapier);
        tdS.classList.add('is-bad');
      } else {
        tdS.textContent = '$0';
      }

      tr.appendChild(th);
      tr.appendChild(tdM);
      tr.appendChild(tdY);
      tr.appendChild(tdS);
      body.appendChild(tr);
    });
    setText('compareNote',
      'Billed ' + (m.billing === 'annual' ? 'annually (yearly price ÷ 12 shown as the monthly figure)' : 'monthly') +
      '. Prices are USD list prices checked 20 December 2026; taxes and add-ons are excluded.');

    /* how each tool counts the same workload */
    var list = $('breakdownList');
    list.innerHTML = '';
    var u = r.usage;
    var retry = m.retryPct > 0 ? ' × ' + NG.formatNumber(u.uplift, 2) : '';
    var rows = [
      { name: 'Zapier', text: NG.formatNumber(m.runs) + ' runs × ' + NG.formatNumber(m.steps) + ' action steps' + retry + ' = ' + NG.formatNumber(u.zapierTasks) + ' tasks (the trigger is free)' },
      { name: 'Make', text: NG.formatNumber(m.runs) + ' runs × ' + NG.formatNumber(m.steps + 1) + ' modules' + retry + ' = ' + NG.formatNumber(u.makeCredits) + ' credits (the trigger module counts; routers are free)' },
      { name: 'n8n Cloud', text: NG.formatNumber(m.runs) + ' runs' + retry + ' = ' + NG.formatNumber(u.n8nExecutions) + ' executions (any number of steps in a run)' },
      { name: 'Pabbly Connect', text: NG.formatNumber(m.runs) + ' runs × ' + NG.formatNumber(m.steps) + ' action steps' + retry + ' = ' + NG.formatNumber(u.pabblyTasks) + ' tasks (triggers and internal steps are free)' }
    ];
    rows.forEach(function (row) {
      var li = document.createElement('li');
      var span = document.createElement('span');
      span.innerHTML = '<b>' + row.name + '</b> — ';
      span.appendChild(document.createTextNode(row.text));
      li.appendChild(span);
      list.appendChild(li);
    });

    /* sensitivity table */
    var sbody = $('scenarioBody');
    sbody.innerHTML = '';
    r.scenarios.forEach(function (sc) {
      var tr = document.createElement('tr');
      var th = document.createElement('th');
      th.scope = 'row';
      th.textContent = sc.label;
      tr.appendChild(th);
      sc.platforms.forEach(function (p) {
        var td = document.createElement('td');
        td.textContent = p.annual === null ? '—' : money(p.annual);
        if (p.cheapest) td.classList.add('is-best');
        tr.appendChild(td);
      });
      sbody.appendChild(tr);
    });
    setText('scenarioNote',
      'Annual cost of each tool at the same steps, workflows, retry rate and billing cycle, with the runs scaled. ' +
      'The lowest price in each row is marked.');

    /* mobile summary */
    if (r.hasVolume && cheapest) {
      setText('mCheapest', cheapest.name);
      setText('mCost', money(cheapest.monthly) + '/mo');
      var msave = (cheapest.key !== 'zapier' && r.zapier.annual !== null && cheapest.annual !== null) ? r.zapier.annual - cheapest.annual : null;
      setText('mSave', msave !== null && msave > 0 ? money(msave) + '/yr' : '—');
    } else {
      setText('mCheapest', '—');
      setText('mCost', '—');
      setText('mSave', '—');
    }

    syncUrl(state);
  }

  function syncUrl(state) {
    if (!history.replaceState) return;
    var params = new URLSearchParams();
    Object.keys(URL_KEYS).forEach(function (id) {
      var val = state[id];
      if (val === '' || val === null || val === undefined) return;
      if (String(val) !== String(NG.DEFAULTS[id])) params.set(URL_KEYS[id], String(val));
    });
    if (state.billing && state.billing !== NG.DEFAULTS.billing) params.set(ENUM_KEYS.billing, state.billing);
    if (String(state.useFree) !== String(NG.DEFAULTS.useFree)) params.set(ENUM_KEYS.useFree, String(state.useFree));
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
      if (isFinite(Number(raw))) state[id] = Number(raw);
    });
    var b = params.get('b');
    if (b && ENUMS.billing.indexOf(b) >= 0) state.billing = b;
    var f = params.get('f');
    if (f === 'true' || f === 'false') state.useFree = f;
    if (!Object.keys(state).length) return false;
    writeForm(state);
    return true;
  }

  /* events */
  NUMBER_IDS.forEach(function (id) {
    var el = $(id);
    if (!el) return;
    el.addEventListener('input', render);
    el.addEventListener('change', render);
  });

  ['billing', 'useFree'].forEach(function (name) {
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
    var d = NG.DEFAULTS;
    Object.keys(ENUMS).forEach(function (name) {
      var want = String(d[name]);
      document.querySelectorAll('input[name="' + name + '"]').forEach(function (radio) {
        radio.checked = radio.value === want;
      });
    });
    NUMBER_IDS.forEach(function (id) { $(id).value = d[id]; });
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

  /* boot */
  $('themeToggle').setAttribute('aria-pressed', document.documentElement.getAttribute('data-theme') === 'dark' ? 'true' : 'false');

  loadFromUrl();
  render();

  window.NGZC_UI = { render: render, readForm: readForm, loadFromUrl: loadFromUrl };
}());
