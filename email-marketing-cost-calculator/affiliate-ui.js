/*! NumberGauge — shared affiliate UI
 *
 * Used by the email marketing cost calculator (6th calculator) and by the 15
 * email price pages. Reads settings from affiliates.js (window.NG_AFFILIATES)
 * and results from calc.js (window.NGEM).
 *
 * What it adds:
 *   1. recommend(result)  — a neutral pick: the lowest-priced eligible plan
 *      for the inputs. No single pick when two vendors tie, when the price is
 *      a custom quote / unpublished, or when the sends are over a plan's cap.
 *   2. renderResultCard() — the shared result card (also on the price pages):
 *      lowest plan + price + one CTA + disclosure. MailerLite appears only as
 *      a "not in the price table" entry point, never as a priced winner.
 *   3. Price-tier links   — this list size in detail (calculator -> price pages).
 *   4. affiliate_click    — one delegated listener records every click on an
 *      a[data-ng-affiliate] link: provider, page_type, placement and
 *      subscriber_bucket (no free-text inputs). Dispatches a DOM CustomEvent
 *      named affiliate_click, pushes to window.dataLayer when present, keeps a
 *      copy in window.NGAffiliateUI.clicks and calls window.ngOnAffiliateClick
 *      when a listener is installed. Nothing leaves the browser by itself.
 */
(function (root, doc) {
  'use strict';

  var CFG = root.NG_AFFILIATES || { providers: {}, disclosure: {} };
  var EMAIL_BASE = '/email-marketing-cost-calculator/';

  var VENDOR_NAMES = { mailchimp: 'Mailchimp', aweber: 'AWeber', brevo: 'Brevo', kit: 'Kit' };
  var CTA_TEXT = {
    mailchimp: 'See Mailchimp pricing',
    aweber: 'Open AWeber',
    brevo: 'See Brevo pricing',
    kit: 'See Kit pricing'
  };

  /* Price-tier pages that exist under /email-marketing-cost-calculator/ */
  var TIER_PAGES = {
    mailchimp: { 500: 'mailchimp-500-subscribers', 5000: 'mailchimp-5000-subscribers', 10000: 'mailchimp-10000-subscribers', 25000: 'mailchimp-25000-subscribers', 50000: 'mailchimp-50000-subscribers' },
    aweber: { 5000: 'aweber-5000-subscribers', 10000: 'aweber-10000-subscribers', 50000: 'aweber-50000-subscribers' },
    kit: { 1000: 'kit-1000-subscribers', 5000: 'kit-5000-subscribers', 10000: 'kit-10000-subscribers' },
    brevo: { 10000: 'brevo-10000-emails', 20000: 'brevo-20000-emails', 50000: 'brevo-50000-emails', 100000: 'brevo-100000-emails' }
  };

  var clicks = [];
  var bound = false;

  function providerOf(key) {
    var p = CFG.providers ? CFG.providers[key] : null;
    if (!p || !p.enabled || !p.url) return null;
    return p;
  }

  function money(v) {
    if (root.NGEM && typeof root.NGEM.formatMoney === 'function') return root.NGEM.formatMoney(v);
    if (v === null || v === undefined || isNaN(v)) return '—';
    return '$' + Math.round(v * 100) / 100;
  }

  function fmtNumber(v) {
    if (root.NGEM && typeof root.NGEM.formatNumber === 'function') return root.NGEM.formatNumber(v);
    return String(Math.round(v));
  }

  function fmtSends(v) {
    if (root.NGEM && typeof root.NGEM.formatNumber === 'function') {
      return root.NGEM.formatNumber(v, Math.abs(v - Math.round(v)) < 1e-9 ? 0 : 1);
    }
    return String(v);
  }

  function bucketOf(subscribers) {
    var n = Number(subscribers) || 0;
    if (n <= 0) return '0';
    if (n <= 250) return '1-250';
    if (n <= 500) return '251-500';
    if (n <= 1000) return '501-1000';
    if (n <= 2500) return '1001-2500';
    if (n <= 5000) return '2501-5000';
    if (n <= 10000) return '5001-10000';
    if (n <= 25000) return '10001-25000';
    if (n <= 50000) return '25001-50000';
    return '50001+';
  }

  /* Cheapest eligible plan per vendor (annual price), then compare vendors. */
  function recommend(r) {
    if (!r || !r.hasVolume || !r.cheapest) {
      return { status: 'none', hasVolume: !!(r && r.hasVolume), vendors: [] };
    }
    var byVendor = {};
    (r.plans || []).forEach(function (p) {
      if (p.annual === null || p.annual === undefined || p.custom || !p.coversSends) return;
      var cur = byVendor[p.vendorKey];
      if (!cur || p.annual < cur.annual - 1e-9) byVendor[p.vendorKey] = p;
    });
    var list = Object.keys(byVendor).map(function (k) { return byVendor[k]; })
      .sort(function (a, b) { return a.annual - b.annual; });
    if (!list.length) return { status: 'none', hasVolume: true, vendors: [] };
    var best = list[0];
    var tied = list.filter(function (v) { return Math.abs(v.annual - best.annual) < 0.005; });
    if (tied.length > 1) return { status: 'tie', ties: tied, vendors: list };
    return { status: 'unique', winner: best, runnerUp: list[1] || null, vendors: list };
  }

  function mailerliteFreeFit(m) {
    return m.subscribers > 0 && m.subscribers <= 250 && (m.subscribers * m.sendsPerMonth) <= 2500;
  }

  function node(tag, className, text) {
    var n = doc.createElement(tag);
    if (className) n.className = className;
    if (text !== undefined && text !== null) n.textContent = text;
    return n;
  }

  function clear(el) {
    while (el.firstChild) el.removeChild(el.firstChild);
  }

  /* Outbound button with the shared rel + tracking attributes. */
  function createLink(providerKey, o) {
    var p = providerOf(providerKey);
    if (!p) return null;
    o = o || {};
    var a = doc.createElement('a');
    a.className = 'btn btn-rec' + (o.alt ? ' btn-rec-alt' : '') + (o.small ? ' btn-small' : '');
    a.href = p.url;
    a.target = '_blank';
    a.rel = p.affiliate ? 'sponsored nofollow noopener' : 'noopener';
    a.setAttribute('data-ng-affiliate', p.provider || providerKey);
    a.setAttribute('data-provider', p.provider || providerKey);
    a.setAttribute('data-page-type', o.pageType || 'email_cost_calculator');
    a.setAttribute('data-placement', o.placement || 'result_card');
    a.setAttribute('data-subscriber-bucket', o.bucket || '0');
    a.appendChild(doc.createTextNode((o.label || CTA_TEXT[providerKey] || ('See ' + p.name + ' pricing')) + ' \u2192'));
    var sr = doc.createElement('span');
    sr.className = 'visually-hidden';
    sr.textContent = ' (' + (p.affiliate ? 'affiliate link' : 'plain link') + ', opens in a new tab)';
    a.appendChild(sr);
    return a;
  }

  function tierLinksFor(m) {
    var out = [];
    var subs = Math.round(m.subscribers);
    var emails = Math.round(m.subscribers * m.sendsPerMonth);
    [['mailchimp', subs, fmtNumber(subs) + ' subscribers'],
      ['aweber', subs, fmtNumber(subs) + ' subscribers'],
      ['kit', subs, fmtNumber(subs) + ' subscribers'],
      ['brevo', emails, fmtNumber(emails) + ' emails']].forEach(function (row) {
      var vendor = row[0];
      var map = TIER_PAGES[vendor] || {};
      if (map[row[1]]) {
        out.push({
          vendor: vendor,
          href: EMAIL_BASE + map[row[1]] + '/',
          label: VENDOR_NAMES[vendor] + ' ' + row[2]
        });
      }
    });
    return out;
  }

  function planLine(w, m) {
    var billing = m.billing === 'annual' ? 'billed yearly' : 'billed monthly';
    return w.planLabel + ' · ' + billing + ' · ' + money(w.annual) + '/yr';
  }

  function winnerSentence(r, w) {
    var m = r.input;
    var sends = fmtSends(m.sendsPerMonth);
    var billing = m.billing === 'annual' ? 'billed yearly' : 'billed monthly';
    var text = 'At ' + fmtNumber(m.subscribers) + (m.subscribers === 1 ? ' subscriber' : ' subscribers') +
      ' and ' + sends + (m.sendsPerMonth === 1 ? ' email each a month' : ' emails each a month') +
      ', ' + w.name + ' is the lowest of the six plans compared here — ' + money(w.monthly) + '/mo ' +
      billing + ' (' + money(w.annual) + ' a year).';
    if (w.key !== 'mailchimp-standard' && w.savingsVsAnchor !== null && w.savingsVsAnchor > 0.005 &&
        r.anchor && r.anchor.annual !== null) {
      text += ' That is ' + money(w.savingsVsAnchor) + ' a year less than Mailchimp Standard (' + money(r.anchor.annual) + ').';
    }
    return text;
  }

  /* Shared result card. el is the container; r is NGEM.compute(input). */
  function renderResultCard(el, r, opts) {
    opts = opts || {};
    var rec = recommend(r);
    var pageType = opts.pageType || 'email_cost_calculator';
    var placement = opts.placement || 'result_card';
    var disc = CFG.disclosure || {};

    clear(el);
    el.setAttribute('data-status', rec.status);

    if (rec.status === 'none' && !rec.hasVolume) {
      el.hidden = true;
      return rec;
    }
    el.hidden = false;

    var m = r.input;
    var bucket = opts.bucket || bucketOf(m.subscribers);

    function addCompare() {
      if (!opts.compareHref) return null;
      var a = doc.createElement('a');
      a.className = 'btn btn-quiet btn-small';
      a.href = opts.compareHref;
      a.appendChild(doc.createTextNode('Compare all six plans \u2193'));
      return a;
    }

    if (rec.status === 'tie') {
      el.appendChild(node('p', 'ngrc-kicker', opts.tieKicker || 'Two plans tie at this list size'));
      el.appendChild(node('p', 'ngrc-title', rec.ties.map(function (t) { return t.name; }).join(' and ')));
      el.appendChild(node('p', 'ngrc-text',
        'Both cost ' + money(rec.ties[0].annual) + ' a year at these inputs, so no single plan is picked here — compare them in the table below.'));
      var tieActions = node('p', 'ngrc-actions');
      var cmp = addCompare();
      if (cmp) tieActions.appendChild(cmp);
      if (tieActions.childNodes.length) el.appendChild(tieActions);
      if (disc.ranking) el.appendChild(node('p', 'ngrc-note', disc.ranking));
      return rec;
    }

    if (rec.status === 'none') {
      el.appendChild(node('p', 'ngrc-kicker', 'No published price at this list size'));
      el.appendChild(node('p', 'ngrc-text',
        'No plan in this comparison publishes a price for this list size and send volume — the vendors quote it directly.'));
      var noActions = node('p', 'ngrc-actions');
      var cmp2 = addCompare();
      if (cmp2) noActions.appendChild(cmp2);
      if (noActions.childNodes.length) el.appendChild(noActions);
      return rec;
    }

    /* unique lowest-priced plan */
    var w = rec.winner;
    var prov = providerOf(w.vendorKey);
    var kicker = opts.kicker || 'Lowest priced plan at your list size';

    el.appendChild(node('p', 'ngrc-kicker', kicker));

    var title = node('p', 'ngrc-title');
    title.appendChild(doc.createTextNode(w.name + ' '));
    title.appendChild(node('span', 'ngrc-price', money(w.monthly) + '/mo'));
    el.appendChild(title);

    el.appendChild(node('p', 'ngrc-plan', planLine(w, m)));
    el.appendChild(node('p', 'ngrc-text', winnerSentence(r, w)));

    var actions = node('p', 'ngrc-actions');
    if (prov) {
      var main = createLink(w.vendorKey, {
        pageType: pageType,
        placement: placement,
        bucket: bucket,
        label: CTA_TEXT[w.vendorKey] || ('See ' + prov.name + ' pricing')
      });
      if (main) actions.appendChild(main);
      var cmp3 = addCompare();
      if (cmp3) actions.appendChild(cmp3);
      el.appendChild(actions);
      el.appendChild(node('p', 'ngrc-note',
        prov.affiliate ? disc.affiliate : (prov.disclosure || disc.plain)));
    } else {
      var cmp4 = addCompare();
      if (cmp4) actions.appendChild(cmp4);
      if (actions.childNodes.length) el.appendChild(actions);
    }

    /* MailerLite is not in the six-plan price table: show it as an entry point. */
    var ml = providerOf('mailerlite');
    if (opts.showSecondary && ml) {
      var fits = mailerliteFreeFit(m);
      var sec = node('div', 'ngrc-secondary');
      sec.appendChild(node('p', 'ngrc-kicker', 'Not in this six-plan price table'));
      sec.appendChild(node('p', 'ngrc-text', fits
        ? 'Your list fits MailerLite’s free plan — up to 250 subscribers and 2,500 emails a month.'
        : 'MailerLite has a free plan to 250 subscribers and 2,500 emails a month; paid Comfort plans start at $12/month.'));
      var secActions = node('p', 'ngrc-actions');
      var mlLink = createLink('mailerlite', {
        pageType: pageType,
        placement: placement + '_mailerlite',
        bucket: bucket,
        label: fits ? 'Start free on MailerLite' : 'See MailerLite plans',
        alt: true
      });
      if (mlLink) secActions.appendChild(mlLink);
      sec.appendChild(secActions);
      sec.appendChild(node('p', 'ngrc-note', disc.affiliate));
      el.appendChild(sec);
    }

    /* Bidirectional internal links: this list size -> its price pages. */
    if (opts.showTierLinks) {
      var links = tierLinksFor(m);
      var p = node('p', 'ngrc-tiers');
      p.appendChild(doc.createTextNode(links.length ? 'This list size in detail: ' : 'Price pages by list size: '));
      links.forEach(function (l, i) {
        if (i) p.appendChild(doc.createTextNode(' · '));
        var a = doc.createElement('a');
        a.href = l.href;
        a.textContent = l.label;
        p.appendChild(a);
      });
      if (links.length) p.appendChild(doc.createTextNode(' · '));
      var all = doc.createElement('a');
      all.href = EMAIL_BASE + '#prices-by-tier';
      all.textContent = 'all 15 price pages';
      p.appendChild(all);
      el.appendChild(p);
    }

    if (opts.showShare) {
      var share = node('p', 'ngrc-share');
      var btn = doc.createElement('button');
      btn.type = 'button';
      btn.className = 'link-btn';
      btn.setAttribute('data-copy-share', '1');
      btn.textContent = 'Copy share link for these numbers';
      share.appendChild(btn);
      el.appendChild(share);
    }

    return rec;
  }

  /* ---------- affiliate_click tracking hook ---------- */

  function track(payload) {
    payload = payload || {};
    var detail = {
      provider: payload.provider || '',
      page_type: payload.page_type || '',
      placement: payload.placement || '',
      subscriber_bucket: payload.subscriber_bucket || '',
      page_path: payload.page_path || (root.location && root.location.pathname) || ''
    };
    clicks.push(detail);
    try {
      var evt = new root.CustomEvent('affiliate_click', { detail: detail });
      doc.dispatchEvent(evt);
    } catch (e) {
      if (doc.createEvent) {
        var legacy = doc.createEvent('CustomEvent');
        legacy.initCustomEvent('affiliate_click', true, true, detail);
        doc.dispatchEvent(legacy);
      }
    }
    if (Array.isArray(root.dataLayer)) {
      root.dataLayer.push({
        event: 'affiliate_click',
        provider: detail.provider,
        page_type: detail.page_type,
        placement: detail.placement,
        subscriber_bucket: detail.subscriber_bucket,
        page_path: detail.page_path
      });
    }
    if (typeof root.ngOnAffiliateClick === 'function') {
      try { root.ngOnAffiliateClick(detail); } catch (e2) { /* a listener error must not stop the click */ }
    }
  }

  function onClick(e) {
    var target = e.target;
    var a = target && target.closest ? target.closest('a[data-ng-affiliate]') : null;
    if (!a) return;
    track({
      provider: a.getAttribute('data-provider') || a.getAttribute('data-ng-affiliate') || '',
      page_type: a.getAttribute('data-page-type') || '',
      placement: a.getAttribute('data-placement') || '',
      subscriber_bucket: a.getAttribute('data-subscriber-bucket') || '',
      page_path: (root.location && root.location.pathname) || ''
    });
  }

  function bindClickTracking() {
    if (bound) return;
    bound = true;
    doc.addEventListener('click', onClick, false);
  }

  /* Render every [data-ng-result-card] placeholder (price pages) from its data attributes. */
  function initResultCards() {
    bindClickTracking();
    if (!root.NGEM) return;
    var cards = doc.querySelectorAll('[data-ng-result-card][data-subscribers]');
    Array.prototype.forEach.call(cards, function (el) {
      var state = {
        subscribers: Number(el.getAttribute('data-subscribers')),
        sendsPerMonth: Number(el.getAttribute('data-sends') || 4),
        billing: el.getAttribute('data-billing') || 'annual'
      };
      var r = root.NGEM.compute(state);
      var subs = fmtNumber(r.input.subscribers);
      renderResultCard(el, r, {
        pageType: el.getAttribute('data-page-type') || 'email_price_page',
        placement: 'result_card',
        kicker: 'Lowest priced plan at ' + subs + ' subscribers',
        compareHref: '#compare',
        showSecondary: false,
        showTierLinks: false,
        showShare: false
      });
    });
  }

  root.NGAffiliateUI = {
    bucketOf: bucketOf,
    recommend: recommend,
    providerOf: providerOf,
    createLink: createLink,
    renderResultCard: renderResultCard,
    tierLinksFor: tierLinksFor,
    mailerliteFreeFit: mailerliteFreeFit,
    track: track,
    initResultCards: initResultCards,
    clicks: clicks
  };

  if (doc.readyState === 'loading') {
    doc.addEventListener('DOMContentLoaded', initResultCards);
  } else {
    initResultCards();
  }
}(typeof globalThis !== 'undefined' ? globalThis : this, document));
