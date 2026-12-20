# NumberGauge — free calculators for automation, email, subscriptions and affiliates

[![NoLogin Verified](https://nologin.tools/badges/flat.svg)](https://nologin.tools/badge/numbergauge-com "Verified by NoLoginTools.org")
[![Featured on PostYourStartup](https://postyourstartup.com/api/badge/numbergauge?theme=light)](https://postyourstartup.com/startup/numbergauge?ref=badge "Featured on PostYourStartup")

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

**Contact:** hello@numbergauge.com

## Notes

- **Stack:** static HTML, CSS and vanilla JS. No framework, no build step at runtime, no font CDN
  (Inter is self-hosted). Pages make no external requests except two directory badge images
  (NoLogin Verified and PostYourStartup) in the footer.
- **Sharing:** each result can be shared as a link that carries the inputs in the URL query string.
- **Prices:** plan prices quoted on the tool pages are checked by hand and dated on the page.
- **Affiliate links:** some outbound product links are affiliate links and are labelled as such
  where they appear (`rel="sponsored nofollow"`). They never change what the visitor pays.
- **Source layout:** `deploy/prepare.py` in the private working copy builds this static output;
  this repository only holds the published files.

## License

The calculator logic and page code are published for reading and learning. The NumberGauge name and
copy are not licensed for reuse as-is.
