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

  /* Shared affiliate result card: lowest priced plan, CTA, disclosure, tier links. */
  function renderAffiliate(r) {
    var box = $('affRecommend');
    if (!box || !window.NGAffiliateUI) return;
    var cardLink = document.querySelector('.affiliate-card a[data-placement="affiliate_card"]');
    if (cardLink) cardLink.setAttribute('data-subscriber-bucket', window.NGAffiliateUI.bucketOf(r.input.subscribers));
    window.NGAffiliateUI.renderResultCard(box, r, {
      pageType: 'email_cost_calculator',
      placement: 'result_card',
      kicker: 'Lowest priced plan at your list size',
      compareHref: '#compare',
      showSecondary: true,
      showTierLinks: true,
      showShare: true
    });
  }

  function rowLinkFor(p, bucket) {
    var ui = window.NGAffiliateUI;
    if (!ui) return null;
    var prov = ui.providerOf(p.vendorKey);
    if (!prov) return null;
    var a = document.createElement('a');
    a.className = 'ct-row-link';
    a.href = prov.url;
    a.target = '_blank';
    a.rel = prov.affiliate ? 'sponsored nofollow noopener' : 'noopener';
    a.setAttribute('data-ng-affiliate', prov.provider || p.vendorKey);
    a.setAttribute('data-provider', prov.provider || p.vendorKey);
    a.setAttribute('data-page-type', 'email_cost_calculator');
    a.setAttribute('data-placement', 'table_row');
    a.setAttribute('data-subscriber-bucket', bucket);
    a.appendChild(document.createTextNode(prov.affiliate ? 'Open ' + prov.name + ' \u2192' : 'See ' + prov.name + ' pricing \u2192'));
    var sr = document.createElement('span');
    sr.className = 'visually-hidden';
    sr.textContent = ' (' + (prov.affiliate ? 'affiliate link' : 'plain link') + ', opens in a new tab)';
    a.appendChild(sr);
    return a;
  }

  function render() {
    var state = readForm();
    var r = NG.compute(state);
    var m = r.input;
    var cheapest = r.cheapest;
    var anchor = r.anchor;
    var bucket = window.NGAffiliateUI ? window.NGAffiliateUI.bucketOf(m.subscribers) : '0';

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
      var rowLink = rowLinkFor(p, bucket);
      if (rowLink) th.appendChild(rowLink);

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

    renderAffiliate(r);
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

  /* ---------- share link + summary PNG (all client-side) ---------- */

  var SUMMARY_FILE = 'numbergauge-email-marketing-cost-summary.png';
  var SC = {
    page: '#f6f7f9', sheet: '#ffffff', border: '#e2e6ea', hairline: '#edf0f2',
    text: '#12161c', textSoft: '#4b5563', textMute: '#6b7480',
    accent: '#0f766e', accentStrong: '#0b5c56', accentSoft: '#e6f4f1', accentText: '#0a514c',
    cardSoft: '#f5f7f9', danger: '#b42318', white: '#ffffff',
    bandFrom: '#0f766e', bandTo: '#0b5c56'
  };
  var SFONT = 'Inter, -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, "Helvetica Neue", Arial, sans-serif';
  var SW = 1200;

  function sFont(weight, size) { return weight + ' ' + size + 'px ' + SFONT; }

  function sRoundRect(ctx, x, y, w, h, r) {
    var rr = Math.min(r, w / 2, h / 2);
    ctx.beginPath();
    ctx.moveTo(x + rr, y);
    ctx.arcTo(x + w, y, x + w, y + h, rr);
    ctx.arcTo(x + w, y + h, x, y + h, rr);
    ctx.arcTo(x, y + h, x, y, rr);
    ctx.arcTo(x, y, x + w, y, rr);
    ctx.closePath();
  }

  function sEllipsize(ctx, text, font, maxW) {
    ctx.font = font;
    var str = String(text);
    if (ctx.measureText(str).width <= maxW) return str;
    var ell = '\u2026';
    var lo = 0, hi = str.length;
    while (lo < hi) {
      var mid = Math.ceil((lo + hi) / 2);
      if (ctx.measureText(str.slice(0, mid).replace(/\s+$/, '') + ell).width <= maxW) lo = mid;
      else hi = mid - 1;
    }
    return str.slice(0, lo).replace(/\s+$/, '') + ell;
  }

  function sWrap(ctx, text, font, maxW, maxLines) {
    ctx.font = font;
    var words = String(text).split(/\s+/).filter(Boolean);
    var lines = [], cur = '';
    words.forEach(function (w) {
      var next = cur ? cur + ' ' + w : w;
      if (!cur || ctx.measureText(next).width <= maxW) cur = next;
      else { lines.push(cur); cur = w; }
    });
    if (cur) lines.push(cur);
    if (maxLines && lines.length > maxLines) {
      var kept = lines.slice(0, maxLines - 1);
      kept.push(sEllipsize(ctx, lines.slice(maxLines - 1).join(' '), font, maxW));
      return kept;
    }
    return lines;
  }

  function sChips(ctx, ops, chips, x0, y, maxW) {
    var font = sFont(600, 18);
    ctx.font = font;
    var padX = 14, h = 42, gap = 9, lineGap = 10;
    var cx = x0, cy = y;
    chips.forEach(function (chip) {
      var w = Math.ceil(ctx.measureText(chip).width) + padX * 2;
      if (cx > x0 && cx + w > x0 + maxW) { cx = x0; cy += h + lineGap; }
      ops.push({ t: 'rr', x: cx, y: cy, w: w, h: h, r: h / 2, fill: SC.accentSoft });
      ops.push({ t: 'text', text: chip, x: cx + padX, y: cy + h / 2 + 1, font: font, color: SC.accentText, align: 'left', baseline: 'middle' });
      cx += w + gap;
    });
    return cy + h;
  }

  function buildSummaryLayout(ctx, r) {
    var W = SW, M = 32, PAD = 56;
    var X0 = M + PAD, X1 = W - M - PAD, CW = X1 - X0;
    var ops = [];
    var y = M + PAD;
    var m = r.input;
    var anchor = r.anchor;
    var ch = r.cheapest;
    var anchorName = anchor ? anchor.name : 'Mailchimp Standard';

    function t(str, x, yy, font, color, align, baseline) {
      ops.push({ t: 'text', text: String(str), x: x, y: yy, font: font, color: color, align: align || 'left', baseline: baseline || 'top' });
    }

    /* header */
    ops.push({ t: 'rr', x: X0, y: y, w: 52, h: 52, r: 14, fill: SC.accent });
    t('N', X0 + 26, y + 27, sFont(800, 30), SC.white, 'center', 'middle');
    t('NumberGauge', X0 + 68, y + 11, sFont(800, 28), SC.text);
    t('Free calculator · no sign-up', X1, y + 16, sFont(500, 19), SC.textMute, 'right');
    y += 52 + 40;

    /* title */
    t('EMAIL MARKETING COST SUMMARY', X0, y, sFont(700, 17), SC.accentText);
    y += 22 + 10;
    var titleFont = sFont(780, 42);
    var titleLines = sWrap(ctx, 'Mailchimp vs AWeber vs Brevo vs Kit', titleFont, CW, 2);
    titleLines.forEach(function (ln, i) { t(ln, X0, y + i * 50, titleFont, SC.text); });
    y += titleLines.length * 50 + 8;
    var subFont = sFont(450, 21);
    var subLines = sWrap(ctx, 'What this list costs across six plans — and what leaving Mailchimp Standard would save a year.', subFont, CW, 2);
    subLines.forEach(function (ln, i) { t(ln, X0, y + i * 29, subFont, SC.textSoft); });
    y += subLines.length * 29 + 26;

    /* scenario chips */
    var sendsLabel = fmtSends(m.sendsPerMonth) + (m.sendsPerMonth === 1 ? ' send per subscriber' : ' sends per subscriber');
    var chips = [
      NG.formatNumber(m.subscribers) + (m.subscribers === 1 ? ' subscriber' : ' subscribers'),
      sendsLabel,
      NG.formatNumber(r.usage.emailsPerMonth) + ' emails / month',
      m.billing === 'annual' ? 'Annual billing' : 'Monthly billing'
    ];
    y = sChips(ctx, ops, chips, X0, y, CW) + 30;

    /* current tool vs recommended tool */
    var cardGap = 24;
    var cardW = (CW - cardGap) / 2;
    var cardInner = 28;

    function cardContent(x, info) {
      var list = [];
      var tx = x + cardInner;
      var tw = cardW - cardInner * 2;
      var cy = cardInner;
      function ct(str, xx, yy, font, color, align, baseline) {
        list.push({ t: 'text', text: String(str), x: xx, y: yy, font: font, color: color, align: align || 'left', baseline: baseline || 'top' });
      }
      ct(info.overline, tx, cy, sFont(700, 15), info.overlineColor || SC.textMute);
      cy += 18 + 10;
      var nameFont = sFont(800, 30);
      ct(sEllipsize(ctx, info.name, nameFont, tw), tx, cy, nameFont, SC.text);
      cy += 36 + 4;
      var planFont = sFont(500, 18);
      var planLines = sWrap(ctx, info.plan || '—', planFont, tw, 2);
      planLines.forEach(function (ln, i) { ct(ln, tx, cy + i * 24, planFont, SC.textSoft); });
      cy += planLines.length * 24 + 18;
      if (info.monthly === null || info.monthly === undefined) {
        ct('Custom quote', tx, cy, sFont(800, 40), info.bigColor || SC.text);
        cy += 46 + 8;
      } else {
        ct(money(info.monthly) + '/mo', tx, cy, sFont(800, 52), info.bigColor || SC.text);
        cy += 60 + 4;
      }
      ct(info.annual === null || info.annual === undefined ? 'Contact sales for a quote' : money(info.annual) + ' a year', tx, cy, sFont(600, 22), SC.textSoft);
      cy += 28;
      return { ops: list, h: cy + cardInner };
    }

    var sameAsCurrent = ch.key === 'mailchimp-standard';
    var anchorPlan = anchor
      ? (anchor.planLabel + (anchor.coversSends ? '' : ' · over send cap'))
      : '—';
    var leftOps = cardContent(X0, {
      overline: 'CURRENT TOOL',
      name: anchorName,
      plan: anchorPlan,
      monthly: anchor ? anchor.monthly : null,
      annual: anchor ? anchor.annual : null
    });
    var rightOps = cardContent(X0 + cardW + cardGap, {
      overline: sameAsCurrent ? 'CHEAPEST · ALREADY YOUR TOOL' : 'RECOMMENDED · CHEAPEST',
      overlineColor: SC.accentText,
      name: ch.name,
      plan: ch.planLabel + (ch.coversSends ? '' : ' · over send cap'),
      monthly: ch.monthly,
      annual: ch.annual,
      bigColor: SC.accentStrong
    });
    var cardH = Math.max(leftOps.h, rightOps.h);
    ops.push({ t: 'rr', x: X0, y: y, w: cardW, h: cardH, r: 22, fill: SC.cardSoft, stroke: SC.border, sw: 1 });
    ops.push({ t: 'rr', x: X0 + cardW + cardGap, y: y, w: cardW, h: cardH, r: 22, fill: SC.accentSoft, stroke: 'rgba(15, 118, 110, 0.5)', sw: 2 });
    leftOps.ops.forEach(function (o) { o.y += y; ops.push(o); });
    rightOps.ops.forEach(function (o) { o.y += y; ops.push(o); });
    y += cardH + 22;

    /* annual savings band */
    var bandH = 158;
    ops.push({ t: 'grad', x: X0, y: y, w: CW, h: bandH, r: 22, from: SC.bandFrom, to: SC.bandTo });
    var bx = X0 + 36;
    var rx = X1 - 36;
    var anchorEligible = !!(anchor && anchor.annual !== null && anchor.coversSends);
    var savingsKnown = sameAsCurrent || (anchorEligible && ch.annual !== null);
    var saving = savingsKnown ? (sameAsCurrent ? 0 : anchor.annual - ch.annual) : null;
    if (savingsKnown && saving < 0) saving = 0;
    t(savingsKnown ? 'ANNUAL SAVINGS vs MAILCHIMP STANDARD' : 'RECOMMENDED · ANNUAL COST', bx, y + 24, sFont(700, 16), 'rgba(255,255,255,0.8)');
    var bigBandFont = sFont(800, 62);
    var bigAmt = savingsKnown ? money(saving) : money(ch.annual);
    t(bigAmt, bx, y + 52, bigBandFont, SC.white);
    ctx.font = bigBandFont;
    var amtW = ctx.measureText(bigAmt).width;
    t(' a year', bx + amtW + 8, y + 52 + 36, sFont(600, 24), 'rgba(255,255,255,0.85)');
    if (savingsKnown) {
      var pct = (anchor && anchor.annual > 0) ? saving / anchor.annual : 0;
      t(NG.formatPercent(pct, 0), rx, y + 52, bigBandFont, SC.white, 'right');
      var note;
      if (saving > 0.005) note = 'less than ' + anchorName + '\u2019s ' + money(anchor.annual) + ' a year';
      else if (sameAsCurrent) note = anchorName + ' is already the cheapest';
      else note = 'the same annual cost as ' + anchorName;
      t(note, rx, y + 118, sFont(500, 19), 'rgba(255,255,255,0.85)', 'right');
    } else {
      var why = (!anchor || anchor.annual === null)
        ? anchorName + ' is a custom quote at this list size'
        : anchorName + ' does not cover this send volume';
      t(why, rx, y + 88, sFont(500, 19), 'rgba(255,255,255,0.88)', 'right');
      t('so there is no published saving to show yet', rx, y + 116, sFont(500, 19), 'rgba(255,255,255,0.75)', 'right');
    }
    y += bandH + 34;

    /* comparison table */
    t('All six plans at this list size', X0, y, sFont(700, 24), SC.text);
    t('Cheapest highlighted', X1, y + 7, sFont(500, 16), SC.textMute, 'right');
    y += 34 + 10;
    var colName = X0 + 12;
    var colMonth = X0 + 620;
    var colAnnual = X0 + 800;
    var colSaving = X1 - 12;
    var hFont = sFont(700, 15);
    t('PLAN', colName, y, hFont, SC.textMute);
    t('MONTHLY', colMonth, y, hFont, SC.textMute, 'right');
    t('ANNUAL', colAnnual, y, hFont, SC.textMute, 'right');
    t('VS MAILCHIMP STD / YR', colSaving, y, hFont, SC.textMute, 'right');
    y += 22 + 8;
    ops.push({ t: 'line', x1: X0, y1: y, x2: X1, y2: y, color: SC.border, w: 1 });
    y += 2;
    var rowH = 52;
    r.plans.forEach(function (p, idx) {
      var rowTop = y;
      if (p.cheapest) ops.push({ t: 'rr', x: X0 - 6, y: rowTop + 3, w: CW + 12, h: rowH - 6, r: 12, fill: SC.accentSoft });
      var midY = rowTop + rowH / 2 + 1;
      var nameFont = sFont(700, 20);
      var planFont = sFont(500, 17);
      ctx.font = nameFont;
      var nameStr = p.name;
      var nameW = ctx.measureText(nameStr).width;
      var planLabel = p.custom ? 'Custom (contact sales)' : (p.planLabel + (p.coversSends ? '' : ' · over send cap'));
      var planStr = ' · ' + planLabel;
      var avail = (colMonth - 24) - (colName + nameW);
      ctx.font = planFont;
      if (ctx.measureText(planStr).width > avail) planStr = sEllipsize(ctx, planStr, planFont, Math.max(0, avail));
      t(nameStr, colName, midY, nameFont, p.cheapest ? SC.accentStrong : SC.text, 'left', 'middle');
      t(planStr, colName + nameW, midY + 1, planFont, SC.textSoft, 'left', 'middle');
      t(p.monthly === null ? 'Custom' : money(p.monthly), colMonth, midY, sFont(600, 19), SC.text, 'right', 'middle');
      t(p.annual === null ? 'Custom' : money(p.annual), colAnnual, midY, sFont(600, 19), SC.text, 'right', 'middle');
      var sTxt = '—', sCol = SC.textMute;
      if (p.key !== 'mailchimp-standard' && p.savingsVsAnchor !== null) {
        if (p.savingsVsAnchor > 0.005) {
          sTxt = '\u2212' + money(p.savingsVsAnchor) + (p.savingsPct !== null ? ' (' + NG.formatPercent(p.savingsPct, 0) + ')' : '');
          sCol = SC.accentStrong;
        } else if (p.savingsVsAnchor < -0.005) {
          sTxt = '+' + money(-p.savingsVsAnchor);
          sCol = SC.danger;
        } else {
          sTxt = '$0';
        }
      }
      t(sTxt, colSaving, midY, sFont(700, 19), sCol, 'right', 'middle');
      if (!p.cheapest && idx < r.plans.length - 1) {
        ops.push({ t: 'line', x1: X0, y1: rowTop + rowH, x2: X1, y2: rowTop + rowH, color: SC.hairline, w: 1 });
      }
      y += rowH;
    });
    y += 28;

    /* footnote + footer watermark */
    var footFont = sFont(400, 16);
    var footLines = sWrap(ctx, 'USD list prices checked 20 December 2026; taxes and add-ons excluded. Mailchimp annual = 12 × its monthly price.', footFont, CW, 2);
    footLines.forEach(function (ln, i) { t(ln, X0, y + i * 22, footFont, SC.textMute); });
    y += footLines.length * 22 + 18;
    ops.push({ t: 'line', x1: X0, y1: y, x2: X1, y2: y, color: SC.border, w: 1 });
    y += 22;
    ops.push({ t: 'rr', x: X0, y: y, w: 38, h: 38, r: 10, fill: SC.accent });
    t('N', X0 + 19, y + 20, sFont(800, 22), SC.white, 'center', 'middle');
    t('numbergauge.com', X0 + 50, y + 3, sFont(800, 28), SC.accentStrong);
    t('Free to use · no sign-up · runs in your browser', X1, y + 10, sFont(500, 18), SC.textMute, 'right');
    y += 38;

    var height = Math.round(y + PAD + M);
    ops.unshift({ t: 'rr', x: M, y: M, w: W - 2 * M, h: height - 2 * M, r: 30, fill: SC.sheet, stroke: SC.border, sw: 1, shadow: true });
    return { width: W, height: height, ops: ops };
  }

  function paintSummary(ctx, layout) {
    ctx.clearRect(0, 0, layout.width, layout.height);
    ctx.fillStyle = SC.page;
    ctx.fillRect(0, 0, layout.width, layout.height);
    layout.ops.forEach(function (op) {
      if (op.t === 'rr') {
        ctx.save();
        if (op.shadow) { ctx.shadowColor = 'rgba(15, 23, 42, 0.10)'; ctx.shadowBlur = 40; ctx.shadowOffsetY = 14; }
        sRoundRect(ctx, op.x, op.y, op.w, op.h, op.r);
        ctx.fillStyle = op.fill;
        ctx.fill();
        ctx.restore();
        if (op.stroke) {
          sRoundRect(ctx, op.x, op.y, op.w, op.h, op.r);
          ctx.strokeStyle = op.stroke;
          ctx.lineWidth = op.sw || 1;
          ctx.stroke();
        }
      } else if (op.t === 'grad') {
        sRoundRect(ctx, op.x, op.y, op.w, op.h, op.r);
        var g = ctx.createLinearGradient(op.x, op.y, op.x + op.w, op.y);
        g.addColorStop(0, op.from);
        g.addColorStop(1, op.to);
        ctx.fillStyle = g;
        ctx.fill();
      } else if (op.t === 'line') {
        ctx.beginPath();
        ctx.moveTo(op.x1, op.y1);
        ctx.lineTo(op.x2, op.y2);
        ctx.strokeStyle = op.color;
        ctx.lineWidth = op.w || 1;
        ctx.stroke();
      } else if (op.t === 'text') {
        ctx.font = op.font;
        ctx.fillStyle = op.color;
        ctx.textAlign = op.align || 'left';
        ctx.textBaseline = op.baseline || 'top';
        ctx.fillText(op.text, op.x, op.y);
      }
    });
  }

  function summaryLayoutNow() {
    var r = NG.compute(readForm());
    if (!r.hasVolume || !r.cheapest) return null;
    var measure = document.createElement('canvas').getContext('2d');
    return buildSummaryLayout(measure, r);
  }

  function buildSummaryCanvas(layout) {
    var canvas = document.createElement('canvas');
    canvas.width = layout.width;
    canvas.height = layout.height;
    paintSummary(canvas.getContext('2d'), layout);
    return canvas;
  }

  function withSummaryFonts(fn) {
    if (document.fonts && document.fonts.ready && typeof document.fonts.ready.then === 'function') {
      document.fonts.ready.then(fn, fn);
    } else {
      fn();
    }
  }

  var copyBtn = $('copyLinkBtn');
  var summaryBtn = $('summaryBtn');

  function flashButton(btn, label) {
    if (!btn) return;
    if (!btn.getAttribute('data-label')) btn.setAttribute('data-label', btn.textContent);
    btn.textContent = label;
    btn.classList.add('is-done');
    if (btn.__ngTimer) window.clearTimeout(btn.__ngTimer);
    btn.__ngTimer = window.setTimeout(function () {
      btn.textContent = btn.getAttribute('data-label');
      btn.classList.remove('is-done');
      btn.__ngTimer = null;
    }, 1800);
  }

  function copyShareLink() {
    render(); // make sure the query string matches the inputs on screen
    var url = location.href;
    function done() {
      flashButton(copyBtn, 'Copied!');
      status.textContent = 'Copied! The link carries your inputs — nothing else.';
    }
    function fallback() {
      try {
        var ta = document.createElement('textarea');
        ta.value = url;
        ta.setAttribute('readonly', '');
        ta.style.position = 'fixed';
        ta.style.left = '-9999px';
        ta.style.top = '0';
        document.body.appendChild(ta);
        ta.select();
        ta.setSelectionRange(0, url.length);
        var ok = document.execCommand && document.execCommand('copy');
        document.body.removeChild(ta);
        if (ok) { done(); return; }
      } catch (e) { /* fall through */ }
      status.textContent = 'Copy failed. The address bar already holds the shareable URL.';
    }
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(url).then(done, fallback);
    } else {
      fallback();
    }
  }

  function saveSummaryPng() {
    var pre = NG.compute(readForm());
    if (!pre.hasVolume || !pre.cheapest) {
      status.textContent = 'Add your subscribers first — the summary PNG needs a price to show.';
      return;
    }
    withSummaryFonts(function () {
      var layout = summaryLayoutNow();
      if (!layout) return;
      var canvas = buildSummaryCanvas(layout);
      function download(url, revoke) {
        var a = document.createElement('a');
        a.href = url;
        a.download = SUMMARY_FILE;
        a.rel = 'noopener';
        document.body.appendChild(a);
        a.click();
        document.body.removeChild(a);
        if (revoke) window.setTimeout(function () { URL.revokeObjectURL(url); }, 4000);
      }
      function saved() {
        flashButton(summaryBtn, 'Saved!');
        status.textContent = 'Summary PNG saved — a one-page card with the plans, savings and source.';
      }
      if (canvas.toBlob) {
        canvas.toBlob(function (blob) {
          if (!blob) { download(canvas.toDataURL('image/png'), false); saved(); return; }
          download(URL.createObjectURL(blob), true);
          saved();
        }, 'image/png');
      } else {
        download(canvas.toDataURL('image/png'), false);
        saved();
      }
    });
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

  copyBtn.addEventListener('click', copyShareLink);
  if (summaryBtn) summaryBtn.addEventListener('click', saveSummaryPng);

  var affBox = $('affRecommend');
  if (affBox) {
    affBox.addEventListener('click', function (e) {
      var t = e.target;
      if (t && t.closest && t.closest('[data-copy-share]')) copyBtn.click();
    });
  }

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

  window.NGEM_UI = {
    render: render,
    readForm: readForm,
    loadFromUrl: loadFromUrl,
    summaryLayout: summaryLayoutNow,
    summaryCanvas: function () { var l = summaryLayoutNow(); return l ? buildSummaryCanvas(l) : null; },
    recommendation: function () { return window.NGAffiliateUI ? window.NGAffiliateUI.recommend(NG.compute(readForm())) : null; }
  };
}());
