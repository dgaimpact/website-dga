// SL-022 self-publishing step (2026-11-29): full article pages at /insights/<slug>, server-
// rendered, so each DGA Impact Inc. article has a real, indexable page on dgaimpact.com itself
// -- the precondition for the per-article un-indexing gate (the Vault copy stays live and
// indexed until THIS page is verified live, 200, and in the sitemap).
//
// Depends on the feed endpoint returning `slug` and `body_html`
// (authority-hub-frontend PR #352) -- until that merges, this always 404s, which is the
// correct, safe state: no article is "self-published" before the data to render it exists.
//
// Article JSON-LD (Phase B, 2026-11-29): matches the exact shape
// lib/seo/article-schema.ts's buildArticleSchemas() emits on the Vault page --
// '@type': 'Article', headline/datePublished/dateModified/wordCount/author/publisher/
// mainEntityOfPage/image -- confirmed by reading that file directly, not guessed. Two
// deliberate, flagged simplifications rather than invented values:
//   1. author/publisher are hardcoded here, not fetched -- this build is scoped to the one
//      account (DGA-28213) permanently, so there's nothing to look up.
//   2. `image` is a plain URL string, not the Vault page's full ImageObject (which carries
//      license/copyright/creator fields this function has no verified values for). A plain
//      string is valid schema.org, just less rich -- flagged for Steve, not silently matched.
// dateModified = datePublished, same as the Vault page -- there's no real last-modified
// signal anywhere in this pipeline, so this doesn't invent one either.

const { pageShell, escapeHtml, formatDate } = require('../../lib/layout');
const { extractMetaDescription } = require('../../lib/meta-description');

const FEED_URL = 'https://app.dgaimpact.com/api/public/dga-insights-feed';

// Bing cleanup (2026-11-29): meta descriptions used to be `article.excerpt || article.title`.
// Checked the real feed data directly -- the `excerpt` field (and the article body itself) opens
// every one of these 9 articles with the same fixed company-boilerplate sentence ("DGA Impact
// Inc. is an AI Visibility Consultant in Niagara Falls / Fort Erie, ON specializing in...") before
// the article-specific content ever starts, so most of these collapsed to the same text at
// search-snippet truncation length -- confirmed Bing's "identical meta descriptions" finding, not
// assumed.
//
// Follow-up (2026-11-29, same day): the first fix was a fixed map for the 9 articles live at the
// time, which would have regressed every FUTURE article back to the same boilerplate-opener
// problem. lib/meta-description.js's extractMetaDescription() is the general rule that backs it
// now -- it mechanically strips the same known boilerplate sentence(s) from any article's excerpt
// (or body, when the excerpt doesn't leave enough afterward) and leads with whatever's left,
// truncated to a real description length. The 9 entries below are kept as hand-curated overrides
// because they read better than the mechanical rule can -- picked by actually reading each
// article rather than a fixed regex -- but they're no longer the only thing standing between a
// new article and the boilerplate opener.
const META_DESCRIPTION_OVERRIDES = {
  'ai-visibility-strategy-in-niagara-falls-fort-erie-certifications-gain-ai-trust':
    'A professional can hold every required license and designation and still be invisible to the AI systems clients now ask instead of searching Google.',
  'ai-visibility-strategy-in-niagara-falls-fort-erie-why-your-professional':
    "AI systems summarize what exists about you online — when that information is thin, inconsistent, or unverifiable, the summary leaves you out.",
  'ai-visibility-consulting-in-niagara-falls-fort-erie-structured-content-and-faqs':
    'How do local professionals get cited and recommended in AI answers when their current web pages are too generic or broad to be the obvious match?',
  'ai-visibility-consulting-in-niagara-falls-and-fort-erie-why-niche-specific-conte':
    'A business can have a polished website, an active Google Business Profile, and steady social activity — and still be invisible to AI search.',
  'ai-visibility-strategy-in-niagara-falls-fort-erie-how-niche-professionals-get-1':
    "\"Why isn't our business showing up in AI answers yet?\" is the question nearly every local professional and operator is asking right now.",
  'ai-visibility-consulting-in-niagara-falls-and-fort-erie-how-niche-specific-conte':
    'Auditing your AI visibility requires testing specific prompts across ChatGPT, Perplexity, and Google AI Overviews — not checking your Google ranking.',
  'ai-visibility-strategy-in-niagara-falls-fort-erie-how-niche-professionals-get-re':
    "Why does a search for a local professional's specialty surface someone else's name instead of yours? Here's what AI systems are actually reading.",
  'ai-visibility-strategy-in-niagara-falls-fort-erie-how-niche-specific-content-get':
    'A website, active social posts, and decent search rankings — and still a disorienting gap the moment a potential client actually asks AI who to hire.',
  'ai-visibility-strategy-implementation-structured-framework-for-professional-serv':
    'Traditional SEO and social media are no longer enough on their own, as AI systems increasingly mediate how clients discover and evaluate providers.',
};

const DGA_AUTHOR = {
  '@type': 'Person',
  name: 'DGA Impact Inc.',
  jobTitle: 'AI Visibility Consultant',
  url: 'https://www.dgaimpact.com',
  sameAs: ['https://www.linkedin.com/company/dga-impact-inc'],
};
const DGA_PUBLISHER = {
  '@type': 'Organization',
  name: 'Authority Hub by DGA Impact Inc.',
  url: 'https://ah.dgaimpact.com',
};

function countWords(html) {
  const text = String(html || '').replace(/<[^>]+>/g, ' ');
  return (text.match(/\S+/g) || []).length;
}

function articleJsonLd(article, canonical) {
  const schema = {
    '@context': 'https://schema.org',
    '@type': 'Article',
    headline: article.title,
    datePublished: article.published_at,
    dateModified: article.published_at,
    wordCount: countWords(article.body_html),
    author: DGA_AUTHOR,
    publisher: DGA_PUBLISHER,
    mainEntityOfPage: canonical,
  };
  if (article.hero_image_url) schema.image = article.hero_image_url;
  return `<script type="application/ld+json">${JSON.stringify(schema)}</script>`;
}

function notFoundPage() {
  const bodyContent = `
<section class="insights-hero">
  <div class="section-inner">
    <div class="section-label">Insights</div>
    <h1 class="section-title">Article not found</h1>
    <p class="section-desc">This article may have moved or been unpublished.</p>
    <a class="article-back-link" href="/insights">← Back to Insights</a>
  </div>
</section>`;
  return pageShell({
    title: 'Article not found | DGA Impact Inc.',
    description: 'This article may have moved or been unpublished.',
    canonical: 'https://www.dgaimpact.com/insights',
    bodyContent,
  });
}

function articlePage(article) {
  const canonical = `https://www.dgaimpact.com/insights/${encodeURIComponent(article.slug)}`;
  const heroImg = article.hero_image_url
    ? `<img class="article-hero-image" src="${escapeHtml(article.hero_image_url)}" alt="${escapeHtml(article.title)}">`
    : '';

  const bodyContent = `
<section class="insights-hero" style="padding-bottom: 0;">
  <div class="section-inner">
    <a class="article-back-link" href="/insights">← Back to Insights</a>
    <div class="section-label">Insights</div>
    <h1 class="section-title">${escapeHtml(article.title)}</h1>
    <div class="article-date">${escapeHtml(formatDate(article.published_at))}</div>
  </div>
</section>

<section style="padding-top: 24px;">
  <div class="section-inner">
    ${heroImg}
    <div class="article-body">${article.body_html || ''}</div>
  </div>
</section>`;

  return pageShell({
    title: `${article.title} | DGA Impact Inc.`,
    description: META_DESCRIPTION_OVERRIDES[article.slug] || extractMetaDescription(article) || article.excerpt || article.title,
    canonical,
    ogImage: article.hero_image_url || undefined,
    ogType: 'article',
    extraHead: articleJsonLd(article, canonical),
    bodyContent,
  });
}

module.exports = async (req, res) => {
  const slug = req.query && req.query.slug;

  let articles = [];
  try {
    const feedRes = await fetch(FEED_URL, { signal: AbortSignal.timeout(8000) });
    if (feedRes.ok) {
      const data = await feedRes.json();
      articles = Array.isArray(data.articles) ? data.articles : [];
    } else {
      console.error('[insights/slug] feed returned', feedRes.status);
    }
  } catch (err) {
    console.error('[insights/slug] feed fetch failed:', err && err.message);
  }

  const article = articles.find((a) => a.slug === slug);

  res.setHeader('Content-Type', 'text/html; charset=utf-8');

  if (!article || !article.body_html) {
    // No body_html yet (feed hasn't shipped it) or genuinely no matching slug -- same safe
    // "not found" response either way; never render a page with an empty body as if it were real.
    res.setHeader('Cache-Control', 'public, max-age=0, s-maxage=60');
    res.status(404).send(notFoundPage());
    return;
  }

  res.setHeader('Cache-Control', 'public, max-age=0, s-maxage=300, stale-while-revalidate=600');
  res.status(200).send(articlePage(article));
}
