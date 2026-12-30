/*!
 * NumberGauge — Zapier vs Make vs n8n Cloud vs Pabbly Connect cost comparison calculator
 * Pure calculation engine. No DOM access. Exposed as globalThis.NGZC for tests.
 *
 * Reference prices — USD list prices on each vendor's own pricing page, checked 20 December 2026:
 *
 *   Zapier (zapier.com/pricing)
 *     Free            100 tasks/month, two-step Zaps only
 *     Professional    from 750 tasks $29.99/mo billed monthly ($19.99/mo billed annually)
 *                       up to 2,000,000 tasks $5,099/mo monthly ($3,389/mo billed annually)
 *     Team            more expensive per task than Professional (adds 25 seats and SSO); not used
 *     Billing unit    one task per successful action step; triggers and polling are free
 *     Pay-per-task    optional: tasks over a plan's limit are charged at the account's overage
 *                     rate (Zapier Help Center, updated 11 Dec 2026: rate depends on plan and
 *                     billing cycle and is shown in Billing settings; multiplier 1.25× on yearly
 *                     billing and 2.5× on monthly billing, capped at 3× the plan's task limit).
 *                     The dollar rate is account-specific, so this calculator does NOT price it
 *                     and always uses the next flat plan that covers the volume.
 *
 *   Make (make.com/en/pricing)
 *     Free            1,000 credits/month, 2 active scenarios
 *     Core            from $10.59/mo monthly ($9.00/mo billed annually) for 10,000 credits
 *                       up to $214.31/mo ($182.16) for 300,000 credits
 *     Pro             from $18.82/mo ($16.00) for 10,000 credits
 *                       up to $1,268.44/mo ($1,078.18) for 1,500,000 credits
 *     Billing unit    one credit per module action, including the trigger module; routers and
 *                     error-handler modules are free
 *     Extra credits   bought manually in 1,000-credit units, or by auto-purchasing in
 *                     10,000-credit blocks (capped at the plan's own credit count); both cost
 *                     1.25× the plan's per-1,000-credit rate (25% surcharge — Make Help Center
 *                     "Extra credits", updated 29 Oct 2026: "$9 plan, 10,000 credits → 1,000
 *                     extra credits cost $1.125 = 1,000 × $0.0009 × 1.25"). This calculator
 *                     assumes manual 1,000-credit top-ups (only the units the workload needs).
 *
 *   n8n Cloud (n8n.io/pricing)
 *     (no free Cloud plan; 14-day free trial; Community Edition is free to self-host)
 *     Starter         2,500 executions $24/mo billed monthly ($20/mo billed annually)
 *     Pro             10,000 executions $60/mo ($50/mo billed annually)
 *                     50,000 executions $144/mo ($120/mo billed annually)
 *     Billing unit    one execution per workflow run, whatever the number of steps
 *
 *   Pabbly Connect (pabbly.com/connect)
 *     Free            100 tasks/month, two-step workflows
 *     Standard        10,000 tasks $19/mo billed monthly ($16/mo billed yearly); stackable per
 *                     10,000 tasks
 *     Unlimited       unlimited tasks (fair use) $79/mo billed monthly ($69/mo billed yearly)
 *     Billing unit    one task per action step; triggers, filters, routers and formatters are free
 *     Lifetime plans  one-time plans exist (from $349 for 3,000 tasks/month) — not part of the
 *                     monthly comparison
 */
(function (root) {
  'use strict';

  var DEFAULTS = {
    runs: 2000,
    steps: 3,
    workflows: 5,
    retryPct: 5,
    billing: 'annual',
    useFree: true
  };

  var VALID_BILLING = ['annual', 'monthly'];

  /* Make Help Center "Extra credits": extra 1,000-credit bundles cost the plan's per-credit
     rate plus 25% — a $9 / 10,000-credit plan pays $1.125 for 1,000 extra credits. */
  var MAKE_EXTRA_MULTIPLIER = 1.25;

  /* Zapier Professional: [tasks included, $/mo billed monthly, $/mo billed annually] */
  var ZAPIER_TIERS = [
    [750, 29.99, 19.99],
    [1500, 58.50, 39.00],
    [2000, 73.50, 49.00],
    [5000, 133.50, 89.00],
    [10000, 193.50, 129.00],
    [20000, 283.50, 189.00],
    [50000, 433.50, 289.00],
    [100000, 733.50, 489.00],
    [200000, 1149.00, 769.00],
    [300000, 1599.00, 1069.00],
    [400000, 1899.00, 1269.00],
    [500000, 2199.00, 1499.00],
    [750000, 2999.00, 1999.00],
    [1000000, 3299.00, 2199.00],
    [1500000, 4499.00, 2999.00],
    [1750000, 4799.00, 3199.00],
    [2000000, 5099.00, 3389.00]
  ];

  /* Make: [credits/mo, Core $/mo monthly, Core $/mo annual, Pro $/mo monthly, Pro $/mo annual]
     null = that plan is not offered at this credit volume. */
  var MAKE_TIERS = [
    [10000, 10.59, 9.00, 18.82, 16.00],
    [20000, 18.82, 16.00, 34.12, 29.00],
    [40000, 34.12, 29.00, 62.35, 53.00],
    [80000, 64.71, 55.00, 107.06, 91.00],
    [150000, 116.47, 99.00, 180.53, 153.45],
    [300000, 214.31, 182.16, 315.93, 268.54],
    [500000, null, null, 482.67, 410.27],
    [750000, null, null, 678.75, 576.94],
    [1000000, null, null, 880.86, 748.73],
    [1500000, null, null, 1268.44, 1078.18]
  ];

  /* n8n Cloud */
  var N8N_PLANS = [
    { name: 'Starter', cap: 2500, monthly: 24, annual: 20 },
    { name: 'Pro', cap: 10000, monthly: 60, annual: 50 },
    { name: 'Pro', cap: 50000, monthly: 144, annual: 120 }
  ];

  /* Pabbly Connect */
  var PABBLY = {
    freeTasks: 100,
    blockTasks: 10000,
    standardMonthly: 19,
    standardAnnual: 16,
    unlimitedMonthly: 79,
    unlimitedAnnual: 69
  };

  var PROVIDERS = [
    { key: 'zapier', name: 'Zapier' },
    { key: 'make', name: 'Make' },
    { key: 'n8n', name: 'n8n Cloud' },
    { key: 'pabbly', name: 'Pabbly Connect' }
  ];

  function num(value, fallback) {
    if (value === '' || value === null || value === undefined) return fallback === undefined ? 0 : fallback;
    var n = typeof value === 'number' ? value : parseFloat(String(value).replace(/[^0-9.\-]/g, ''));
    return isFinite(n) ? n : (fallback === undefined ? 0 : fallback);
  }

  function clamp(value, min, max) {
    return Math.min(max, Math.max(min, value));
  }

  function ceilUnits(value) {
    if (!isFinite(value) || value <= 0) return 0;
    return Math.ceil(value - 1e-9);
  }

  function normalise(input) {
    var i = input || {};
    var billing = VALID_BILLING.indexOf(i.billing) >= 0 ? i.billing : DEFAULTS.billing;
    var useFree;
    if (typeof i.useFree === 'string') useFree = !(i.useFree === 'false' || i.useFree === '0' || i.useFree === 'no');
    else useFree = i.useFree === undefined ? DEFAULTS.useFree : !!i.useFree;

    return {
      runs: Math.max(0, num(i.runs, DEFAULTS.runs)),
      steps: Math.max(0, Math.round(num(i.steps, DEFAULTS.steps))),
      workflows: Math.max(0, Math.round(num(i.workflows, DEFAULTS.workflows))),
      retryPct: clamp(num(i.retryPct, DEFAULTS.retryPct), 0, 100),
      billing: billing,
      useFree: useFree
    };
  }

  /** Billable volume each platform needs for the same workload. */
  function usage(m) {
    var uplift = 1 + m.retryPct / 100;
    var actionSteps = m.steps;
    var zapierRaw = m.runs * actionSteps * uplift;
    var makeRaw = m.runs * (actionSteps + 1) * uplift;
    var n8nRaw = m.runs * uplift;
    return {
      uplift: uplift,
      zapierTasksRaw: zapierRaw,
      makeCreditsRaw: makeRaw,
      n8nExecutionsRaw: n8nRaw,
      pabblyTasksRaw: zapierRaw,
      zapierTasks: ceilUnits(zapierRaw),
      makeCredits: ceilUnits(makeRaw),
      n8nExecutions: ceilUnits(n8nRaw),
      pabblyTasks: ceilUnits(zapierRaw)
    };
  }

  function wrapper(provider, fields) {
    var out = {
      key: provider.key,
      name: provider.name,
      planLabel: '—',
      monthly: 0,
      annual: 0,
      units: 0,
      unitLabel: 'tasks',
      custom: false,
      free: false,
      note: ''
    };
    Object.keys(fields).forEach(function (k) { out[k] = fields[k]; });
    return out;
  }

  function priceZapier(u, m) {
    var tasks = u.zapierTasks;
    var base = { units: tasks, unitLabel: 'tasks' };
    if (tasks <= 0) {
      return wrapper(PROVIDERS[0], { ...base, planLabel: 'Nothing to run', free: true, monthly: 0, annual: 0 });
    }
    if (m.useFree && tasks <= 100 && m.steps <= 1) {
      return wrapper(PROVIDERS[0], {
        ...base, planLabel: 'Free · 100 tasks', free: true, monthly: 0, annual: 0,
        note: 'Free plan: 100 tasks a month, two-step Zaps only.'
      });
    }
    var found = null;
    for (var i = 0; i < ZAPIER_TIERS.length; i++) {
      if (tasks <= ZAPIER_TIERS[i][0]) { found = ZAPIER_TIERS[i]; break; }
    }
    if (!found) {
      return wrapper(PROVIDERS[0], {
        ...base, planLabel: 'Custom (contact sales)', custom: true, monthly: null, annual: null,
        note: 'More than 2,000,000 tasks a month: Zapier prices this through sales.'
      });
    }
    var monthly = found[1], annualRate = found[2];
    var freeBlocked = m.useFree && tasks <= 100 && m.steps > 1
      ? 'The free plan only runs two-step Zaps (one action), so the cheapest paid plan applies. '
      : (m.useFree && tasks <= 100 && m.workflows > 0 && m.steps <= 1 ? '' : '');
    return wrapper(PROVIDERS[0], {
      ...base,
      planLabel: 'Professional · ' + formatNumber(found[0]) + ' tasks',
      planTasks: found[0],
      monthlyRate: m.billing === 'annual' ? annualRate : monthly,
      monthly: m.billing === 'annual' ? annualRate : monthly,
      annual: (m.billing === 'annual' ? annualRate : monthly) * 12,
      payPerTask: true,
      note: freeBlocked + 'Trigger steps are free; each action step uses one task. Priced at the smallest flat plan that covers ' +
        formatNumber(tasks) + ' tasks. With pay-per-task billing on, tasks above a plan limit are charged at your account\'s overage rate instead (' +
        'Zapier shows the exact rate in Billing settings; its published multiplier is 1.25× the plan\'s per-task rate on yearly billing, 2.5× on monthly, capped at 3× the plan\'s tasks). ' +
        'That rate is account-specific, so no overage dollar amount is included here.'
    });
  }

  function makeTierAt(cap) {
    for (var i = 0; i < MAKE_TIERS.length; i++) if (MAKE_TIERS[i][0] === cap) return MAKE_TIERS[i];
    return null;
  }

  function priceMake(u, m) {
    var credits = u.makeCredits;
    var base = { units: credits, unitLabel: 'credits' };
    if (credits <= 0) {
      return wrapper(PROVIDERS[1], { ...base, planLabel: 'Nothing to run', free: true, monthly: 0, annual: 0 });
    }
    if (m.useFree && credits <= 1000 && m.workflows <= 2) {
      return wrapper(PROVIDERS[1], {
        ...base, planLabel: 'Free · 1,000 credits', free: true, monthly: 0, annual: 0,
        note: 'Free plan: 1,000 credits a month and at most 2 active scenarios.'
      });
    }
    if (m.useFree && credits <= 1000 && m.workflows > 2) {
      // Free plan cannot hold more than 2 active scenarios; fall through to paid.
    }
    var annual = m.billing === 'annual';

    // Candidate A: smallest tier that includes all the credits.
    var tier = null;
    for (var i = 0; i < MAKE_TIERS.length; i++) {
      if (credits <= MAKE_TIERS[i][0]) { tier = MAKE_TIERS[i]; break; }
    }

    function planCost(row, planIdx) {
      // planIdx: 1 = Core, 2 = Pro
      if (planIdx === 1) return annual ? row[2] : row[1];
      return annual ? row[4] : row[3];
    }

    function choosePlan(row) {
      // Cheapest plan available at this tier (Core unless it is not offered).
      if (row[1] !== null && row[2] !== null) return { idx: 1, name: 'Core', monthly: planCost(row, 1) };
      return { idx: 2, name: 'Pro', monthly: planCost(row, 2) };
    }

    if (!tier) {
      // Above the published slider (1,500,000 credits): extrapolate Pro's top per-credit rate.
      var top = MAKE_TIERS[MAKE_TIERS.length - 1];
      var topCost = annual ? top[4] : top[3];
      var over = topCost * (credits / top[0]);
      return wrapper(PROVIDERS[1], {
        ...base,
        planLabel: 'Pro · ' + formatNumber(credits) + ' credits (estimate)',
        monthly: over,
        annual: over * 12,
        note: 'Above 1,500,000 credits Make prices through sales; this is the top Pro rate extended.'
      });
    }

    var best = choosePlan(tier);
    var chosen = { name: best.name, cap: tier[0], cost: best.monthly, extra: 0, extraCost: 0 };

    // Candidate B: the tier below plus extra 1,000-credit bundles at that plan's rate + 25%.
    var idxTier = MAKE_TIERS.indexOf(tier);
    if (idxTier > 0) {
      var below = MAKE_TIERS[idxTier - 1];
      var belowPlan = choosePlan(below);
      var extraUnits = ceilUnits((credits - below[0]) / 1000);
      if (extraUnits > 0) {
        var extraCost = (belowPlan.monthly / (below[0] / 1000)) * extraUnits * MAKE_EXTRA_MULTIPLIER;
        var total = belowPlan.monthly + extraCost;
        if (total < chosen.cost - 1e-9) {
          chosen = { name: belowPlan.name, cap: below[0], cost: total, extra: extraUnits * 1000, extraCost: extraCost };
        }
      }
    }

    var planLabel = chosen.name + ' · ' + formatNumber(chosen.cap) + ' credits' +
      (chosen.extra > 0 ? ' + ' + formatNumber(chosen.extra) + ' extra' : '');
    return wrapper(PROVIDERS[1], {
      ...base,
      planLabel: planLabel,
      planTasks: chosen.cap,
      extraCredits: chosen.extra,
      extraCost: chosen.extraCost,
      monthly: chosen.cost,
      annual: chosen.cost * 12,
      note: 'Make counts the trigger module too: ' + formatNumber(m.steps + 1) +
        ' modules a run. Routers and error-handler modules are free.' +
        (chosen.extra > 0 ? ' Extra credits cost 25% above the plan\'s per-1,000 rate, bought manually in 1,000-credit units or by auto-purchasing in 10,000-credit blocks; both cost the same (Make Help Center: 1,000 extra credits on a $9 / 10,000-credit plan cost $1.125). This estimate assumes manual 1,000-credit top-ups.' : '')
    });
  }

  function priceN8n(u, m) {
    var exec = u.n8nExecutions;
    var base = { units: exec, unitLabel: 'executions' };
    if (exec <= 0) {
      return wrapper(PROVIDERS[2], { ...base, planLabel: 'Nothing to run', free: true, monthly: 0, annual: 0 });
    }
    var plan = null;
    for (var i = 0; i < N8N_PLANS.length; i++) {
      if (exec <= N8N_PLANS[i].cap) { plan = N8N_PLANS[i]; break; }
    }
    if (!plan) {
      return wrapper(PROVIDERS[2], {
        ...base, planLabel: 'Custom (contact sales)', custom: true, monthly: null, annual: null,
        note: 'n8n Cloud Pro tops out at 50,000 executions a month; above that it is a custom plan. Self-hosting n8n Community Edition has no per-execution fee.'
      });
    }
    var rate = m.billing === 'annual' ? plan.annual : plan.monthly;
    return wrapper(PROVIDERS[2], {
      ...base,
      planLabel: plan.name + ' · ' + formatNumber(plan.cap) + ' executions',
      planTasks: plan.cap,
      monthly: rate,
      annual: rate * 12,
      note: 'One run is one execution, however many steps it has. n8n Cloud has no free plan; the Community Edition is free to self-host.'
    });
  }

  function pricePabbly(u, m) {
    var tasks = u.pabblyTasks;
    var base = { units: tasks, unitLabel: 'tasks' };
    if (tasks <= 0) {
      return wrapper(PROVIDERS[3], { ...base, planLabel: 'Nothing to run', free: true, monthly: 0, annual: 0 });
    }
    if (m.useFree && tasks <= PABBLY.freeTasks && m.steps <= 1) {
      return wrapper(PROVIDERS[3], {
        ...base, planLabel: 'Free · 100 tasks', free: true, monthly: 0, annual: 0,
        note: 'Free plan: 100 tasks a month, two-step workflows.'
      });
    }
    var annual = m.billing === 'annual';
    var blockPrice = annual ? PABBLY.standardAnnual : PABBLY.standardMonthly;
    var unlimitedPrice = annual ? PABBLY.unlimitedAnnual : PABBLY.unlimitedMonthly;
    var blocks = Math.ceil(tasks / PABBLY.blockTasks);
    var standardCost = blocks * blockPrice;
    if (standardCost >= unlimitedPrice) {
      return wrapper(PROVIDERS[3], {
        ...base,
        planLabel: 'Unlimited · unlimited tasks',
        monthly: unlimitedPrice,
        annual: unlimitedPrice * 12,
        note: 'Unlimited tasks (fair use) is cheaper than ' + blocks + ' stacked Standard plans at this volume. Triggers and internal steps are free.'
      });
    }
    var freeBlocked = (m.useFree && tasks <= PABBLY.freeTasks && m.steps > 1)
      ? 'The free plan only runs two-step workflows, so the cheapest paid plan applies. '
      : '';
    return wrapper(PROVIDERS[3], {
      ...base,
      planLabel: 'Standard · ' + formatNumber(blocks * PABBLY.blockTasks) + ' tasks' +
        (blocks > 1 ? ' (' + blocks + ' stacked)' : ''),
      planTasks: blocks * PABBLY.blockTasks,
      monthly: standardCost,
      annual: standardCost * 12,
      note: freeBlocked + 'Only action steps count: triggers, filters, routers and formatters are free.'
    });
  }

  function compute(input) {
    var m = normalise(input);
    var u = usage(m);
    var platforms = [priceZapier(u, m), priceMake(u, m), priceN8n(u, m), pricePabbly(u, m)];

    var zapier = platforms[0];

    platforms.forEach(function (p) {
      if (p.annual === null || zapier.annual === null) {
        p.savingsVsZapier = null;
        p.savingsPct = null;
      } else {
        p.savingsVsZapier = zapier.annual - p.annual;
        p.savingsPct = zapier.annual > 0 ? (zapier.annual - p.annual) / zapier.annual : null;
      }
      p.cheapest = false;
    });

    var priced = platforms.filter(function (p) { return p.annual !== null; });
    var cheapest = null;
    priced.forEach(function (p) {
      if (cheapest === null || p.annual < cheapest.annual - 1e-9) cheapest = p;
    });
    var anyVolume = m.runs > 0 && priced.length > 0 && cheapest !== null && (cheapest.annual > 0 || cheapest.free);
    if (anyVolume && cheapest) cheapest.cheapest = true;

    // Sensitivity: same inputs at half, 1×, 2× and 5× the runs.
    var scenarios = [0.5, 1, 2, 5].map(function (factor) {
      var scaled = {};
      Object.keys(m).forEach(function (k) { scaled[k] = m[k]; });
      scaled.runs = (m.runs === '' || m.runs === undefined) ? NaN : num(m.runs, DEFAULTS.runs) * factor;
      if (!isFinite(scaled.runs)) scaled.runs = 0;
      var mm = normalise(scaled);
      var uu = usage(mm);
      var rows = [priceZapier(uu, mm), priceMake(uu, mm), priceN8n(uu, mm), pricePabbly(uu, mm)];
      var low = null;
      rows.forEach(function (r) {
        if (r.annual === null) return;
        if (low === null || r.annual < low.annual - 1e-9) low = r;
      });
      rows.forEach(function (r) { r.cheapest = !!(low && r.key === low.key); });
      return {
        factor: factor,
        label: factor === 0.5 ? 'Half the runs' : factor === 1 ? 'As entered' : factor === 2 ? 'Double the runs' : '5× the runs',
        runs: mm.runs,
        platforms: rows,
        cheapestKey: low ? low.key : null
      };
    });

    var verdict = verdictOf(m, u, platforms, cheapest, zapier);

    return {
      input: m,
      usage: u,
      platforms: platforms,
      zapier: zapier,
      cheapest: cheapest && anyVolume ? cheapest : null,
      cheapestAny: cheapest,
      hasVolume: anyVolume,
      scenarios: scenarios,
      verdict: verdict
    };
  }

  function verdictOf(m, u, platforms, cheapest, zapier) {
    if (m.runs <= 0) {
      return { key: 'unknown', label: 'No runs', text: 'Enter the workflow runs you do in a month to compare what each platform would charge.' };
    }
    if (zapier.annual === null) {
      if (!cheapest) {
        return { key: 'unknown', label: 'Volume too high', text: 'This volume is above every published plan here — ask each vendor for a quote.' };
      }
      return {
        key: 'cheapest',
        label: cheapest.name + ' is the lowest published price',
        text: 'Zapier prices this volume through sales (over 2,000,000 tasks a month). ' + cheapest.name +
          ' is the lowest published plan at ' + formatMoney(cheapest.annual) + ' a year.'
      };
    }
    if (!cheapest) {
      return { key: 'unknown', label: 'No price', text: 'No published plan covers this workload — the vendors price it through sales.' };
    }
    if (cheapest.key === 'zapier') {
      return {
        key: 'zapier',
        label: 'Zapier is cheapest',
        text: 'At this volume Zapier\'s ' + zapier.planLabel + ' plan (' + formatMoney(zapier.monthly) +
          ' a month) is the lowest price of the four.'
      };
    }
    var diff = zapier.annual - cheapest.annual;
    var pct = zapier.annual > 0 ? diff / zapier.annual : 0;
    var how = cheapest.free
      ? 'free on its ' + cheapest.planLabel + ' plan'
      : 'on its ' + cheapest.planLabel + ' plan at ' + formatMoney(cheapest.monthly) + ' a month';
    if (diff <= 0) {
      return {
        key: 'cheapest',
        label: cheapest.name + ' matches Zapier',
        text: cheapest.name + ' is ' + how + ' — the same annual cost as Zapier at this volume.'
      };
    }
    var tie = platforms.filter(function (p) { return p.key !== 'zapier' && p.key !== cheapest.key && p.annual !== null && Math.abs(p.annual - cheapest.annual) < 0.005; });
    return {
      key: 'cheapest',
      label: cheapest.name + ' is cheapest · saves ' + pctText(pct, 0),
      text: cheapest.name + ' is ' + how + ' — ' + formatMoney(diff) + ' a year less than Zapier\'s ' +
        formatMoney(zapier.annual) + ' (' + zapier.planLabel + ')' +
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

  function formatMoneyFine(value) {
    if (value === null || value === undefined || isNaN(value)) return '—';
    var neg = value < 0;
    var abs = Math.abs(value);
    var text;
    try {
      text = new Intl.NumberFormat('en-US', {
        style: 'currency', currency: 'USD', minimumFractionDigits: 2, maximumFractionDigits: 2
      }).format(abs);
    } catch (e) {
      text = '$' + abs.toFixed(2);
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

  /** Compact unit count for table cells: 1.5M, 20K, 8,400 */
  function formatCompact(value) {
    if (value === null || value === undefined || isNaN(value)) return '—';
    if (value >= 1000000) return formatNumber(value / 1000000, value % 1000000 === 0 ? 0 : 1) + 'M';
    if (value >= 10000) return formatNumber(value / 1000, value % 1000 === 0 ? 0 : 1) + 'K';
    return formatNumber(value);
  }

  var API = {
    DEFAULTS: DEFAULTS,
    PROVIDERS: PROVIDERS,
    ZAPIER_TIERS: ZAPIER_TIERS,
    MAKE_TIERS: MAKE_TIERS,
    MAKE_EXTRA_MULTIPLIER: MAKE_EXTRA_MULTIPLIER,
    N8N_PLANS: N8N_PLANS,
    PABBLY: PABBLY,
    normalise: normalise,
    usage: usage,
    compute: compute,
    verdictOf: verdictOf,
    formatMoney: formatMoney,
    formatMoneyFine: formatMoneyFine,
    formatNumber: formatNumber,
    formatPercent: pctText,
    formatCompact: formatCompact
  };

  if (typeof module !== 'undefined' && module.exports) module.exports = API;
  root.NGZC = API;
}(typeof globalThis !== 'undefined' ? globalThis : this));
