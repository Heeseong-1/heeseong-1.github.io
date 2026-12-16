/*!
 * NumberGauge — Subject Line Pre-Check
 * Pure rules engine. No DOM access. Exposed as globalThis.SUBJ for tests.
 *
 * It scores a subject line out of 100 (higher is better) against checks that
 * inbox providers and readers actually react to: length and mobile truncation,
 * spam-filter phrases, shouting capitals, punctuation noise, emoji count,
 * deceptive "Re:" prefixes, links, personalisation and preview text.
 *
 * This is a heuristic, not a deliverability test. Inbox placement also depends
 * on sender reputation, authentication (SPF/DKIM/DMARC), list hygiene and how
 * recipients behave with previous mail — none of which a subject line can see.
 */
(function (root) {
  'use strict';

  var DEFAULTS = {
    subject: 'Last chance: 50% off ends tonight (expires in 6 hours)',
    preview: 'Two days left to claim the bundle price.'
  };

  var PHONE_CUT = 38;
  var DESKTOP_CUT = 70;
  var SAFE_MAX = 50;

  // Phrases that commonly trip content filters. Hard = frequently cited in
  // provider guidance and heavy weighting in classic Bayesian filters.
  var HARD_TRIGGERS = [
    'act now', 'apply now', 'buy now', 'call now', 'click here', 'click below',
    'congratulations', 'claim your', 'guaranteed', 'risk free', 'risk-free',
    '100% free', '100% satisfied', 'make money', 'earn extra', 'extra income',
    'no cost', 'no obligation', 'no fees', 'order now', 'winner', 'you have won',
    'prize', 'viagra', 'work from home', 'double your', 'cash bonus', 'wire transfer',
    'password', 'social security', 'pre-approved', 'lowest price', 'best price'
  ];

  var SOFT_TRIGGERS = [
    'free', 'freebie', 'discount', 'sale', 'offer', 'save big', 'save up to',
    'limited time', 'last chance', 'final call', 'today only', 'expires', 'expiring',
    'urgent', 'hurry', 'don\'t miss', 'dont miss', 'exclusive', 'cheap', 'bargain',
    'special promotion', 'promo', 'clearance', 'instantly', 'instant',
    'percent off', '% off', 'half price', 'money back'
  ];

  // Acronyms and short uppercase words that are not shouting.
  var CAPS_ALLOW = [
    'CEO', 'CFO', 'CTO', 'COO', 'FAQ', 'USA', 'UK', 'EU', 'AI', 'SEO', 'ROI',
    'PDF', 'SMS', 'API', 'CRM', 'B2B', 'B2C', 'OK', 'PS', 'II', 'III', 'III',
    'DMARC', 'SPF', 'DKIM', 'Q1', 'Q2', 'Q3', 'Q4', 'HTML', 'CSS', 'URL'
  ];

  var SEVERITY_ORDER = { critical: 0, high: 1, medium: 2, low: 3 };

  function codePoints(str) {
    return Array.from(String(str || ''));
  }

  function length(str) {
    return codePoints(str).length;
  }

  function truncate(str, max) {
    var chars = codePoints(str);
    if (chars.length <= max) return { text: str, cut: false };
    var slice = chars.slice(0, max).join('');
    var lastSpace = slice.lastIndexOf(' ');
    if (lastSpace > max * 0.6) slice = slice.slice(0, lastSpace);
    return { text: slice.replace(/[\s,;:.—-]+$/, ''), cut: true };
  }

  function countEmoji(str) {
    try {
      var matches = String(str).match(/\p{Extended_Pictographic}/gu);
      return matches ? matches.length : 0;
    } catch (e) {
      var fallback = String(str).match(/[\u2600-\u27BF\uD800-\uDBFF][\uDC00-\uDFFF]?/g);
      return fallback ? fallback.length : 0;
    }
  }

  function findPhrases(text, list) {
    var lower = String(text).toLowerCase();
    var found = [];
    list.forEach(function (phrase) {
      if (!phrase) return;
      var needle = phrase.toLowerCase();
      var from = 0;
      while (from <= lower.length) {
        var at = lower.indexOf(needle, from);
        if (at === -1) break;
        var before = at > 0 ? lower.charAt(at - 1) : '';
        var after = lower.charAt(at + needle.length);
        var beforeOk = before === '' || !/[a-z]/.test(before);
        var afterOk = after === '' || !/[a-z]/.test(after);
        if (beforeOk && afterOk) {
          found.push(phrase);
          break;
        }
        from = at + 1;
      }
    });
    return found;
  }

  /** Mechanical clean-up: no rewriting, only what a person can undo by hand. */
  function phoneSafe(subject) {
    var s = String(subject || '').replace(/\s+/g, ' ').trim();
    s = s.replace(/([!?])\1+/g, '$1');
    var trimmed = truncate(s, SAFE_MAX);
    var out = trimmed.text;
    if (trimmed.cut) {
      // Never end inside an unclosed bracket or quote — cut back to before it.
      var opens = (out.match(/\(/g) || []).length;
      var closes = (out.match(/\)/g) || []).length;
      if (opens > closes) {
        out = out.slice(0, out.lastIndexOf('(')).replace(/[\s,;:.—-]+$/, '');
      }
      var quotes = (out.match(/["“]/g) || []).length;
      var openQuote = out.search(/["“][^"”]*$/);
      if (quotes % 2 === 1 && openQuote > -1) {
        out = out.slice(0, openQuote).replace(/[\s,;:.—-]+$/, '');
      }
    }
    if (!trimmed.cut && out === String(subject || '')) return null;
    return { text: out, changed: true, cut: trimmed.cut, length: length(out) };
  }

  function analyze(subject, preview) {
    var text = String(subject || '').replace(/[\u200B-\u200D\uFEFF\u00AD]/g, '');
    var previewText = String(preview || '');
    var len = length(text);
    var words = text.trim() ? text.trim().split(/\s+/).length : 0;
    var issues = [];
    var positives = [];
    var score = 100;

    function issue(id, severity, title, detail, fix, penalty) {
      issues.push({ id: id, severity: severity, title: title, detail: detail, fix: fix });
      score -= penalty;
    }

    /* ---- length ---- */
    var hardChars = codePoints(text).slice(0, 40).join('');
    if (len === 0) {
      issue('empty', 'critical', 'No subject line yet',
        'An empty subject gets the whole email treated as spam by most clients.',
        'Write 30–50 characters that name the one thing inside.', 100);
    } else if (len > DESKTOP_CUT) {
      issue('too-long', 'high', 'Too long for an inbox row',
        len + ' characters. Most desktop inboxes cut around ' + DESKTOP_CUT + ' characters, so the end never gets read.',
        'Cut to ' + SAFE_MAX + ' characters or fewer and keep the hook in the first five words.', Math.min(20, 10 + (len - DESKTOP_CUT)));
    } else if (len > SAFE_MAX) {
      issue('mobile-cut', 'medium', 'Cut off on a phone',
        len + ' characters — a phone inbox shows about ' + PHONE_CUT + ' characters, so the last ' + (len - PHONE_CUT) + ' are hidden on mobile.',
        'Move the promise to the front, or trim to ' + SAFE_MAX + ' characters.', 8);
    } else if (len < 20) {
      issue('too-short', 'low', 'Very short for a subject',
        len + ' characters leaves little room to say what the email is about, and short lines often look like a fragment.',
        'Aim for 30–50 characters.', 5);
    } else {
      positives.push('Fits a phone inbox at ' + len + ' characters');
    }

    /* ---- spam phrases ---- */
    var hard = findPhrases(text, HARD_TRIGGERS);
    var soft = findPhrases(text, SOFT_TRIGGERS);
    if (hard.length) {
      issue('hard-phrases', 'critical', 'Filter-trigger phrases',
        '"' + hard.join('", "') + '" ' + (hard.length > 1 ? 'are' : 'is') + ' on the standard spam-phrase lists. No single phrase gets a mail filtered on its own, but filters score them together with sender reputation — and readers see the pressure.',
        'Say the same thing in your own words — "closing at midnight" instead of "last chance".', Math.min(36, hard.length * 14));
    }
    if (soft.length) {
      issue('soft-phrases', 'medium', 'Sales-pressure words',
        '"' + soft.join('", "') + '" ' + (soft.length > 1 ? 'appear' : 'appears') + ' in the filter lists. One is survivable, several together read as bulk mail.',
        'Keep at most one, and only if the offer really is time-limited.', Math.min(18, soft.length * 6));
    }
    if (!hard.length && !soft.length) positives.push('No spam-list phrases');

    /* ---- shouting ---- */
    var caps = (text.match(/\b[A-Z]{3,}\b/g) || []).filter(function (w) {
      return CAPS_ALLOW.indexOf(w) === -1;
    });
    if (caps.length) {
      issue('caps', caps.length > 1 ? 'high' : 'medium', 'Shouting capitals',
        '"' + caps.join('", "') + '" in full capitals is the single most common reason a subject reads as promotional rather than personal.',
        'Use sentence case, or capitals on one brand word at most.', Math.min(18, caps.length * 8));
    }
    if (/^[^A-Za-z]*[a-z]/.test(text.trim()) && len > 4) {
      issue('lowercase-start', 'low', 'Starts in lower case',
        'A lower-case first letter looks like a casual note, which can help with readers you know well — and looks sloppy to a cold list.',
        'Capitalise the first word unless the informality is deliberate.', 2);
    }

    /* ---- punctuation ---- */
    var bangs = (text.match(/!/g) || []).length;
    if (bangs > 1) {
      issue('bangs', bangs > 2 ? 'high' : 'medium', bangs + ' exclamation marks',
        'Repeated exclamation marks are weighted heavily by filters and read as pressure by people.',
        'Keep one at most — or none and let the words carry it.', Math.min(14, (bangs - 1) * 5));
    }
    var questions = (text.match(/\?/g) || []).length;
    if (questions > 1) {
      issue('questions', 'low', questions + ' question marks',
        'More than one question in a subject splits the reader\'s attention and looks like a template.',
        'Ask one question, if you ask at all.', 4);
    }
    var dollars = (text.match(/\$/g) || []).length;
    if (dollars > 0) {
      issue('currency', 'medium', 'Currency symbol in the subject',
        'A bare "$" is a classic money-spam token, and it also dates the email the moment the price changes.',
        'Put the price in the preview text or the body instead.', Math.min(8, dollars * 4));
    }

    /* ---- emoji ---- */
    var emoji = countEmoji(text);
    if (emoji >= 5) {
      issue('emoji-many', 'high', emoji + ' emoji',
        'Five or more emoji crowd the subject on a phone and push the actual words past the cut.',
        'One emoji at most, and only if it replaces a word.', 10);
    } else if (emoji >= 3) {
      issue('emoji-some', 'medium', emoji + ' emoji',
        'Three or more emoji take space that the promise needs on a phone screen.',
        'Keep one, at the start or end.', 5);
    } else if (emoji === 0) {
      positives.push('No emoji padding');
    }

    /* ---- deceptive / risky patterns ---- */
    if (/^\s*(re|fwd|fw)\s*:/i.test(text)) {
      issue('fake-reply', 'critical', 'Fake reply prefix',
        'A "Re:" or "Fwd:" on a first-time email is a known trick; providers and readers both treat it as deceptive.',
        'Remove the prefix — it costs you trust for one open.', 20);
    }
    if (/(https?:\/\/|www\.|\b[a-z0-9-]+\.(com|net|org|io|co|ly)\b)/i.test(text)) {
      issue('url', 'medium', 'Link in the subject',
        'Raw links in a subject are a phishing signal, and they break the preview on phones.',
        'Move the link into the body.', 8);
    }
    if (/[\u200B-\u200D\uFEFF\u00AD]/.test(String(subject || ''))) {
      issue('hidden-chars', 'medium', 'Invisible characters',
        'Zero-width or soft-hyphen characters are used to dodge keyword filters, and filters know that.',
        'Paste the subject as plain text.', 8);
    }
    if (/\s{2,}/.test(text) || text !== text.trim()) {
      issue('spacing', 'low', 'Stray spacing',
        'Double spaces or a leading space usually survive a copy-paste from a doc and appear in the inbox exactly as typed.',
        'Collapse to single spaces.', 3);
    }
    if (words > 14) {
      issue('wordy', 'low', words + ' words',
        'Past about a dozen words the subject stops being a hook and starts being a paragraph.',
        'Cut to 6–10 words.', 4);
    }

    /* ---- positives ---- */
    if (/\d/.test(text)) positives.push('Contains a number — specifics lift open rates');
    if (/\?\s*$/.test(text)) positives.push('Ends on a question — invites the open');
    if (/\{\{?\s*(first[\s_-]?name|name|subscriber)\s*\}?\}|\[name\]|\[first name\]/i.test(text)) {
      positives.push('Uses a personalisation token');
    }

    /* ---- preview text ---- */
    var previewLen = length(previewText.trim());
    if (previewLen === 0) {
      issue('no-preview', 'low', 'Preview text is empty',
        'Inbox lists show the first line of the email body when the preview text is blank, so you lose the second half of your hook.',
        'Add 40–90 characters that extend the subject rather than repeat it.', 3);
    } else if (previewLen > 140) {
      issue('preview-long', 'low', 'Preview text is long',
        previewLen + ' characters; most clients show about 90–140, then cut.',
        'Front-load it and keep it under 100 characters.', 2);
    } else {
      positives.push('Preview text set (' + previewLen + ' characters)');
    }
    if (previewLen > 10 && previewText.trim().toLowerCase() === text.trim().toLowerCase()) {
      issue('preview-repeat', 'medium', 'Preview repeats the subject',
        'The preview line is the same as the subject, so two visible lines carry one idea.',
        'Use the preview to add the detail the subject had to leave out.', 5);
    }

    score = Math.max(0, Math.min(100, Math.round(score)));

    var grade;
    if (score >= 85) grade = { key: 'send', label: 'Send-ready', note: 'No blocking issues — send it, then watch the open rate on the first hour.' };
    else if (score >= 70) grade = { key: 'good', label: 'Almost there — small fixes', note: 'One or two small changes and this is ready.' };
    else if (score >= 50) grade = { key: 'risky', label: 'Risky — fix before sending', note: 'At least one signal filters and readers both react to.' };
    else grade = { key: 'filtered', label: 'Likely filtered or skipped', note: 'Several strong spam signals at once. Rewrite rather than tweak.' };

    issues.sort(function (a, b) {
      return (SEVERITY_ORDER[a.severity] - SEVERITY_ORDER[b.severity]) ||
        (b.title.length - a.title.length);
    });

    var phone = truncate(text, PHONE_CUT);
    var desktop = truncate(text, DESKTOP_CUT);

    return {
      subject: text,
      preview: previewText,
      length: len,
      words: words,
      score: score,
      grade: grade,
      issues: issues,
      positives: positives,
      counts: {
        hard: hard.length,
        soft: soft.length,
        caps: caps.length,
        emoji: emoji,
        bangs: bangs,
        questions: questions
      },
      matched: { hard: hard, soft: soft, caps: caps },
      phone: { cut: PHONE_CUT, text: phone.text, truncated: phone.cut, hidden: Math.max(0, len - PHONE_CUT) },
      desktop: { cut: DESKTOP_CUT, text: desktop.text, truncated: desktop.cut, hidden: Math.max(0, len - DESKTOP_CUT) },
      phoneSafe: phoneSafe(text),
      sample40: hardChars
    };
  }

  var API = {
    DEFAULTS: DEFAULTS,
    PHONE_CUT: PHONE_CUT,
    DESKTOP_CUT: DESKTOP_CUT,
    SAFE_MAX: SAFE_MAX,
    HARD_TRIGGERS: HARD_TRIGGERS,
    SOFT_TRIGGERS: SOFT_TRIGGERS,
    analyze: analyze,
    truncate: truncate,
    length: length,
    phoneSafe: phoneSafe
  };

  if (typeof module !== 'undefined' && module.exports) module.exports = API;
  root.SUBJ = API;
}(typeof globalThis !== 'undefined' ? globalThis : this));
