/*! NumberGauge — affiliate link settings (single place to edit)
 *
 * Every outbound button that earns a commission reads its URL, enabled flag,
 * rel attribute and disclosure text from here. The calculator (app.js) and the
 * 15 email price pages (affiliate-ui.js) both load this file.
 *
 * To pause a partner: set enabled: false. Links for that partner are then
 * dropped from the dynamic recommendation card and the row buttons; the rest
 * of the page keeps working.
 *
 * MailerLite: unique tracking link from the MailerLite Partners dashboard
 * (Trackdesk, Default Offer 5e00ad3b-a95c-485b-834f-29305a910e0f), copied on
 * 2026-12-23. Do not add or change query parameters.
 * AWeber: Advocate ID 562975 (link unchanged).
 * Mailchimp, Brevo, Kit: plain pricing pages, no commission.
 */
(function (root) {
  'use strict';

  var PROVIDERS = {
    mailerlite: {
      provider: 'mailerlite',
      name: 'MailerLite',
      url: 'https://www.mailerlite.com/?linkId=lp_170762&sourceId=numbergauge&tenantId=mailerlite',
      enabled: true,
      affiliate: true,
      rel: 'sponsored nofollow noopener',
      disclosure: 'Affiliate link — NumberGauge may earn a commission if you subscribe through it.'
    },
    aweber: {
      provider: 'aweber',
      name: 'AWeber',
      url: 'https://www.aweber.com/easy-email.htm?id=562975',
      enabled: true,
      affiliate: true,
      rel: 'sponsored nofollow noopener',
      disclosure: 'Affiliate link — NumberGauge may earn a commission if you subscribe through it.'
    },
    mailchimp: {
      provider: 'mailchimp',
      name: 'Mailchimp',
      url: 'https://mailchimp.com/pricing/marketing/',
      enabled: true,
      affiliate: false,
      rel: 'noopener',
      disclosure: 'Plain link to Mailchimp’s own pricing page — no commission.'
    },
    brevo: {
      provider: 'brevo',
      name: 'Brevo',
      url: 'https://www.brevo.com/pricing/',
      enabled: true,
      affiliate: false,
      rel: 'noopener',
      disclosure: 'Plain link to Brevo’s own pricing page — no commission.'
    },
    kit: {
      provider: 'kit',
      name: 'Kit',
      url: 'https://kit.com/pricing',
      enabled: true,
      affiliate: false,
      rel: 'noopener',
      disclosure: 'Plain link to Kit’s own pricing page — no commission.'
    }
  };

  root.NG_AFFILIATES = {
    updated: '2026-12-23',
    providers: PROVIDERS,
    disclosure: {
      /* Shown at the top of the calculator result panel and in every result card. */
      ranking: 'We may earn a commission if you sign up through our links. Rankings are based on your inputs, not on commissions.',
      /* Beside an affiliate button. */
      affiliate: 'Affiliate link — NumberGauge may earn a commission if you subscribe through it.',
      /* Beside a plain vendor link. */
      plain: 'Plain link to the vendor’s own pricing page — no commission.',
      /* Outbound links leave this site; the vendor may set its own cookie there. */
      cookie: 'Following a link takes you to the vendor’s site, which may set its own referral cookie. This page sets none.'
    }
  };
}(typeof globalThis !== 'undefined' ? globalThis : this));
