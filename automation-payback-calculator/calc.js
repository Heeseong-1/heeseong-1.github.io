/*!
 * NumberGauge — Automation Payback Calculator
 * Pure calculation engine. No DOM access. Exposed as globalThis.OPS for tests.
 *
 * Model (all figures monthly unless stated):
 *   manualHours   = runs × manualMinutes / 60
 *   hoursFreed    = manualHours × timeSaved
 *   laborSaved    = hoursFreed × hourlyCost
 *   errorsAvoided = runs × manualErrorRate × errorReduction
 *   errorSaved    = errorsAvoided × costPerError
 *   grossBenefit  = laborSaved + errorSaved
 *   netBenefit    = grossBenefit − planCost
 *   setupCost     = setupHours × hourlyCost
 *   paybackMonths = setupCost / netBenefit  (never if netBenefit ≤ 0)
 *
 * Plan price references used on the page (checked 2026-12-13):
 *   Make Core — $12/mo, monthly billing, 10,000 credits/mo (make.com/en/pricing)
 *   n8n Starter — €20/mo, billed annually (n8n.io/pricing)
 */
(function (root) {
  'use strict';

  var DAYS_PER_MONTH = 365 / 12; // 30.4167

  var DEFAULTS = {
    runsPerMonth: 400,
    minutesPerRun: 6,
    hourlyCost: 25,
    timeSavedPct: 85,
    setupHours: 12,
    planCost: 20,
    manualErrorPct: 3,
    costPerError: 40,
    errorReductionPct: 70,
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

  /** Normalise raw form values into the model's expected 0–1 rates. */
  function normalise(input) {
    var i = input || {};
    return {
      runsPerMonth: Math.max(0, num(i.runsPerMonth, DEFAULTS.runsPerMonth)),
      minutesPerRun: Math.max(0, num(i.minutesPerRun, DEFAULTS.minutesPerRun)),
      hourlyCost: Math.max(0, num(i.hourlyCost, DEFAULTS.hourlyCost)),
      timeSaved: clamp(num(i.timeSavedPct, DEFAULTS.timeSavedPct), 0, 100) / 100,
      setupHours: Math.max(0, num(i.setupHours, DEFAULTS.setupHours)),
      planCost: Math.max(0, num(i.planCost, DEFAULTS.planCost)),
      manualErrorRate: clamp(num(i.manualErrorPct, DEFAULTS.manualErrorPct), 0, 100) / 100,
      costPerError: Math.max(0, num(i.costPerError, DEFAULTS.costPerError)),
      errorReduction: clamp(num(i.errorReductionPct, DEFAULTS.errorReductionPct), 0, 100) / 100,
      currency: i.currency || DEFAULTS.currency
    };
  }

  /** Monthly economics at a given level of time saved (0–1). */
  function economics(m, timeSaved) {
    var manualHours = m.runsPerMonth * m.minutesPerRun / 60;
    var automatedHours = manualHours * (1 - timeSaved);
    var hoursFreed = manualHours - automatedHours;
    var laborSaved = hoursFreed * m.hourlyCost;

    var manualErrors = m.runsPerMonth * m.manualErrorRate;
    var errorsAfter = manualErrors * (1 - m.errorReduction);
    var errorsAvoided = manualErrors - errorsAfter;
    var errorSaved = errorsAvoided * m.costPerError;

    var grossBenefit = laborSaved + errorSaved;
    var netBenefit = grossBenefit - m.planCost;
    var setupCost = m.setupHours * m.hourlyCost;

    var paybackMonths = netBenefit > 0 ? setupCost / netBenefit : null;
    var paybackDays = paybackMonths === null ? null : paybackMonths * DAYS_PER_MONTH;
    var paybackRuns = netBenefit > 0 ? (paybackMonths * m.runsPerMonth) : null;

    // Cost of one automated run once the plan is paid for (labour + residual errors, plan excluded)
    var automatedCostPerRun = m.runsPerMonth > 0
      ? (automatedHours * m.hourlyCost + errorsAfter * m.costPerError) / m.runsPerMonth
      : 0;

    return {
      manualHours: manualHours,
      automatedHours: automatedHours,
      hoursFreed: hoursFreed,
      laborSaved: laborSaved,
      manualErrors: manualErrors,
      errorsAvoided: errorsAvoided,
      errorSaved: errorSaved,
      grossBenefit: grossBenefit,
      netBenefit: netBenefit,
      setupCost: setupCost,
      paybackMonths: paybackMonths,
      paybackDays: paybackDays,
      paybackRuns: paybackRuns,
      automatedCostPerRun: automatedCostPerRun
    };
  }

  /**
   * Full result set for the page.
   * scenarios: time saved at 50%, 100% and 130% of the user's assumption (capped at 100%).
   */
  function compute(input) {
    var m = normalise(input);
    var base = economics(m, m.timeSaved);

    // Runs per month at which the plan pays for itself (labour + error savings only).
    var perRunBenefit =
      (m.minutesPerRun / 60) * m.timeSaved * m.hourlyCost +
      m.manualErrorRate * m.errorReduction * m.costPerError;
    var breakEvenRuns = perRunBenefit > 0 ? m.planCost / perRunBenefit : null;

    var twelveMonthNet = base.netBenefit * 12 - base.setupCost;
    var twelveMonthRoi = base.setupCost > 0 ? (twelveMonthNet / base.setupCost) * 100 : null;

    function scenario(factor, label, note) {
      var saved = clamp(m.timeSaved * factor, 0, 1);
      var e = economics(m, saved);
      return {
        key: label,
        label: label,
        note: note,
        timeSaved: saved,
        netBenefit: e.netBenefit,
        paybackDays: e.paybackDays,
        twelveMonthNet: e.netBenefit * 12 - e.setupCost
      };
    }

    return {
      currency: m.currency,
      input: m,
      manualHoursPerMonth: base.manualHours,
      automatedHoursPerMonth: base.automatedHours,
      hoursFreedPerMonth: base.hoursFreed,
      hoursFreedPerYear: base.hoursFreed * 12,
      laborSaved: base.laborSaved,
      errorSaved: base.errorSaved,
      grossBenefit: base.grossBenefit,
      netBenefit: base.netBenefit,
      setupCost: base.setupCost,
      paybackMonths: base.paybackMonths,
      paybackDays: base.paybackDays,
      paybackRuns: base.paybackRuns,
      twelveMonthNet: twelveMonthNet,
      twelveMonthRoi: twelveMonthRoi,
      breakEvenRunsPerMonth: breakEvenRuns,
      automatedCostPerRun: base.automatedCostPerRun,
      manualCostPerRun: m.runsPerMonth > 0 ? (m.manualErrorRate * m.costPerError) + (m.minutesPerRun / 60) * m.hourlyCost : 0,
      scenarios: [
        scenario(0.5, 'Conservative', 'Half the time saving you expect'),
        scenario(1, 'As assumed', 'Your numbers as entered'),
        scenario(1.3, 'Optimistic', '30% better than you expect')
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

  /** "23 days", "4.2 months", "over 10 years" */
  function formatPayback(days) {
    if (days === null || !isFinite(days)) return 'never';
    if (days <= 0) return 'immediately';
    if (days < 1) return 'under a day';
    if (days < 45) return formatNumber(days) + (days < 2 ? ' day' : ' days');
    var months = days / DAYS_PER_MONTH;
    if (months < 24) return formatNumber(months, 1) + ' months';
    return formatNumber(months / 12, 1) + ' years';
  }

  var API = {
    DEFAULTS: DEFAULTS,
    CURRENCY_META: CURRENCY_META,
    normalise: normalise,
    economics: economics,
    compute: compute,
    formatMoney: formatMoney,
    formatNumber: formatNumber,
    formatPayback: formatPayback
  };

  if (typeof module !== 'undefined' && module.exports) module.exports = API;
  root.OPS = API;
}(typeof globalThis !== 'undefined' ? globalThis : this));
