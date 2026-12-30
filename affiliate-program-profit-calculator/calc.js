/*!
 * NumberGauge — Affiliate Program Profit Calculator
 * Pure calculation engine. No DOM access. Exposed as globalThis.NGAP for tests.
 *
 * Model (monthly unless stated; "referred customer" = one customer won through the affiliate program):
 *   commissionPerPayment    = price × commissionPct        (or the fixed $ commission)
 *   keepRate                = 1 − refundRate
 *   survivalSum(n, churn)   = Σ_{t=1..n} (1 − churn)^(t−1)  = expected paying months inside n months
 *   lifetimeMonths          = 1 ÷ churn (recurring) · 1 (one-time)
 *   lifetimeRevenue         = keepRate × price × survivalSum(lifetime)
 *   lifetimeGrossProfit     = lifetimeRevenue × margin
 *   commissionMonths        = 1 (one-time / duration 0) · N (duration N) · ∞ (duration lifetime; recurring)
 *   commissionPerCustomer   = keepRate × commissionPerPayment × survivalSum(commissionMonths, churn)
 *   netLtv                  = lifetimeGrossProfit − commissionPerCustomer
 *   referredCustomers       = referredCustomers  or  referredVisits × conversionRate
 *   monthlyGrossProfit      = referredCustomers × lifetimeGrossProfit
 *   monthlyCommission       = referredCustomers × commissionPerCustomer
 *   programCost (month)     = monthlyCommission + softwareCost + fixedCost
 *   monthlyProfit           = monthlyGrossProfit − programCost
 *   programRoi              = monthlyProfit ÷ programCost
 *   affiliateCac            = programCost ÷ referredCustomers
 *   ltvToCac                = lifetimeGrossProfit ÷ affiliateCac
 *   keptPerDollar           = monthlyProfit ÷ monthlyCommission
 *   breakEvenCustomers      = (softwareCost + fixedCost) ÷ netLtv
 *   firstMonthNetCustomer   = keepRate × (price × margin − commissionPerPayment)
 *   firstMonthProfit        = referredCustomers × firstMonthNetCustomer − softwareCost − fixedCost
 *                             (only this month's new customers, first payment only — no renewals)
 *   breakEvenFirstMonth     = (softwareCost + fixedCost) ÷ firstMonthNetCustomer
 *   maxCommissionFirstMonth = price × margin − (softwareCost + fixedCost) ÷ (referredCustomers × keepRate)
 *   recommendTrackingTool   = needsTracking && firstMonthProfit > 0 && monthlyProfit > 0
 *   cohortMonth(t)          = referredCustomers × keepRate × price × margin × q^(t−1)
 *                             − commission in month t − softwareCost − fixedCost
 *   cohort12Profit          = Σ_{t=1..12} cohortMonth(t)
 *   payoutLiability12       = Σ_{t=1..12} commission on this month's cohort
 *
 * Reference prices used on the page:
 *   FirstPromoter — Starter $49/mo ($490/yr), Business $99/mo ($990/yr) · checked 2026-12-19
 *   Rewardful     — Starter $49/mo, Growth $99/mo, Enterprise $149+ · checked 2026-12-19
 *   systeme.io    — Free (2,000 contacts), Startup $17/mo, Webinar $47/mo, Unlimited $97/mo · checked 2026-12-13
 */
(function (root) {
  'use strict';

  var DEFAULTS = {
    billing: 'recurring',
    price: 49,
    marginPct: 80,
    commissionType: 'percent',
    commissionPct: 30,
    commissionFixed: 20,
    commissionDuration: 12,
    volumeMode: 'customers',
    referredCustomers: 25,
    referredVisits: 2500,
    conversionPct: 2,
    softwareCost: 49,
    fixedCost: 100,
    refundPct: 5,
    churnPct: 3.5,
    currency: 'USD'
  };

  var VALID = {
    billing: ['recurring', 'onetime'],
    commissionType: ['percent', 'fixed'],
    volumeMode: ['customers', 'visits']
  };

  var CURRENCY_META = {
    USD: { symbol: '$', locale: 'en-US', code: 'USD' },
    EUR: { symbol: '€', locale: 'de-DE', code: 'EUR' },
    GBP: { symbol: '£', locale: 'en-GB', code: 'GBP' },
    KRW: { symbol: '₩', locale: 'ko-KR', code: 'KRW' }
  };

  function num(value, fallback) {
    if (value === '' || value === null || value === undefined) return fallback === undefined ? 0 : fallback;
    var n = typeof value === 'number' ? value : parseFloat(String(value).replace(/[^0-9.\-]/g, ''));
    return isFinite(n) ? n : (fallback === undefined ? 0 : fallback);
  }

  function clamp(value, min, max) {
    return Math.min(max, Math.max(min, value));
  }

  /** 0 × ∞ is 0 here, not NaN: a zero price or zero commission stays zero. */
  function mul(a, b) {
    if (a === 0 || b === 0) return 0;
    return a * b;
  }

  /** Normalise raw form values into the model (rates as 0–1 fractions). */
  function normalise(input) {
    var i = input || {};
    var billing = VALID.billing.indexOf(i.billing) >= 0 ? i.billing : DEFAULTS.billing;
    var commissionType = VALID.commissionType.indexOf(i.commissionType) >= 0 ? i.commissionType : DEFAULTS.commissionType;
    var volumeMode = VALID.volumeMode.indexOf(i.volumeMode) >= 0 ? i.volumeMode : DEFAULTS.volumeMode;

    var durationRaw = num(i.commissionDuration, DEFAULTS.commissionDuration);
    var duration;
    if (durationRaw < 0) duration = -1;            // lifetime
    else if (durationRaw <= 0) duration = 0;       // one-time (first payment only)
    else duration = Math.round(durationRaw);

    return {
      billing: billing,
      price: Math.max(0, num(i.price, DEFAULTS.price)),
      margin: clamp(num(i.marginPct, DEFAULTS.marginPct), 0, 100) / 100,
      commissionType: commissionType,
      commissionPct: clamp(num(i.commissionPct, DEFAULTS.commissionPct), 0, 100) / 100,
      commissionFixed: Math.max(0, num(i.commissionFixed, DEFAULTS.commissionFixed)),
      commissionDuration: duration,
      volumeMode: volumeMode,
      referredCustomers: Math.max(0, num(i.referredCustomers, DEFAULTS.referredCustomers)),
      referredVisits: Math.max(0, num(i.referredVisits, DEFAULTS.referredVisits)),
      conversion: clamp(num(i.conversionPct, DEFAULTS.conversionPct), 0, 100) / 100,
      softwareCost: Math.max(0, num(i.softwareCost, DEFAULTS.softwareCost)),
      fixedCost: Math.max(0, num(i.fixedCost, DEFAULTS.fixedCost)),
      refund: clamp(num(i.refundPct, DEFAULTS.refundPct), 0, 100) / 100,
      churn: clamp(num(i.churnPct, DEFAULTS.churnPct), 0, 100) / 100,
      currency: (i.currency && CURRENCY_META[i.currency]) ? i.currency : DEFAULTS.currency
    };
  }

  /** Σ_{t=1..months} (1 − churn)^(t−1). months may be Infinity. */
  function survivalSum(months, churn) {
    if (months === Infinity) return churn > 0 ? 1 / churn : Infinity;
    if (months <= 0) return 0;
    if (churn <= 0) return months;
    return (1 - Math.pow(1 - churn, months)) / churn;
  }

  /** All metrics for one normalised model. */
  function model(m) {
    var recurring = m.billing === 'recurring';
    var keepRate = 1 - m.refund;
    var churn = recurring ? m.churn : 0;
    var q = 1 - churn;
    var commissionPerPayment = m.commissionType === 'percent' ? m.price * m.commissionPct : m.commissionFixed;
    var fixedMonthly = m.softwareCost + m.fixedCost;

    var lifetimeMonths = recurring ? (churn > 0 ? 1 / churn : Infinity) : 1;
    var lifetimeSurvival = recurring ? (churn > 0 ? 1 / churn : Infinity) : 1;

    var commissionMonths;
    if (!recurring) commissionMonths = 1;
    else if (m.commissionDuration < 0) commissionMonths = Infinity;
    else if (m.commissionDuration === 0) commissionMonths = 1;
    else commissionMonths = m.commissionDuration;

    var commissionSurvival = recurring ? survivalSum(commissionMonths, churn) : 1;

    var lifetimeRevenue = mul(keepRate * m.price, lifetimeSurvival);
    var lifetimeGrossProfit = mul(lifetimeRevenue, m.margin);
    var commissionPerCustomer = mul(keepRate * commissionPerPayment, commissionSurvival);

    var netLtv;
    if (lifetimeGrossProfit !== Infinity && commissionPerCustomer !== Infinity) {
      netLtv = lifetimeGrossProfit - commissionPerCustomer;
    } else if (lifetimeGrossProfit === Infinity && commissionPerCustomer !== Infinity) {
      netLtv = Infinity;
    } else if (lifetimeGrossProfit !== Infinity && commissionPerCustomer === Infinity) {
      netLtv = -Infinity;
    } else {
      // Both unbounded (no churn, lifetime commission): compare the monthly rates.
      var gpMonth = keepRate * m.price * m.margin;
      var commMonth = keepRate * commissionPerPayment;
      netLtv = gpMonth > commMonth ? Infinity : gpMonth < commMonth ? -Infinity : 0;
    }

    var netRevenueAfterCommission;
    if (lifetimeRevenue !== Infinity) {
      netRevenueAfterCommission = lifetimeRevenue - commissionPerCustomer;
    } else {
      netRevenueAfterCommission = commissionPerCustomer === Infinity ? null : Infinity;
    }

    var commissionShareOfRevenue = (lifetimeRevenue > 0 && lifetimeRevenue !== Infinity)
      ? commissionPerCustomer / lifetimeRevenue
      : null;

    var referred = m.volumeMode === 'visits' ? m.referredVisits * m.conversion : m.referredCustomers;

    var monthlyGrossProfit = mul(referred, lifetimeGrossProfit);
    var monthlyCommission = mul(referred, commissionPerCustomer);
    var programCost = monthlyCommission === Infinity ? Infinity : monthlyCommission + fixedMonthly;

    var monthlyProfit;
    if (monthlyGrossProfit === Infinity && monthlyCommission === Infinity) {
      monthlyProfit = netLtv === Infinity ? Infinity : netLtv === -Infinity ? -Infinity : -fixedMonthly;
    } else if (monthlyGrossProfit === Infinity) {
      monthlyProfit = Infinity;
    } else if (monthlyCommission === Infinity) {
      monthlyProfit = -Infinity;
    } else {
      monthlyProfit = monthlyGrossProfit - monthlyCommission - fixedMonthly;
    }

    var roi;
    if (monthlyProfit === Infinity && programCost === Infinity) {
      roi = Infinity;
    } else if (programCost === Infinity) {
      roi = -Infinity;
    } else if (programCost > 0) {
      roi = monthlyProfit / programCost;
    } else if (monthlyProfit > 0) {
      roi = Infinity;
    } else {
      roi = null;
    }

    var affiliateCac = null;
    if (referred > 0) {
      affiliateCac = monthlyCommission === Infinity ? Infinity : (monthlyCommission + fixedMonthly) / referred;
    }

    var ltvToCac = null;
    if (affiliateCac !== null && affiliateCac > 0) {
      if (affiliateCac === Infinity && lifetimeGrossProfit === Infinity) ltvToCac = null;
      else ltvToCac = lifetimeGrossProfit / affiliateCac;
    }

    var keptPerDollar = null;
    if (monthlyCommission > 0 && monthlyCommission !== Infinity) {
      keptPerDollar = monthlyProfit / monthlyCommission;
    }

    var breakEvenCustomers = null;
    if (netLtv === Infinity) breakEvenCustomers = 0;
    else if (netLtv > 0 && netLtv !== null) breakEvenCustomers = fixedMonthly / netLtv;

    // First month: only the customers won this month, in their first paying month.
    // No renewals from earlier customers are counted here.
    var firstMonthGrossProfit = mul(referred, keepRate * m.price * m.margin);
    var firstMonthCommission = mul(referred, keepRate * commissionPerPayment);
    var firstMonthProfit = firstMonthGrossProfit - firstMonthCommission - fixedMonthly;
    if (Math.abs(firstMonthProfit) < 1e-9) firstMonthProfit = 0;   // 2 × $24.50 − $49 is $0, not $0.00000000000001
    var firstMonthNetPerCustomer = keepRate * (m.price * m.margin - commissionPerPayment);

    // Month-one break-even: referred customers a month needed to cover software + admin
    // when only each customer's first payment is counted.
    var breakEvenCustomersFirstMonth;
    if (firstMonthNetPerCustomer > 0) breakEvenCustomersFirstMonth = fixedMonthly / firstMonthNetPerCustomer;
    else breakEvenCustomersFirstMonth = fixedMonthly <= 0 ? 0 : null;

    // Largest commission per payment that still leaves month one at or above zero
    // at the signup volume entered (null when there are no signups to spread the cost over).
    var maxCommissionPerPaymentFirstMonth = null;
    if (referred > 0 && keepRate > 0) {
      maxCommissionPerPaymentFirstMonth = m.price * m.margin - fixedMonthly / (referred * keepRate);
    }
    var maxCommissionRateFirstMonth = (maxCommissionPerPaymentFirstMonth !== null && m.price > 0)
      ? maxCommissionPerPaymentFirstMonth / m.price
      : null;

    // Paid tracking software is recommended only while the program is in profit on both views
    // (month one and the lifetime average) and there is a commission to track.
    var needsTracking = referred > 0 && commissionPerPayment > 0;
    var recommendTrackingTool = needsTracking && firstMonthProfit > 0 && monthlyProfit > 0;

    // 12-month cohort: the customers that arrive in one month, followed for a year.
    var months = [];
    var cumulative = 0;
    var payoutLiability12 = 0;
    for (var t = 1; t <= 12; t++) {
      var active = recurring ? Math.pow(q, t - 1) : (t === 1 ? 1 : 0);
      var grossT = referred * keepRate * m.price * m.margin * active;
      var commT = t <= commissionMonths ? referred * keepRate * commissionPerPayment * active : 0;
      var netT = grossT - commT - fixedMonthly;
      cumulative += netT;
      payoutLiability12 += commT;
      months.push({
        month: t,
        grossProfit: grossT,
        commission: commT,
        costs: fixedMonthly,
        net: netT,
        cumulative: cumulative
      });
    }

    return {
      currency: m.currency,
      // per referred customer
      commissionPerPayment: commissionPerPayment,
      commissionMonths: commissionMonths,
      commissionPaymentsExpected: commissionSurvival,
      commissionPerCustomer: commissionPerCustomer,
      lifetimeMonths: lifetimeMonths,
      lifetimeRevenue: lifetimeRevenue,
      lifetimeGrossProfit: lifetimeGrossProfit,
      netLtv: netLtv,
      netRevenueAfterCommission: netRevenueAfterCommission,
      commissionShareOfRevenue: commissionShareOfRevenue,
      // first month (this month's new customers, first payment only)
      firstMonthGrossProfit: firstMonthGrossProfit,
      firstMonthCommission: firstMonthCommission,
      firstMonthNetPerCustomer: firstMonthNetPerCustomer,
      firstMonthProfit: firstMonthProfit,
      breakEvenCustomersFirstMonth: breakEvenCustomersFirstMonth,
      maxCommissionPerPaymentFirstMonth: maxCommissionPerPaymentFirstMonth,
      maxCommissionRateFirstMonth: maxCommissionRateFirstMonth,
      needsTracking: needsTracking,
      recommendTrackingTool: recommendTrackingTool,
      // the programme per month
      referredCustomers: referred,
      monthlyGrossProfit: monthlyGrossProfit,
      monthlyCommission: monthlyCommission,
      fixedMonthly: fixedMonthly,
      programCost: programCost,
      monthlyProfit: monthlyProfit,
      roi: roi,
      affiliateCac: affiliateCac,
      ltvToCac: ltvToCac,
      keptPerDollar: keptPerDollar,
      breakEvenCustomers: breakEvenCustomers,
      // this month's cohort over 12 months
      cohortMonths: months,
      cohort12Profit: cumulative,
      payoutLiability12: payoutLiability12,
      cohortTotalCommission: monthlyCommission,
      steadyState12Profit: mul(monthlyProfit, 12)
    };
  }

  function money(value, currency) {
    return formatMoney(value, currency || 'USD', Math.abs(value) >= 100 ? 0 : 2);
  }

  function pctText(fraction, digits) {
    if (fraction === Infinity) return '∞';
    if (fraction === null || fraction === undefined || !isFinite(fraction)) return '—';
    return formatNumber(fraction * 100, digits === undefined ? 0 : digits) + '%';
  }

  /** Plain-language verdict on the programme. */
  function verdictOf(r, m) {
    if (r.referredCustomers <= 0) {
      return {
        key: 'unknown',
        label: 'No signups',
        text: 'Enter the referred customers, or the visits and conversion rate, you expect a month to see what the program returns.'
      };
    }
    if (r.netLtv < 0) {
      return {
        key: 'losing',
        label: 'Losing money',
        text: 'Commission of ' + money(r.commissionPerCustomer, m.currency) + ' per referred customer is more than the ' +
          money(r.lifetimeGrossProfit, m.currency) + ' of gross profit they bring in. Shorten the commission or raise price or margin.'
      };
    }
    if (r.monthlyProfit < 0) {
      var need = r.breakEvenCustomers === null
        ? 'out of reach at this commission'
        : (Math.ceil(r.breakEvenCustomers) === 1
          ? '1 customer a month'
          : formatNumber(Math.ceil(r.breakEvenCustomers), 0) + ' customers a month');
      var needFirst = r.breakEvenCustomersFirstMonth === null
        ? 'out of reach at this price and commission'
        : (Math.ceil(r.breakEvenCustomersFirstMonth) === 1
          ? '1 customer a month'
          : formatNumber(Math.ceil(r.breakEvenCustomersFirstMonth), 0) + ' customers a month');
      return {
        key: 'losing',
        label: 'Losing money',
        text: 'Each referred customer keeps ' + money(r.netLtv, m.currency) + ' after commission over their lifetime and ' +
          money(r.firstMonthNetPerCustomer, m.currency) + ' in month one, but ' +
          formatNumber(r.referredCustomers, r.referredCustomers < 10 ? 1 : 0) + ' a month does not cover ' +
          money(r.fixedMonthly, m.currency) + ' of software and admin. Break-even is ' + needFirst +
          ' in month one, and ' + need + ' on a lifetime basis.'
      };
    }
    if (r.monthlyProfit === Infinity || r.roi === Infinity) {
      return {
        key: 'healthy',
        label: 'Healthy',
        text: 'With no churn a customer pays forever, so the program has no ceiling. Enter a monthly churn rate to get a finite answer.'
      };
    }
    if (r.roi === null) {
      return { key: 'unknown', label: 'No cost entered', text: 'Add the software or admin cost and the customers a month to see the return.' };
    }
    if (r.roi >= 1 && (r.ltvToCac === null || r.ltvToCac >= 3)) {
      return {
        key: 'healthy',
        label: 'Healthy',
        text: (r.firstMonthProfit < 0
          ? 'Month one is down ' + money(r.firstMonthProfit, m.currency) + ' at these signups, but over their lifetime '
          : 'The program returns ') +
          (r.firstMonthProfit < 0 ? 'the program returns ' : '') + pctText(r.roi, 0) + ' on its total cost, and each referred customer brings in ' +
          formatMultiple(r.ltvToCac) + ' the gross profit it costs to win them.'
      };
    }
    if (r.roi >= 0) {
      var why = [];
      if (r.roi < 1) why.push('ROI of ' + pctText(r.roi, 0) + ' is under 100%');
      if (r.ltvToCac !== null && r.ltvToCac < 3) why.push('LTV:CAC of ' + formatMultiple(r.ltvToCac) + ' is under 3×');
      return {
        key: 'thin',
        label: 'Thin margin',
        text: 'The program pays for itself, but ' + (why.length ? why.join(' and ') : 'the margin is thin') +
          '. A slower month or a higher commission rate turns it negative.'
      };
    }
    return {
      key: 'losing',
      label: 'Losing money',
      text: 'The program costs more than the gross profit it returns (' + pctText(r.roi, 0) + ' ROI). Cut the commission, duration or fixed costs, or send more signups.'
    };
  }

  function scenarioFrom(base, key, label, changes) {
    var m = {};
    Object.keys(base).forEach(function (k) { m[k] = base[k]; });
    if (changes.volumeFactor) {
      if (m.volumeMode === 'visits') m.conversion = m.conversion * changes.volumeFactor;
      else m.referredCustomers = m.referredCustomers * changes.volumeFactor;
    }
    if (changes.commissionFactor) {
      if (m.commissionType === 'percent') m.commissionPct = m.commissionPct * changes.commissionFactor;
      else m.commissionFixed = m.commissionFixed * changes.commissionFactor;
    }
    var r = model(m);
    return {
      key: key,
      label: label,
      referredCustomers: r.referredCustomers,
      roi: r.roi,
      monthlyProfit: r.monthlyProfit,
      commissionPerCustomer: r.commissionPerCustomer,
      netLtv: r.netLtv
    };
  }

  function compute(input) {
    var m = normalise(input);
    var base = model(m);
    var out = {};
    Object.keys(base).forEach(function (k) { out[k] = base[k]; });
    out.input = m;
    out.verdict = verdictOf(base, m);
    out.scenarios = [
      { key: 'base', label: 'As entered', referredCustomers: base.referredCustomers, roi: base.roi, monthlyProfit: base.monthlyProfit, commissionPerCustomer: base.commissionPerCustomer, netLtv: base.netLtv },
      scenarioFrom(m, 'volume', '50% fewer signups', { volumeFactor: 0.5 }),
      scenarioFrom(m, 'commission', 'Commission ×1.5', { commissionFactor: 1.5 }),
      scenarioFrom(m, 'both', 'Both (stress test)', { volumeFactor: 0.5, commissionFactor: 1.5 })
    ];
    return out;
  }

  function formatMoney(value, currency, digitsOverride) {
    if (value === Infinity) return '∞';
    if (value === -Infinity) return '−∞';
    if (value === null || value === undefined || isNaN(value)) return '—';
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

  /** "28.6 months", "3.2 years", "∞" */
  function formatMonths(months) {
    if (months === Infinity) return '∞';
    if (months === null || !isFinite(months)) return 'never';
    if (months < 1) return 'under a month';
    if (months < 24) return formatNumber(months, 1) + ' months';
    return formatNumber(months / 12, 1) + ' years';
  }

  /** "5.3×" */
  function formatMultiple(value) {
    if (value === Infinity) return '∞';
    if (value === -Infinity) return '−∞';
    if (value === null || !isFinite(value)) return '—';
    if (Math.abs(value) >= 100) return formatNumber(value) + '×';
    return formatNumber(value, 1) + '×';
  }

  function formatPercent(fraction, digits) {
    return pctText(fraction, digits);
  }

  var API = {
    DEFAULTS: DEFAULTS,
    CURRENCY_META: CURRENCY_META,
    normalise: normalise,
    survivalSum: survivalSum,
    model: model,
    compute: compute,
    verdictOf: verdictOf,
    formatMoney: formatMoney,
    formatNumber: formatNumber,
    formatMonths: formatMonths,
    formatMultiple: formatMultiple,
    formatPercent: formatPercent
  };

  if (typeof module !== 'undefined' && module.exports) module.exports = API;
  root.NGAP = API;
}(typeof globalThis !== 'undefined' ? globalThis : this));
