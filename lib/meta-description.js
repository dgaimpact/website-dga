// Generic meta-description extractor (2026-11-29 follow-up). The original fix for Bing's
// "identical meta descriptions" finding was a hand-curated map for the 9 articles live at the
// time -- correct for those, but every FUTURE article would regress straight back to the same
// boilerplate-opener problem, since the P4 pipeline opens every article's excerpt (and body) with
// the same fixed company sentence. This is the general rule that backs the map: strip the known
// boilerplate opener, then lead with whatever's left (the article's own first substantive
// sentence), truncated to a real meta-description length. The 9 hand-curated entries in
// api/insights/[slug].js still take priority when present -- they read better than anything a
// mechanical rule can produce -- this is the fallback for everything the map doesn't cover.

// Matches an optional leading "DGA Impact Inc. — <short tagline>" fragment (seen repeated right
// before the real boilerplate sentence on some articles) PLUS the boilerplate sentence itself:
// "DGA Impact Inc.(™)? is a/an <role> in <market> specializing in <niche>." Anchored to the start
// of the string -- this only ever strips an OPENING occurrence, never text appearing mid-article.
const BOILERPLATE_RE =
  /^DGA Impact Inc\.™?\s*(?:[—-]\s*[^.]*?(?=DGA Impact Inc\.))?DGA Impact Inc\.™?\s+is\s+an?\s+.+?\.\s*/;
// Covers the (rarer) case where the tagline fragment is absent and the boilerplate sentence is
// the very first thing in the string -- same sentence pattern, no leading tagline to skip.
const BOILERPLATE_RE_SIMPLE = /^DGA Impact Inc\.™?\s+is\s+an?\s+.+?\.\s*/;

/** Removes DGA Impact Inc.'s known fixed opening sentence(s) from the start of a string. Returns
 * the string unchanged if it doesn't start with the boilerplate pattern (never strips mid-text). */
function stripBoilerplateOpener(text) {
  if (!text) return '';
  if (BOILERPLATE_RE.test(text)) return text.replace(BOILERPLATE_RE, '');
  if (BOILERPLATE_RE_SIMPLE.test(text)) return text.replace(BOILERPLATE_RE_SIMPLE, '');
  return text;
}

// Common abbreviations this content actually uses ("St. Catharines" appears in several Niagara-
// region articles) that end in a period without ending the sentence -- a bare ". " scan treats
// every one of these as a false sentence boundary.
const ABBREVIATIONS = new Set(['st', 'mr', 'mrs', 'ms', 'dr', 'inc', 'ltd', 'co', 'corp', 'jr', 'sr', 'vs', 'etc', 'ave', 'rd']);

function endsWithAbbreviation(textBeforePeriod) {
  const word = (textBeforePeriod.match(/([A-Za-z]+)$/) || [])[1];
  return !!word && ABBREVIATIONS.has(word.toLowerCase());
}

/** Truncates to at most maxLen characters without cutting mid-word, preferring to cut at the end
 * of a sentence when one ends in a reasonable range (never a jarring mid-sentence stop if a
 * clean sentence boundary is available, and never mistaking "St." or "Inc." for the end of one).
 * No ellipsis -- a cleanly truncated meta description reads better than one cut off with "...". */
function truncateToSentence(text, maxLen) {
  const trimmed = text.trim();
  if (trimmed.length <= maxLen) return trimmed;
  const window = trimmed.slice(0, maxLen + 1);
  const MIN_LEN = Math.floor(maxLen * 0.5);
  let lastSentenceEnd = -1;
  for (const marker of ['. ', '? ', '! ']) {
    let idx = window.lastIndexOf(marker);
    while (idx > lastSentenceEnd && idx >= MIN_LEN && endsWithAbbreviation(window.slice(0, idx))) {
      idx = window.lastIndexOf(marker, idx - 1);
    }
    if (idx > lastSentenceEnd) lastSentenceEnd = idx;
  }
  if (lastSentenceEnd >= MIN_LEN) return trimmed.slice(0, lastSentenceEnd + 1);
  const lastSpace = window.slice(0, maxLen).lastIndexOf(' ');
  return trimmed.slice(0, lastSpace > 0 ? lastSpace : maxLen).trim();
}

const stripHtml = (html) => String(html || '').replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim();

// The feed truncates `excerpt` to ~200 chars itself and marks the cut with "...": strip that
// before using the text, or it reads as a dangling, mid-word ellipsis in the final description.
const stripTrailingEllipsis = (text) => text.replace(/\s*\.{3,}\s*$/, '').replace(/\s*…\s*$/, '');

// The feed's own excerpt truncation (~200 chars) often leaves too little after the boilerplate
// sentence is stripped to reach a real meta-description length -- prefer the (unbounded) body
// whenever what's left of the excerpt falls meaningfully short of the target, not just when it's
// almost empty.
const MIN_USABLE_LENGTH = 120;
const TARGET_LENGTH = 160;

/** Builds a non-boilerplate meta description for an article. Tries the (short, feed-truncated)
 * excerpt first; if stripping the boilerplate opener leaves too little to be a useful
 * description, falls back to the article body, which is long enough to always have real content
 * after the same boilerplate sentence is removed. Returns null (caller falls back further, e.g.
 * to the title) only if neither source has anything usable -- this should not happen for a real
 * published article, but the function never throws either way. */
function extractMetaDescription(article) {
  if (!article) return null;

  const fromExcerpt = stripTrailingEllipsis(stripBoilerplateOpener(String(article.excerpt || '').trim()));
  if (fromExcerpt.length >= MIN_USABLE_LENGTH) {
    return truncateToSentence(fromExcerpt, TARGET_LENGTH);
  }

  const fromBody = stripBoilerplateOpener(stripHtml(article.body_html));
  if (fromBody.length >= MIN_USABLE_LENGTH) {
    return truncateToSentence(fromBody, TARGET_LENGTH);
  }

  // Neither source had enough left after stripping the boilerplate -- an unusually short
  // excerpt/body, not something stripping should ever force past using a different source
  // (title) that wasn't actually the problem.
  return fromExcerpt || fromBody || null;
}

module.exports = { extractMetaDescription, stripBoilerplateOpener, truncateToSentence };
