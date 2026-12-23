# NumberGauge — free calculators for automation, email, subscriptions and affiliates

[![NoLogin Verified](https://nologin.tools/badges/flat.svg)](https://nologin.tools/badge/numbergauge-com "Verified by NoLoginTools.org")
[![Featured on PostYourStartup](https://postyourstartup.com/api/badge/numbergauge?theme=light)](https://postyourstartup.com/startup/numbergauge?ref=badge "Featured on PostYourStartup")
[![Featured on Fazier](https://fazier.com/api/v1//public/badges/launch_badges.svg?badge_type=featured&theme=light)](https://fazier.com "Featured on Fazier")
[![Featured on OpenLaunch](https://openlaunch.co/badge.webp)](https://openlaunch.co "Featured on OpenLaunch")
[![OpenHunts Club Member](https://cdn.openhunts.com/badges/club.webp)](https://openhunts.com "OpenHunts Club")
[![Featured on Toolscase](https://toolscase.com/badge/featured-on-toolscase.svg)](https://toolscase.com/directory "Featured on Toolscase")

Six small calculators for the decisions that are usually made on a feeling. Every one runs
entirely in the browser: no account, no sign-up, no tracking, and no data leaves the page.

**Live site: https://numbergauge.com/**

| Calculator | What it answers | Link |
|---|---|---|
| **Automation payback** | Does this automation / no-code workflow pay for itself, and when? Runs, minutes, hourly cost and error rate in; payback period, break-even runs and 12-month net out. | [Open](https://numbergauge.com/automation-payback-calculator/) |
| **Email list value + subject line check** | What one send is worth, what the list is worth over its lifetime, and whether the subject line survives a phone inbox. | [Open](https://numbergauge.com/email-list-value-calculator/) |
| **SaaS LTV & churn** | LTV on gross margin, LTV:CAC, CAC payback months, and the revenue your churn rate removes every month. | [Open](https://numbergauge.com/saas-ltv-churn-calculator/) |
| **Affiliate program profit** | Commission per referred customer, net LTV after commission, affiliate CAC, LTV:CAC, program ROI, break-even signups and the 12-month payout liability. | [Open](https://numbergauge.com/affiliate-program-profit-calculator/) |
| **Zapier vs Make vs n8n cost** | Monthly runs, action steps, workflows and retry rate in; monthly and annual cost of Zapier, Make, n8n Cloud and Pabbly Connect, and annual savings against Zapier. | [Open](https://numbergauge.com/zapier-vs-make-vs-n8n-cost-calculator/) |
| **Email marketing cost (Mailchimp vs AWeber vs Brevo vs Kit)** | Subscribers and emails per subscriber per month in; monthly and annual cost of Mailchimp Essentials and Standard, AWeber Lite and Plus, Brevo Starter and Kit Creator, and savings against Mailchimp Standard. | [Open](https://numbergauge.com/email-marketing-cost-calculator/) |

### Price-tier pages (30)

Under the two cost calculators there are 30 static price pages, one per tier or list size: 15 for
automation (`/zapier-vs-make-vs-n8n-cost-calculator/zapier-5000-tasks/`, `make-10000-credits/`,
`n8n-2500-executions/`, `pabbly-10000-tasks/` and neighbours) and 15 for email
(`/email-marketing-cost-calculator/mailchimp-5000-subscribers/`, `aweber-10000-subscribers/`,
`kit-5000-subscribers/`, `brevo-20000-emails/` and neighbours). Each page gives the exact price
for that tier, the four- or six-plan comparison at the same workload, the bands around it, and a
share link that opens the calculator with those inputs filled in. They are linked from the
"Prices by tier" / "Prices by list size" section of each calculator and listed in `sitemap.xml`
(37 URLs in total).

**Contact:** hello@numbergauge.com

## Notes

- **Stack:** static HTML, CSS and vanilla JS. No framework, no build step at runtime, no font CDN
  (Inter is self-hosted). Pages make no external requests except the directory badge images
  (NoLogin Verified, PostYourStartup, Fazier, OpenLaunch, OpenHunts, Toolscase) and the
  Cloudflare Web Analytics beacon.
- **Sharing:** each result can be shared as a link that carries the inputs in the URL query string. The two cost calculators (automation and email) also render a one-page summary card — current vs cheapest tool, annual savings and rate, comparison table, `numbergauge.com` watermark — to a PNG on an HTML5 canvas in the browser, with no server round-trip.
- **Prices:** plan prices quoted on the tool pages are checked by hand and dated on the page.
- **Affiliate links:** some outbound product links are affiliate links and are labelled as such
  where they appear (`rel="sponsored nofollow noopener"`). They never change what the visitor pays.
  Partner URLs, enabled flags and disclosure strings live in one place,
  `email-marketing-cost-calculator/affiliates.js`. The email calculator and its 15 price pages use it
  for the shared result card (lowest-priced plan for the inputs entered; no single pick on a tie,
  custom quote or over-cap result), comparison-table row buttons and the "Who should pick which"
  lines, and each click emits a local `affiliate_click` event (provider, page_type, placement,
  subscriber_bucket) through `affiliate-ui.js` — the page sends nothing itself.
- **Source layout:** `deploy/prepare.py` in the private working copy builds this static output;
  this repository only holds the published files.

## License

The calculator logic and page code are published for reading and learning. The NumberGauge name and
copy are not licensed for reuse as-is.
