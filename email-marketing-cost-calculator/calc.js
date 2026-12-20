/*!
 * NumberGauge — Email marketing cost calculator: Mailchimp vs AWeber vs Brevo vs Kit
 * Pure calculation engine. No DOM access. Exposed as globalThis.NGEM for tests.
 *
 * Reference prices — USD list prices on each vendor's own pricing page, checked 20 December 2026:
 *
 *   Mailchimp (mailchimp.com/pricing/marketing/) — Essentials and Standard, priced by contacts band
 *     Contacts  0–500       Essentials $13/mo     Standard $20/mo
 *               501–1,500   Essentials $26.50/mo  Standard $45/mo
 *               1,501–2,500 Essentials $45/mo     Standard $60/mo
 *               2,501–5,000 Essentials $75/mo     Standard $100/mo
 *               5,001–10,000 Essentials $110/mo   Standard $135/mo
 *               10,001–15,000 Essentials $180/mo  Standard $230/mo
 *               15,001–20,000 Essentials $230/mo  Standard $285/mo
 *               20,001–25,000 Essentials $270/mo  Standard $310/mo
 *               25,001–30,000 Essentials $300/mo  Standard $340/mo
 *               30,001–40,000 Essentials $340/mo  Standard $410/mo
 *               40,001–50,000 Essentials $385/mo  Standard $450/mo
 *     Sends included   Essentials 10× contacts, Standard 12× contacts a month (Premium 15×)
 *     Free plan        under 250 contacts
 *     Annual billing   no online annual price for Essentials/Standard — annual plans are
 *                      sales-negotiated for Standard with 10,000+ contacts, so annual = 12 × monthly
 *     (the "Save 15% on 10,000+ contacts for 12 months" promo is not used — list prices only)
 *
 *   AWeber (aweber.com/pricing.htm) — Lite and Plus, priced by subscribers
 *     Subscribers  Lite $/mo  Lite $/yr  Plus $/mo  Plus $/yr    Sends (Lite / Plus)
 *       500          15          150        30         240        5,000 / 6,000
 *       1,000        25          250        45         450       10,000 / 12,000
 *       2,500        35          350        55         550       25,000 / 30,000
 *       5,000        60          600        90         900       50,000 / 60,000
 *       7,500        85          850       120       1,200       75,000 / 90,000
 *      10,000       100        1,000       135       1,350      100,000 / 120,000
 *      15,000       150        1,500       180       1,800      150,000 / 180,000
 *      20,000       185        1,850       215       2,150      200,000 / 240,000
 *      25,000       210        2,100       250       2,500      250,000 / 300,000
 *      35,000       275        2,750       350       3,500      350,000 / 420,000
 *      50,000       375        3,750       400       4,000      500,000 / 600,000
 *     Send allowance   Lite 10× subscribers, Plus 12× subscribers a month
 *     Free plan        up to 500 subscribers, 3,000 sends a month
 *
 *   Brevo (brevo.com/pricing/ and the public pricing API) — Starter, priced by monthly email volume
 *     Base $9.00/mo, $97.00/yr (5,000 emails, 500 contacts). Volume add-on is a stairstep added
 *     to the base: 10k +$8 (+$86/yr); 15k +$16 (+$173/yr); 20k +$23 (+$248/yr); 30k +$30 (+$324/yr);
 *     40k +$37 (+$400/yr); 50k +$47 (+$508/yr); 60k +$56 (+$605/yr); 80k +$65 (+$702/yr);
 *     100k +$73 (+$788/yr).  Contact limit: 5k emails = 500; 10k = 1,500; 15k = 2,500;
 *     20k–100k = 500,000.  Above 100,000 emails/month: custom quote (slider shows "More").
 *     Free plan: 300 emails/day.
 *
 *   Kit (kit.com/pricing) — Creator, priced by subscribers (slider tiers)
 *     Subscribers  Creator $/mo  Creator $/yr  (annual = "save 17%")
 *        1,000          39            390
 *        3,000          59            590
 *        5,000          89            890
 *        8,000         119          1,190
 *       10,000         139          1,390
 *       15,000         169          1,690
 *       20,000         189          1,890
 *       25,000         199          1,990
 *       35,000         259          2,590
 *       45,000         319          3,190
 *       55,000         379          3,790
 *     Unlimited email broadcasts.  Free plan: up to 10,000 subscribers.
 */
(function (root) {
  'use strict';

  var DEFAULTS = {
    subscribers: 5000,
    sendsPerMonth: 4,
    billing: 'annual'
  };

  var VALID_BILLING = ['annual', 'monthly'];

  /* Mailchimp: [contacts cap, Essentials $/mo, Standard $/mo] */
  var MAILCHIMP_TIERS = [
    [500, 13, 20],
    [1500, 26.5, 45],
    [2500, 45, 60],
    [5000, 75, 100],
    [10000, 110, 135],
    [15000, 180, 230],
    [20000, 230, 285],
    [25000, 270, 310],
    [30000, 300, 340],
    [40000, 340, 410],
    [50000, 385, 450]
  ];
  var MC_SEND_MULT = { essentials: 10, standard: 12 };

  /* AWeber: [subscribers cap, Lite $/mo, Lite $/yr, Plus $/mo, Plus $/yr] */
  var AWEBER_TIERS = [
    [500, 15, 150, 30, 240],
    [1000, 25, 250, 45, 450],
    [2500, 35, 350, 55, 550],
    [5000, 60, 600, 90, 900],
    [7500, 85, 850, 120, 1200],
    [10000, 100, 1000, 135, 1350],
    [15000, 150, 1500, 180, 1800],
    [20000, 185, 1850, 215, 2150],
    [25000, 210, 2100, 250, 2500],
    [35000, 275, 2750, 350, 3500],
    [50000, 375, 3750, 400, 4000]
  ];
  var AW_SEND_MULT = { lite: 10, plus: 12 };

  /* Brevo Starter: base plan + stairstep email-volume add-on; contact limit by volume tier. */
  var BREVO = {
    baseMonthly: 9,
    baseYearly: 97,
    defaultContacts: 500,
    /* [emails/month cap, add-on $/mo, add-on $/yr, contacts allowed] */
    tiers: [
      [5000, 0, 0, 500],
      [10000, 8, 86, 1500],
      [15000, 16, 173, 2500],
      [20000, 23, 248, 500000],
      [30000, 30, 324, 500000],
      [40000, 37, 400, 500000],
      [50000, 47, 508, 500000],
      [60000, 56, 605, 500000],
      [80000, 65, 702, 500000],
      [100000, 73, 788, 500000]
    ]
  };

  /* Kit Creator: [subscribers tier cap, $/mo, $/yr] */
  var KIT_TIERS = [
    [1000, 39, 390],
    [3000, 59, 590],
    [5000, 89, 890],
    [8000, 119, 1190],
    [10000, 139, 1390],
    [15000, 169, 1690],
    [20000, 189, 1890],
    [25000, 199, 1990],
    [35000, 259, 2590],
    [45000, 319, 3190],
    [55000, 379, 3790]
  ];

  var VENDORS = [
    { key: 'mailchimp', name: 'Mailchimp' },
    { key: 'aweber', name: 'AWeber' },
    { key: 'brevo', name: 'Brevo' },
    { key: 'kit', name: 'Kit' }
  ];

  var PLAN_ORDER = [
    'mailchimp-essentials', 'mailchimp-standard',
    'aweber-lite', 'aweber-plus',
    'brevo-starter', 'kit-creator'
  ];

  function num(value, fallback) {
    if (value === '' || value === null || value === undefined) return fallback === undefined ? 0 : fallback;
    var n = typeof value === 'number' ? value : parseFloat(String(value).replace(/[^0-9.\-]/g, ''));
    return isFinite(n) ? n : (fallback === undefined ? 0 : fallback);
  }

  function clamp(value, min, max) {
    return Math.min(max, Math.max(min, value));
  }

  function normalise(input) {
    var i = input || {};
    var billing = VALID_BILLING.indexOf(i.billing) >= 0 ? i.billing : DEFAULTS.billing;
    return {
      subscribers: Math.max(0, num(i.subscribers, DEFAULTS.subscribers)),
      sendsPerMonth: clamp(num(i.sendsPerMonth, DEFAULTS.sendsPerMonth), 0, 100),
      billing: billing
    };
  }

  function usageOf(m) {
    return {
      emailsPerMonth: m.subscribers * m.sendsPerMonth,
      listSendsPerMonth: m.subscribers * m.sendsPerMonth
    };
  }

  function bandLabel(lo, hi, unit) {
    if (lo <= 0) return 'up to ' + formatNumber(hi) + ' ' + unit;
    return formatNumber(lo) + '\u2013' + formatNumber(hi) + ' ' + unit;
  }

  function planBase(fields) {
    var out = {
      key: '',
      vendorKey: '',
      vendor: '',
      plan: '',
      name: '',
      planLabel: '',
      listMonthly: null,
      listAnnual: null,
      annualAvailable: true,
      monthly: null,
      annual: null,
      custom: false,
      coversSends: true,
      sendsCap: null,
      cheapest: false,
      note: ''
    };
    Object.keys(fields).forEach(function (k) { out[k] = fields[k]; });
    return out;
  }

  /* Apply the billing cycle to the two published prices. */
  function applyBilling(p, billing) {
    if (p.custom || p.listMonthly === null) {
      p.custom = true;
      p.monthly = null;
      p.annual = null;
      return p;
    }
    var effectiveAnnual = p.annualAvailable ? p.listAnnual : p.listMonthly * 12;
    if (billing === 'annual') {
      p.monthly = effectiveAnnual / 12;
      p.annual = effectiveAnnual;
    } else {
      p.monthly = p.listMonthly;
      p.annual = p.listMonthly * 12;
    }
    return p;
  }

  function priceMailchimp(m) {
    var subs = m.subscribers;
    var plans = [];

    function one(kind, idx) {
      var planName = kind === 'essentials' ? 'Essentials' : 'Standard';
      var name = 'Mailchimp ' + planName;
      var key = kind === 'essentials' ? 'mailchimp-essentials' : 'mailchimp-standard';
      var col = kind === 'essentials' ? 1 : 2;
      var mult = MC_SEND_MULT[kind];
      if (subs <= 0) {
        return planBase({ key: key, vendorKey: 'mailchimp', vendor: 'Mailchimp', plan: planName, name: name, planLabel: 'Nothing to send', listMonthly: 0, listAnnual: 0, monthly: 0, annual: 0,
          sendsCap: 0, note: 'Enter subscribers to price this plan.' });
      }
      var tier = null;
      for (var i = 0; i < MAILCHIMP_TIERS.length; i++) {
        if (subs <= MAILCHIMP_TIERS[i][0]) { tier = MAILCHIMP_TIERS[i]; break; }
      }
      if (!tier) {
        return planBase({ key: key, vendorKey: 'mailchimp', vendor: 'Mailchimp', plan: planName, name: name, planLabel: 'Custom (contact sales)', custom: true, annualAvailable: false,
          note: 'Mailchimp publishes online prices to 50,000 contacts; above that it is a custom quote.' });
      }
      var prev = idx === 0 ? 0 : MAILCHIMP_TIERS[idx - 1][0];
      var label = bandLabel(subs <= 500 ? 0 : prev + 1, tier[0], 'contacts');
      var monthly = tier[col];
      var covers = m.sendsPerMonth <= mult;
      return planBase({
        key: key, vendorKey: 'mailchimp', vendor: 'Mailchimp', plan: planName, name: name,
        planLabel: label,
        listMonthly: monthly,
        listAnnual: monthly * 12,
        annualAvailable: false,
        coversSends: covers,
        sendsCap: mult,
        note: 'Mailchimp bills Essentials and Standard monthly online (annual plans are sales-negotiated for Standard with 10,000+ contacts), so the annual figure is 12 × monthly. Sends included: ' + mult + '× contacts a month.'
      });
    }

    for (var idx = 0; idx < MAILCHIMP_TIERS.length; idx++) {
      if (subs <= MAILCHIMP_TIERS[idx][0]) { plans.push(one('essentials', idx)); plans.push(one('standard', idx)); return plans; }
    }
    plans.push(one('essentials', -1));
    plans.push(one('standard', -1));
    return plans;
  }

  function priceAWeber(m) {
    var subs = m.subscribers;
    var plans = [];

    function one(kind, idx) {
      var planName = kind === 'lite' ? 'Lite' : 'Plus';
      var name = 'AWeber ' + planName;
      var key = kind === 'lite' ? 'aweber-lite' : 'aweber-plus';
      var mult = AW_SEND_MULT[kind];
      if (subs <= 0) {
        return planBase({ key: key, vendorKey: 'aweber', vendor: 'AWeber', plan: planName, name: name, planLabel: 'Nothing to send', listMonthly: 0, listAnnual: 0, monthly: 0, annual: 0,
          sendsCap: 0, note: 'Enter subscribers to price this plan.' });
      }
      var tier = null;
      for (var i = 0; i < AWEBER_TIERS.length; i++) {
        if (subs <= AWEBER_TIERS[i][0]) { tier = AWEBER_TIERS[i]; break; }
      }
      if (!tier) {
        return planBase({ key: key, vendorKey: 'aweber', vendor: 'AWeber', plan: planName, name: name, planLabel: 'Custom (contact sales)', custom: true,
          note: 'AWeber publishes prices to 50,000 subscribers; above that it is a quote.' });
      }
      var prev = idx === 0 ? 0 : AWEBER_TIERS[idx - 1][0];
      var label = bandLabel(subs <= 500 ? 0 : prev + 1, tier[0], 'subscribers');
      var monthly = kind === 'lite' ? tier[1] : tier[3];
      var yearly = kind === 'lite' ? tier[2] : tier[4];
      var covers = m.sendsPerMonth <= mult;
      return planBase({
        key: key, vendorKey: 'aweber', vendor: 'AWeber', plan: planName, name: name,
        planLabel: label,
        listMonthly: monthly,
        listAnnual: yearly,
        annualAvailable: true,
        coversSends: covers,
        sendsCap: mult,
        note: 'Sends included: ' + mult + '× subscribers a month. Yearly billing is two months free (' + formatMoney(yearly) + ' a year).'
      });
    }

    for (var idx = 0; idx < AWEBER_TIERS.length; idx++) {
      if (subs <= AWEBER_TIERS[idx][0]) { plans.push(one('lite', idx)); plans.push(one('plus', idx)); return plans; }
    }
    plans.push(one('lite', -1));
    plans.push(one('plus', -1));
    return plans;
  }

  function brevoPick(m) {
    var emails = m.subscribers * m.sendsPerMonth;
    if (m.subscribers <= 0) return { zero: true };
    for (var i = 0; i < BREVO.tiers.length; i++) {
      var t = BREVO.tiers[i];
      if (emails <= t[0] && m.subscribers <= t[3]) return { tier: t, index: i, emails: emails };
    }
    return { custom: true, emails: emails, reason: emails > 100000 ? 'emails' : 'contacts' };
  }

  function priceBrevo(m) {
    var pick = brevoPick(m);
    var key = 'brevo-starter';
    if (pick.zero) {
      return planBase({ key: key, vendorKey: 'brevo', vendor: 'Brevo', plan: 'Starter', name: 'Brevo Starter', planLabel: 'Nothing to send', listMonthly: 0, listAnnual: 0, monthly: 0, annual: 0,
        note: 'Enter subscribers to price this plan.' });
    }
    if (pick.custom) {
      return planBase({
        key: key, vendorKey: 'brevo', vendor: 'Brevo', plan: 'Starter', name: 'Brevo Starter',
        planLabel: 'Custom (contact sales)', custom: true,
        note: pick.reason === 'emails'
          ? 'Brevo Starter’s published slider ends at 100,000 emails a month; above that Brevo quotes a price (Professional starts at $499/mo or $5,389/yr for 150,000 emails).'
          : 'Brevo Starter allows up to 500,000 contacts at its 20,000+ email tiers.'
      });
    }
    var t = pick.tier;
    var monthly = BREVO.baseMonthly + t[1];
    var yearly = BREVO.baseYearly + t[2];
    return planBase({
      key: key, vendorKey: 'brevo', vendor: 'Brevo', plan: 'Starter', name: 'Brevo Starter',
      planLabel: formatNumber(t[0]) + ' emails/mo',
      listMonthly: monthly,
      listAnnual: yearly,
      annualAvailable: true,
      coversSends: true,
      sendsCap: null,
      emailsTier: t[0],
      contactsAllowed: t[3],
      note: 'Priced by monthly email volume: ' + formatNumber(t[0]) + ' emails a month, ' + formatNumber(t[3]) + ' contacts allowed. $' + formatNumber(BREVO.baseMonthly) + ' base + $' + formatNumber(t[1]) + ' volume tier (yearly $' + formatNumber(BREVO.baseYearly) + ' + $' + formatNumber(t[2]) + ').'
    });
  }

  function priceKit(m) {
    var subs = m.subscribers;
    var key = 'kit-creator';
    if (subs <= 0) {
      return planBase({ key: key, vendorKey: 'kit', vendor: 'Kit', plan: 'Creator', name: 'Kit Creator', planLabel: 'Nothing to send', listMonthly: 0, listAnnual: 0, monthly: 0, annual: 0,
        note: 'Enter subscribers to price this plan.' });
    }
    var tier = null;
    for (var i = 0; i < KIT_TIERS.length; i++) {
      if (subs <= KIT_TIERS[i][0]) { tier = KIT_TIERS[i]; break; }
    }
    if (!tier) {
      return planBase({ key: key, vendorKey: 'kit', vendor: 'Kit', plan: 'Creator', name: 'Kit Creator', planLabel: 'Custom (contact sales)', custom: true,
        note: 'Kit publishes slider prices to 55,000 subscribers; above that it is a quote.' });
    }
    return planBase({
      key: key, vendorKey: 'kit', vendor: 'Kit', plan: 'Creator', name: 'Kit Creator',
      planLabel: formatNumber(tier[0]) + ' subscribers',
      listMonthly: tier[1],
      listAnnual: tier[2],
      annualAvailable: true,
      coversSends: true,
      sendsCap: null,
      note: 'Unlimited email broadcasts. Kit also has a Free plan for up to 10,000 subscribers (unlimited broadcasts, no visual automations).'
    });
  }

  function buildPlans(m) {
    var plans = []
      .concat(priceMailchimp(m))
      .concat(priceAWeber(m))
      .concat([priceBrevo(m)])
      .concat([priceKit(m)]);
    plans.forEach(function (p) { applyBilling(p, m.billing); });
    // keep the documented order
    plans.sort(function (a, b) { return PLAN_ORDER.indexOf(a.key) - PLAN_ORDER.indexOf(b.key); });
    return plans;
  }

  function pickCheapest(plans) {
    var best = null;
    plans.forEach(function (p) {
      if (p.annual === null || p.custom || !p.coversSends) return;
      if (best === null || p.annual < best.annual - 1e-9) best = p;
    });
    return best;
  }

  function vendorCheapest(plans, vendorKey) {
    return pickCheapest(plans.filter(function (p) { return p.vendorKey === vendorKey; }));
  }

  function compute(input) {
    var m = normalise(input);
    var u = usageOf(m);
    var plans = buildPlans(m);
    var hasVolume = m.subscribers > 0;

    var cheapestAny = pickCheapest(plans);
    if (hasVolume && cheapestAny) cheapestAny.cheapest = true;
    var cheapest = hasVolume && cheapestAny ? cheapestAny : null;

    var anchor = null;
    plans.forEach(function (p) { if (p.key === 'mailchimp-standard') anchor = p; });
    // Mailchimp Standard is only a fair price anchor when it actually covers the list's sends.
    var anchorEligible = !!(anchor && anchor.annual !== null && anchor.coversSends);

    plans.forEach(function (p) {
      if (p.annual === null || !anchorEligible || !p.coversSends) {
        p.savingsVsAnchor = null;
        p.savingsPct = null;
      } else {
        p.savingsVsAnchor = anchor.annual - p.annual;
        p.savingsPct = anchor.annual > 0 ? (anchor.annual - p.annual) / anchor.annual : null;
      }
    });

    // Sensitivity: same sends and billing cycle, subscribers scaled.
    var scenarios = [0.5, 1, 2, 5].map(function (factor) {
      var mm = { subscribers: m.subscribers * factor, sendsPerMonth: m.sendsPerMonth, billing: m.billing };
      var scaled = normalise(mm);
      var sPlans = buildPlans(scaled);
      var rows = VENDORS.map(function (v) {
        var low = vendorCheapest(sPlans, v.key);
        return { key: v.key, name: v.name, annual: low ? low.annual : null, planName: low ? low.name : null, planLabel: low ? low.planLabel : null };
      });
      var bestRow = null;
      rows.forEach(function (r) { if (r.annual !== null && (bestRow === null || r.annual < bestRow.annual - 1e-9)) bestRow = r; });
      rows.forEach(function (r) { r.cheapest = !!(bestRow && r.key === bestRow.key && r.annual !== null); });
      return {
        factor: factor,
        label: factor === 0.5 ? 'Half the list' : factor === 1 ? 'As entered' : factor === 2 ? 'Double the list' : '5× the list',
        subscribers: scaled.subscribers,
        vendors: rows,
        cheapestKey: bestRow ? bestRow.key : null
      };
    });

    var warnings = buildWarnings(m, plans);
    var verdict = verdictOf(m, plans, cheapest, anchor, anchorEligible);

    return {
      input: m,
      usage: u,
      plans: plans,
      cheapest: cheapest,
      cheapestAny: hasVolume ? cheapestAny : null,
      anchor: anchor,
      v: VENDORS,
      hasVolume: hasVolume,
      scenarios: scenarios,
      warnings: warnings,
      verdict: verdict
    };
  }

  function buildWarnings(m, plans) {
    var out = [];
    if (m.subscribers <= 0) return out;
    var s = m.sendsPerMonth;

    var capped = plans.filter(function (p) { return p.sendsCap !== null && !p.custom; });
    var ten = [], twelve = [];
    capped.forEach(function (p) {
      if (p.sendsCap >= 10) (p.sendsCap === 10 ? ten : twelve).push(p.name);
    });
    if (s > 12) {
      out.push('At ' + formatNumber(s) + ' emails per subscriber a month, no Mailchimp or AWeber plan in this comparison includes your sends (their caps are 10–12 per subscriber). Only Kit Creator (unlimited sends) and Brevo (priced by volume) can cover this cadence here.');
    } else if (s > 10) {
      out.push(ten.join(' and ') + ' include 10 sends per subscriber a month, so at ' + formatNumber(s) + ' they no longer cover your list — ' + twelve.join(' and ') + ' include 12 and stay eligible.');
    }

    var brevo = null;
    plans.forEach(function (p) { if (p.key === 'brevo-starter') brevo = p; });
    if (brevo && brevo.custom && brevo.coversSends) {
      out.push('Your list sends ' + formatNumber(m.subscribers * m.sendsPerMonth) + ' emails a month. Brevo Starter is published to 100,000 emails a month; above that Brevo quotes a custom price (Professional starts at $499/mo or $5,389/yr for 150,000 emails).');
    }
    var mcCustom = plans.filter(function (p) { return p.vendorKey === 'mailchimp' && p.custom; }).length === 2;
    if (mcCustom) out.push('Mailchimp publishes online prices to 50,000 contacts; above that it is a custom quote.');
    var awCustom = plans.filter(function (p) { return p.vendorKey === 'aweber' && p.custom; }).length === 2;
    if (awCustom) out.push('AWeber prices above 50,000 subscribers are not in this table.');
    var kitCustom = plans.filter(function (p) { return p.vendorKey === 'kit' && p.custom; }).length > 0;
    if (kitCustom) out.push('Kit publishes slider prices to 55,000 subscribers; above that it is a quote.');

    return out;
  }

  function verdictOf(m, plans, cheapest, anchor, anchorEligible) {
    if (m.subscribers <= 0) {
      return { key: 'unknown', label: 'No subscribers', text: 'Enter your list size to compare what each plan would charge.' };
    }
    if (!cheapest) {
      return { key: 'unknown', label: 'No published price', text: 'No published plan in this comparison covers this list size and send volume — the vendors quote these directly.' };
    }
    var anchorName = anchor ? anchor.name : 'Mailchimp Standard';
    if (cheapest.key === 'mailchimp-standard' || (anchor && cheapest.key === anchor.key)) {
      return {
        key: 'anchor',
        label: anchorName + ' is cheapest',
        text: 'At this list size and cadence ' + anchorName + ' (' + formatMoney(cheapest.monthly) + ' a month) is the lowest price of the six plans compared.'
      };
    }
    var how = cheapest.monthly === 0
      ? 'free'
      : 'on its ' + cheapest.planLabel + ' tier at ' + formatMoney(cheapest.monthly) + ' a month';
    if (!anchor || anchor.annual === null) {
      return {
        key: 'cheapest',
        label: cheapest.name + ' is cheapest',
        text: cheapest.name + ' is ' + how + ' (' + formatMoney(cheapest.annual) + ' a year). ' + anchorName + ' is a custom quote at this list size.'
      };
    }
    if (!anchorEligible) {
      return {
        key: 'cheapest',
        label: cheapest.name + ' is cheapest',
        text: cheapest.name + ' is ' + how + ' (' + formatMoney(cheapest.annual) + ' a year) — Mailchimp Standard does not include ' + formatNumber(m.sendsPerMonth) + ' sends per subscriber a month, so it is not the price to beat here.'
      };
    }
    var diff = anchor.annual - cheapest.annual;
    var pct = anchor.annual > 0 ? diff / anchor.annual : 0;
    if (diff <= 0) {
      return {
        key: 'cheapest',
        label: cheapest.name + ' matches ' + anchorName,
        text: cheapest.name + ' is ' + how + ' — the same annual cost as ' + anchorName + ' at this list size.'
      };
    }
    var tie = plans.filter(function (p) {
      return p.key !== cheapest.key && p.annual !== null && p.coversSends && Math.abs(p.annual - cheapest.annual) < 0.005;
    });
    return {
      key: 'cheapest',
      label: cheapest.name + ' is cheapest · saves ' + pctText(pct, 0) + ' vs ' + anchorName,
      text: cheapest.name + ' is ' + how + ' (' + formatMoney(cheapest.annual) + ' a year) — ' +
        formatMoney(diff) + ' a year less than ' + anchorName + '\u2019s ' + formatMoney(anchor.annual) +
        ' (' + anchor.planLabel + ')' +
        (tie.length ? ', tied with ' + tie.map(function (t) { return t.name; }).join(' and ') : '') + '.'
    };
  }

  function formatMoney(value) {
    if (value === Infinity) return '∞';
    if (value === -Infinity) return '−∞';
    if (value === null || value === undefined || isNaN(value)) return '—';
    var neg = value < 0;
    var abs = Math.abs(value);
    var digits = abs >= 100 || Math.abs(abs - Math.round(abs)) < 0.005 ? 0 : 2;
    var text;
    try {
      text = new Intl.NumberFormat('en-US', {
        style: 'currency', currency: 'USD',
        minimumFractionDigits: digits, maximumFractionDigits: digits
      }).format(abs);
    } catch (e) {
      text = '$' + abs.toFixed(digits);
    }
    return (neg ? '−' : '') + text;
  }

  function formatNumber(value, digits) {
    if (value === Infinity) return '∞';
    if (value === -Infinity) return '−∞';
    if (value === null || value === undefined || isNaN(value)) return '—';
    var d = digits === undefined ? 0 : digits;
    try {
      return new Intl.NumberFormat('en-US', { minimumFractionDigits: d, maximumFractionDigits: d }).format(value);
    } catch (e) {
      return String(Math.round(value));
    }
  }

  function pctText(fraction, digits) {
    if (fraction === null || fraction === undefined || !isFinite(fraction)) return '—';
    return formatNumber(fraction * 100, digits === undefined ? 0 : digits) + '%';
  }

  var API = {
    DEFAULTS: DEFAULTS,
    VENDORS: VENDORS,
    MAILCHIMP_TIERS: MAILCHIMP_TIERS,
    AWEBER_TIERS: AWEBER_TIERS,
    BREVO: BREVO,
    KIT_TIERS: KIT_TIERS,
    normalise: normalise,
    usageOf: usageOf,
    buildPlans: buildPlans,
    compute: compute,
    formatMoney: formatMoney,
    formatNumber: formatNumber,
    formatPercent: pctText
  };

  if (typeof module !== 'undefined' && module.exports) module.exports = API;
  root.NGEM = API;
}(typeof globalThis !== 'undefined' ? globalThis : this));
