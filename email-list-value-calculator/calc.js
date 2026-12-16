/*!
 * NumberGauge — Email List Value Calculator
 * Pure calculation engine. No DOM access. Exposed as globalThis.LIST for tests.
 *
 * Model (monthly unless stated):
 *   delivered        = subscribers × delivered rate
 *   opens per send   = delivered × open rate            (context only — not multiplied into revenue)
 *   clicks per send  = delivered × click rate           (click rate is per delivered email, the number an ESP dashboard shows)
 *   orders per send  = clicks × conversion rate
 *   revenue per send = orders × revenue per conversion
 *   monthly revenue  = revenue per send × sends per month
 *   revenue/sub/mo   = monthly revenue ÷ subscribers
 *   list value       = revenue/sub/mo × lifetime months × subscribers
 *   net per month    = monthly revenue − plan cost
 *   coverage         = orders per send ÷ break-even orders per send
 *
 * Opens are deliberately not multiplied into revenue: a click almost always
 * follows an open, so multiplying both would count the same reader twice.
 * The open rate drives the funnel display and the click-to-open ratio instead.
 */
(function (root) {
  'use strict';

  var MONTHS_PER_YEAR = 12;

  var DEFAULTS = {
    subscribers: 5000,
    sendsPerMonth: 4,
    deliveredPct: 99,
    openPct: 40,
    clickPct: 2.5,
    conversionPct: 3,
    revenuePerConversion: 60,
    planCost: 59,
    lifetimeMonths: 18,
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
      subscribers: Math.max(0, num(i.subscribers, DEFAULTS.subscribers)),
      sendsPerMonth: Math.max(0, num(i.sendsPerMonth, DEFAULTS.sendsPerMonth)),
      delivered: clamp(num(i.deliveredPct, DEFAULTS.deliveredPct), 0, 100) / 100,
      openRate: clamp(num(i.openPct, DEFAULTS.openPct), 0, 100) / 100,
      clickRate: clamp(num(i.clickPct, DEFAULTS.clickPct), 0, 100) / 100,
      conversionRate: clamp(num(i.conversionPct, DEFAULTS.conversionPct), 0, 100) / 100,
      revenuePerConversion: Math.max(0, num(i.revenuePerConversion, DEFAULTS.revenuePerConversion)),
      planCost: Math.max(0, num(i.planCost, DEFAULTS.planCost)),
      lifetimeMonths: clamp(num(i.lifetimeMonths, DEFAULTS.lifetimeMonths), 0, 120),
      currency: i.currency || DEFAULTS.currency
    };
  }

  /** Full funnel and money figures at a given conversion rate (0–1). */
  function economics(m, conversionRate) {
    var delivered = m.subscribers * m.delivered;
    var opensPerSend = delivered * m.openRate;
    var clicksPerSend = delivered * m.clickRate;
    var ordersPerSend = clicksPerSend * conversionRate;
    var revenuePerSend = ordersPerSend * m.revenuePerConversion;
    var monthlyRevenue = revenuePerSend * m.sendsPerMonth;
    var monthlyCost = m.planCost;
    var netMonthly = monthlyRevenue - monthlyCost;

    var perSubscriberMonth = m.subscribers > 0 ? monthlyRevenue / m.subscribers : 0;
    var perSubscriberYear = perSubscriberMonth * MONTHS_PER_YEAR;
    var lifetimeValue = perSubscriberMonth * m.lifetimeMonths;
    var listValue = lifetimeValue * m.subscribers;

    return {
      delivered: delivered,
      opensPerSend: opensPerSend,
      clicksPerSend: clicksPerSend,
      ordersPerSend: ordersPerSend,
      revenuePerSend: revenuePerSend,
      monthlyRevenue: monthlyRevenue,
      monthlyCost: monthlyCost,
      netMonthly: netMonthly,
      annualRevenue: monthlyRevenue * MONTHS_PER_YEAR,
      annualNet: netMonthly * MONTHS_PER_YEAR,
      perSubscriberMonth: perSubscriberMonth,
      perSubscriberYear: perSubscriberYear,
      lifetimeValue: lifetimeValue,
      listValue: listValue
    };
  }

  function compute(input) {
    var m = normalise(input);
    var base = economics(m, m.conversionRate);

    // Orders per send needed just to cover the plan.
    var breakEvenOrdersPerSend = (m.sendsPerMonth > 0 && m.revenuePerConversion > 0)
      ? m.planCost / m.sendsPerMonth / m.revenuePerConversion
      : null;

    // Subscriber count at which the list pays for the plan at your current rates.
    var perSubscriberRevenue = base.delivered > 0 && m.subscribers > 0 ? base.monthlyRevenue / m.subscribers : 0;
    var breakEvenSubscribers = perSubscriberRevenue > 0 ? m.planCost / perSubscriberRevenue : null;

    var coverage = breakEvenOrdersPerSend && breakEvenOrdersPerSend > 0
      ? base.ordersPerSend / breakEvenOrdersPerSend
      : null;

    var roiMultiple = m.planCost > 0 ? base.monthlyRevenue / m.planCost : null;
    var costPerSubscriberMonth = m.subscribers > 0 ? m.planCost / m.subscribers : null;
    var clickToOpen = m.openRate > 0 ? m.clickRate / m.openRate : null;

    function scenario(factor, label, note) {
      var rate = clamp(m.conversionRate * factor, 0, 1);
      var e = economics(m, rate);
      return {
        label: label,
        note: note,
        conversionRate: rate,
        monthlyRevenue: e.monthlyRevenue,
        netMonthly: e.netMonthly,
        listValue: e.listValue,
        perSubscriberYear: e.perSubscriberYear
      };
    }

    var warnings = [];
    if (m.clickRate > m.openRate && m.openRate > 0) {
      warnings.push({
        id: 'click-above-open',
        text: 'Your click rate is higher than your open rate. Platforms count clicks against delivered email and opens against delivered email too, so this usually means one of the two figures came from a different report (or a different period). Check the denominator before trusting the numbers below.'
      });
    }
    if (m.revenuePerConversion === 0) {
      warnings.push({
        id: 'no-value',
        text: 'Revenue per conversion is zero, so every revenue figure stays zero. If your goal is sign-ups rather than sales, use the value of one sign-up (for example the price of your cheapest product).'
      });
    }
    if (m.subscribers === 0) {
      warnings.push({ id: 'no-list', text: 'Subscriber count is zero, so there is no list to value yet.' });
    }
    if (m.delivered < 0.90) {
      warnings.push({
        id: 'low-delivery',
        text: 'A delivered rate under 90% means a large share of the list never sees the email. That is usually a list-hygiene or authentication problem (SPF, DKIM, DMARC), not a content one.'
      });
    }

    return {
      currency: m.currency,
      input: m,
      deliveredPerSend: base.delivered,
      opensPerSend: base.opensPerSend,
      clicksPerSend: base.clicksPerSend,
      ordersPerSend: base.ordersPerSend,
      revenuePerSend: base.revenuePerSend,
      monthlyRevenue: base.monthlyRevenue,
      annualRevenue: base.annualRevenue,
      monthlyCost: base.monthlyCost,
      netMonthly: base.netMonthly,
      annualNet: base.annualNet,
      perSubscriberMonth: base.perSubscriberMonth,
      perSubscriberYear: base.perSubscriberYear,
      lifetimeValue: base.lifetimeValue,
      listValue: base.listValue,
      revenuePerThousand: base.perSubscriberMonth * 1000,
      roiMultiple: roiMultiple,
      costPerSubscriberMonth: costPerSubscriberMonth,
      clickToOpen: clickToOpen,
      breakEvenOrdersPerSend: breakEvenOrdersPerSend,
      breakEvenSubscribers: breakEvenSubscribers,
      coverage: coverage,
      warnings: warnings,
      scenarios: [
        scenario(0.5, 'Half the conversion', 'Same list, half the orders per click'),
        scenario(1, 'As entered', 'Your numbers'),
        scenario(1.5, '50% better conversion', 'A better offer or landing page')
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
    if (!isFinite(value)) return '—';
    try {
      return new Intl.NumberFormat('en-US', { minimumFractionDigits: d, maximumFractionDigits: d }).format(value);
    } catch (e) {
      return String(Math.round(value));
    }
  }

  /** Compact money for tiny per-subscriber figures: keeps 3 significant digits below $1. */
  function formatMoneyFine(value, currency) {
    if ((CURRENCY_META[currency] || CURRENCY_META.USD).code === 'KRW') return formatMoney(value, currency, 0);
    var abs = Math.abs(value);
    var digits = abs >= 100 ? 0 : abs >= 10 ? 1 : abs >= 1 ? 2 : abs >= 0.1 ? 3 : 4;
    return formatMoney(value, currency, digits);
  }

  var API = {
    DEFAULTS: DEFAULTS,
    CURRENCY_META: CURRENCY_META,
    normalise: normalise,
    economics: economics,
    compute: compute,
    formatMoney: formatMoney,
    formatMoneyFine: formatMoneyFine,
    formatNumber: formatNumber
  };

  if (typeof module !== 'undefined' && module.exports) module.exports = API;
  root.LIST = API;
}(typeof globalThis !== 'undefined' ? globalThis : this));
