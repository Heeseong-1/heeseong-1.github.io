/*!
 * NumberGauge — Subscription LTV & Churn Calculator
 * Pure calculation engine. No DOM access. Exposed as globalThis.OPS for tests.
 *
 * Model (all figures monthly unless stated):
 *   mrr                 = customers × arpu
 *   grossProfitPerCust  = arpu × margin
 *   lifetimeMonths      = 1 / churn                      (churn > 0)
 *   ltv                 = grossProfitPerCust × lifetimeMonths
 *   ltvToCac            = ltv / cac
 *   cacPaybackMonths    = cac / grossProfitPerCust
 *   annualChurn         = 1 − (1 − churn)^12
 *   revenueChurned      = mrr × churn
 *   customersChurned    = customers × churn
 *   retainedCustomers12 = customers × (1 − churn)^12
 *   revenueFromBase12   = mrr × (1 − (1 − churn)^12) / churn   (today's base only, no new sales)
 *
 * Reference prices used on the page (checked 2026-12-13):
 *   systeme.io — Free (2,000 contacts), Startup $17/mo, Webinar $47/mo, Unlimited $97/mo
 *   Tapfiliate — Launch $89/mo ($74/mo billed yearly), Scale $179/mo ($149/mo billed yearly)
 */
(function (root) {
  'use strict';

  var DEFAULTS = {
    customers: 1200,
    arpu: 42,
    churnPct: 3.5,
    marginPct: 80,
    cac: 180,
    currency: 'USD'
  };

  function num(value, fallback) {
    if (value === '' || value === null || value === undefined) return fallback === undefined ? 0 : fallback;
    var n = typeof value === 'number' ? value : parseFloat(String(value).replace(/[^0-9.\-]/g, ''));
    return isFinite(n) ? n : (fallback === undefined ? 0 : fallback);
  }

  function clamp(value, min, max) {
    return Math.min(max, Math.max(min, value));
  }

  /** Normalise raw form values into the model's 0–1 rates. */
  function normalise(input) {
    var i = input || {};
    return {
      customers: Math.max(0, num(i.customers, DEFAULTS.customers)),
      arpu: Math.max(0, num(i.arpu, DEFAULTS.arpu)),
      churn: clamp(num(i.churnPct, DEFAULTS.churnPct), 0, 100) / 100,
      margin: clamp(num(i.marginPct, DEFAULTS.marginPct), 0, 100) / 100,
      cac: Math.max(0, num(i.cac, DEFAULTS.cac)),
      currency: i.currency || DEFAULTS.currency
    };
  }

  /** Economics at a given monthly churn rate (0–1). */
  function economics(m, churn) {
    var mrr = m.customers * m.arpu;
    var grossProfitPerCustomer = m.arpu * m.margin;

    var lifetimeMonths = churn > 0 ? 1 / churn : null;      // null = never churns
    var ltv = lifetimeMonths === null ? null : grossProfitPerCustomer * lifetimeMonths;
    var ltvToCac = (ltv !== null && m.cac > 0) ? ltv / m.cac : null;
    var cacPaybackMonths = grossProfitPerCustomer > 0 ? m.cac / grossProfitPerCustomer : null;

    var annualChurn = 1 - Math.pow(1 - churn, 12);
    var retainedCustomers12 = m.customers * Math.pow(1 - churn, 12);
    var revenueFromBase12 = churn > 0
      ? mrr * (1 - Math.pow(1 - churn, 12)) / churn
      : mrr * 12;

    return {
      mrr: mrr,
      grossProfitPerCustomer: grossProfitPerCustomer,
      lifetimeMonths: lifetimeMonths,
      ltv: ltv,
      ltvToCac: ltvToCac,
      cacPaybackMonths: cacPaybackMonths,
      annualChurn: annualChurn,
      revenueChurnedPerMonth: mrr * churn,
      customersChurnedPerMonth: m.customers * churn,
      retainedCustomers12: retainedCustomers12,
      revenueFromBase12: revenueFromBase12,
      netLtv: ltv === null ? null : ltv - m.cac
    };
  }

  /** Health verdict on standard SaaS benchmarks (3× LTV:CAC, 12-month payback). */
  function verdict(r) {
    if (r.ltv === null) {
      return { key: 'unknown', label: 'No churn entered', text: 'Enter a monthly churn rate to see what a customer is worth.' };
    }
    if (r.ltvToCac !== null && r.ltvToCac < 1) {
      return { key: 'losing', label: 'Losing money', text: 'A customer brings in less gross profit over its life than it costs to win. Either the price or the retention has to move.' };
    }
    if (r.ltvToCac !== null && r.ltvToCac < 3) {
      return { key: 'thin', label: 'Thin', text: 'Under the usual 3× rule of thumb. It can still work — but a small rise in churn turns it negative.' };
    }
    if (r.cacPaybackMonths !== null && r.cacPaybackMonths > 18) {
      return { key: 'slow', label: 'Slow payback', text: 'The ratio looks healthy, but it takes more than 18 months to get the acquisition cost back.' };
    }
    return { key: 'healthy', label: 'Healthy', text: 'Above the 3× rule of thumb with a payback inside 18 months.' };
  }

  function compute(input) {
    var m = normalise(input);
    var base = economics(m, m.churn);

    function scenario(factor, label, note) {
      var churn = clamp(m.churn * factor, 0, 1);
      var e = economics(m, churn);
      return {
        key: label,
        label: label,
        note: note,
        churn: churn,
        lifetimeMonths: e.lifetimeMonths,
        ltv: e.ltv,
        ltvToCac: e.ltvToCac,
        cacPaybackMonths: e.cacPaybackMonths
      };
    }

    return {
      currency: m.currency,
      input: m,
      mrr: base.mrr,
      grossProfitPerCustomer: base.grossProfitPerCustomer,
      lifetimeMonths: base.lifetimeMonths,
      ltv: base.ltv,
      netLtv: base.netLtv,
      ltvToCac: base.ltvToCac,
      cacPaybackMonths: base.cacPaybackMonths,
      annualChurn: base.annualChurn,
      revenueChurnedPerMonth: base.revenueChurnedPerMonth,
      customersChurnedPerMonth: base.customersChurnedPerMonth,
      retainedCustomers12: base.retainedCustomers12,
      revenueFromBase12: base.revenueFromBase12,
      verdict: verdict(base),
      scenarios: [
        scenario(0.5, 'Churn halves', 'Half the churn you entered'),
        scenario(1, 'As entered', 'Your numbers as entered'),
        scenario(1.5, 'Churn 50% worse', 'One and a half times the churn')
      ]
    };
  }

  var CURRENCY_META = {
    USD: { symbol: '$', locale: 'en-US', code: 'USD' },
    EUR: { symbol: '€', locale: 'de-DE', code: 'EUR' },
    GBP: { symbol: '£', locale: 'en-GB', code: 'GBP' },
    KRW: { symbol: '₩', locale: 'ko-KR', code: 'KRW' }
  };

  function formatMoney(value, currency, digitsOverride) {
    var meta = CURRENCY_META[currency] || CURRENCY_META.USD;
    var digits;
    if (typeof digitsOverride === 'number') {
      digits = meta.code === 'KRW' ? 0 : digitsOverride;
    } else {
      digits = meta.code === 'KRW' ? 0 : (Math.abs(value) >= 100 ? 0 : 2);
    }
    try {
      return new Intl.NumberFormat(meta.locale, {
        style: 'currency',
        currency: meta.code,
        minimumFractionDigits: digits,
        maximumFractionDigits: digits
      }).format(value);
    } catch (e) {
      return meta.symbol + Math.round(value);
    }
  }

  function formatNumber(value, digits) {
    var d = digits === undefined ? 0 : digits;
    try {
      return new Intl.NumberFormat('en-US', { minimumFractionDigits: d, maximumFractionDigits: d }).format(value);
    } catch (e) {
      return String(Math.round(value));
    }
  }

  /** "28.6 months", "3.2 years", "never" */
  function formatMonths(months) {
    if (months === null || !isFinite(months)) return 'never';
    if (months < 1) return 'under a month';
    if (months < 24) return formatNumber(months, 1) + ' months';
    return formatNumber(months / 12, 1) + ' years';
  }

  /** "5.3×" */
  function formatMultiple(value) {
    if (value === null || !isFinite(value)) return '—';
    if (value >= 100) return formatNumber(value) + '×';
    return formatNumber(value, 1) + '×';
  }

  var API = {
    DEFAULTS: DEFAULTS,
    CURRENCY_META: CURRENCY_META,
    normalise: normalise,
    economics: economics,
    compute: compute,
    verdict: verdict,
    formatMoney: formatMoney,
    formatNumber: formatNumber,
    formatMonths: formatMonths,
    formatMultiple: formatMultiple
  };

  if (typeof module !== 'undefined' && module.exports) module.exports = API;
  root.OPS = API;
}(typeof globalThis !== 'undefined' ? globalThis : this));
