/*! NumberGauge — Email marketing cost calculator (Mailchimp vs AWeber vs Brevo vs Kit) · UI wiring */
(function () {
  'use strict';

  var NG = window.NGEM;
  if (!NG) return;

  var $ = function (id) { return document.getElementById(id); };

  var NUMBER_IDS = ['subscribers', 'sendsPerMonth'];
  var URL_KEYS = { subscribers: 'n', sendsPerMonth: 'e' };
  var ENUM_KEYS = { billing: 'b' };
  var ENUMS = { billing: ['annual', 'monthly'] };

  var form = $('calcForm');
  var status = $('formStatus');

  function checkedValue(name) {
    var el = document.querySelector('input[name="' + name + '"]:checked');
    return el ? el.value : '';
  }

  function readForm() {
    var state = { billing: checkedValue('billing') };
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

  function fmtSends(v) {
    return NG.formatNumber(v, Math.abs(v - Math.round(v)) < 1e-9 ? 0 : 1);
  }

  function planOf(r, key) {
    for (var i = 0; i < r.plans.length; i++) if (r.plans[i].key === key) return r.plans[i];
    return null;
  }

  function coverageText(plans, sends) {
    var capped = plans.filter(function (p) { return p.sendsCap !== null; });
    if (!capped.length) return '';
    var fits = capped.filter(function (p) { return p.coversSends; });
    if (fits.length === capped.length) return 'your ' + fmtSends(sends) + ' a month fits';
    if (!fits.length) return 'your ' + fmtSends(sends) + ' a month exceeds their send cap';
    return 'your ' + fmtSends(sends) + ' a month fits ' + fits.map(function (p) { return p.plan; }).join(' and ') + ' only';
  }

  function breakdownRows(r) {
    var m = r.input;
    var rows = [];
    var subs = NG.formatNumber(m.subscribers);
    var sends = fmtSends(m.sendsPerMonth);

    // Mailchimp
    var mcE = planOf(r, 'mailchimp-essentials');
    var mcS = planOf(r, 'mailchimp-standard');
    if (mcE && mcS) {
      var mcText;
      if (mcE.custom && mcS.custom) {
        mcText = subs + ' subscribers is above 50,000 contacts — Mailchimp prices this through sales.';
      } else {
        mcText = subs + ' subscribers → ' + mcE.planLabel + ': Essentials ' + money(mcE.monthly) + '/mo (' + money(mcE.annual) + '/yr), Standard ' + money(mcS.monthly) + '/mo (' + money(mcS.annual) + '/yr). Sends included: 10× contacts (Essentials), 12× (Standard) — ' + coverageText([mcE, mcS], m.sendsPerMonth) + '.';
      }
      rows.push({ name: 'Mailchimp', text: mcText });
    }

    // AWeber
    var awL = planOf(r, 'aweber-lite');
    var awP = planOf(r, 'aweber-plus');
    if (awL && awP) {
      var awText;
      if (awL.custom && awP.custom) {
        awText = subs + ' subscribers is above the 50,000 AWeber prices shown here — request a quote.';
      } else {
        awText = subs + ' subscribers → ' + awL.planLabel + ': Lite ' + money(awL.monthly) + '/mo (' + money(awL.annual) + '/yr), Plus ' + money(awP.monthly) + '/mo (' + money(awP.annual) + '/yr). Sends included: 10× subscribers (Lite), 12× (Plus) — ' + coverageText([awL, awP], m.sendsPerMonth) + '.';
      }
      rows.push({ name: 'AWeber', text: awText });
    }

    // Brevo
    var br = planOf(r, 'brevo-starter');
    if (br) {
      var emails = NG.formatNumber(r.usage.emailsPerMonth);
      var brText = subs + ' subscribers × ' + sends + ' = ' + emails + ' emails a month → ' +
        (br.custom
          ? 'Brevo Starter: custom quote (published to 100,000 emails a month).'
          : 'Starter ' + NG.formatNumber(br.emailsTier) + '-email tier: ' + money(br.monthly) + '/mo or ' + money(br.annual) + '/yr; ' + NG.formatNumber(br.contactsAllowed) + ' contacts allowed.');
      rows.push({ name: 'Brevo', text: brText });
    }

    // Kit
    var kit = planOf(r, 'kit-creator');
    if (kit) {
      var kitText = kit.custom
        ? subs + ' subscribers is above the 55,000 Kit prices shown here — request a quote.'
        : subs + ' subscribers → Creator ' + kit.planLabel + ' tier: ' + money(kit.monthly) + '/mo or ' + money(kit.annual) + '/yr. Unlimited email sends.';
      rows.push({ name: 'Kit', text: kitText });
    }

    return rows;
  }

  function render() {
    var state = readForm();
    var r = NG.compute(state);
    var m = r.input;
    var cheapest = r.cheapest;
    var anchor = r.anchor;

    /* headline */
    var big = $('resultBig');
    if (!r.hasVolume || !cheapest) {
      big.textContent = '—';
      big.classList.remove('is-bad');
      setText('resultSub', 'Enter your list size to see the cheapest plan.');
    } else if (cheapest.custom) {
      big.textContent = 'Custom';
      big.classList.remove('is-bad');
      setText('resultSub', cheapest.name + ' — ' + cheapest.planLabel);
    } else {
      big.textContent = money(cheapest.monthly) + '/mo';
      big.classList.remove('is-bad');
      var sub = cheapest.name + ' · ' + cheapest.planLabel + ' — ' + money(cheapest.annual) + ' a year';
      if (cheapest.key !== 'mailchimp-standard' && cheapest.savingsVsAnchor !== null && cheapest.savingsVsAnchor > 0) {
        sub += ', ' + money(cheapest.savingsVsAnchor) + ' less than Mailchimp Standard';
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
      if (cheapest.key === 'mailchimp-standard' || cheapest.savingsVsAnchor === null) {
        setText('saveValue', '—');
        setText('saveNote', cheapest.key === 'mailchimp-standard'
          ? 'Mailchimp Standard is the comparison anchor'
          : (!anchor || anchor.annual === null
            ? 'No published Mailchimp Standard price at this list size'
            : 'Mailchimp Standard does not cover this send volume'));
        $('saveValue').classList.remove('is-bad');
      } else {
        var save = cheapest.savingsVsAnchor;
        setText('saveValue', money(save) + '/yr');
        setText('saveNote', anchor.annual > 0 && save > 0 && cheapest.savingsPct !== null
          ? NG.formatPercent(cheapest.savingsPct, 0) + ' of Mailchimp Standard\u2019s annual bill'
          : 'same as Mailchimp Standard');
        $('saveValue').classList.toggle('is-bad', save < 0);
      }
      setText('mcValue', anchor && anchor.annual !== null ? money(anchor.annual) : 'Custom');
      setText('mcNote', anchor ? (anchor.custom ? anchor.planLabel : anchor.planLabel + (anchor.coversSends ? '' : ' · over send cap')) : '—');
      setText('volumeValue', NG.formatNumber(r.usage.emailsPerMonth) + ' emails');
      setText('volumeNote', NG.formatNumber(m.subscribers) + ' subscribers × ' + fmtSends(m.sendsPerMonth) + (m.sendsPerMonth === 1 ? ' send' : ' sends') + ' a month');
    } else {
      setText('cheapestValue', '—');
      setText('cheapestNote', '—');
      setText('saveValue', '—');
      setText('saveNote', '—');
      setText('mcValue', '—');
      setText('mcNote', '—');
      setText('volumeValue', '—');
      setText('volumeNote', '—');
      $('saveValue').classList.remove('is-bad');
    }

    /* comparison table (6 plans) */
    var body = $('compareBody');
    body.innerHTML = '';
    r.plans.forEach(function (p) {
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
      plan.textContent = p.custom ? 'Custom (contact sales)' : (p.planLabel + (p.coversSends ? '' : ' · over send cap'));
      th.appendChild(name);
      th.appendChild(plan);

      var tdM = document.createElement('td');
      tdM.textContent = p.monthly === null ? '—' : money(p.monthly);
      var tdY = document.createElement('td');
      tdY.textContent = p.annual === null ? '—' : money(p.annual);
      var tdS = document.createElement('td');
      if (p.key === 'mailchimp-standard' || p.savingsVsAnchor === null) {
        tdS.textContent = '—';
      } else if (p.savingsVsAnchor > 0.005) {
        tdS.textContent = '−' + money(p.savingsVsAnchor);
        tdS.classList.add('is-save');
        if (p.savingsPct !== null) {
          var pct = document.createElement('span');
          pct.className = 'ct-pct';
          pct.textContent = ' (' + NG.formatPercent(p.savingsPct, 0) + ')';
          tdS.appendChild(pct);
        }
      } else if (p.savingsVsAnchor < -0.005) {
        tdS.textContent = '+' + money(-p.savingsVsAnchor);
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
      m.billing === 'annual'
        ? 'Billed annually (yearly total ÷ 12 shown as the monthly figure). Mailchimp has no online annual price for Essentials or Standard — its annual column is 12 × monthly. Prices are USD list prices checked 20 December 2026; taxes and add-ons are excluded.'
        : 'Billed monthly (the annual column is 12 × the monthly price). Prices are USD list prices checked 20 December 2026; taxes and add-ons are excluded.');

    /* how each vendor prices the same list */
    var list = $('breakdownList');
    list.innerHTML = '';
    breakdownRows(r).forEach(function (row) {
      var li = document.createElement('li');
      var span = document.createElement('span');
      var b = document.createElement('b');
      b.textContent = row.name;
      span.appendChild(b);
      span.appendChild(document.createTextNode(' — ' + row.text));
      li.appendChild(span);
      list.appendChild(li);
    });

    /* warnings */
    var warnBox = $('warnings');
    var warnList = $('warningList');
    warnList.innerHTML = '';
    if (r.warnings.length) {
      r.warnings.forEach(function (w) {
        var li = document.createElement('li');
        li.textContent = w;
        warnList.appendChild(li);
      });
      warnBox.hidden = false;
    } else {
      warnBox.hidden = true;
    }

    /* sensitivity table */
    var sbody = $('scenarioBody');
    sbody.innerHTML = '';
    r.scenarios.forEach(function (sc) {
      var tr = document.createElement('tr');
      var th = document.createElement('th');
      th.scope = 'row';
      th.textContent = sc.label;
      tr.appendChild(th);
      sc.vendors.forEach(function (vend) {
        var td = document.createElement('td');
        td.textContent = vend.annual === null ? '—' : money(vend.annual);
        if (vend.cheapest) td.classList.add('is-best');
        tr.appendChild(td);
      });
      sbody.appendChild(tr);
    });
    setText('scenarioNote',
      'Annual cost of each vendor’s cheapest eligible plan at half, once, twice and five times the subscribers entered, with the same sends and billing cycle. The lowest price in each row is marked.');

    /* mobile summary */
    if (r.hasVolume && cheapest) {
      setText('mCheapest', cheapest.name);
      setText('mCost', money(cheapest.monthly) + '/mo');
      var msave = (cheapest.key !== 'mailchimp-standard') ? cheapest.savingsVsAnchor : null;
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

  ['billing'].forEach(function (name) {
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

  window.NGEM_UI = { render: render, readForm: readForm, loadFromUrl: loadFromUrl };
}());
