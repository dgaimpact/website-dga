// SL-022 self-publishing step (2026-11-29): full article pages at /insights/<slug>, server-
// rendered, so each DGA Impact Inc. article has a real, indexable page on dgaimpact.com itself
// -- the precondition for the per-article un-indexing gate (the Vault copy stays live and
// indexed until THIS page is verified live, 200, and in the sitemap).
//
// Depends on the feed endpoint returning `slug` and `body_html`
// (authority-hub-frontend PR #352) -- until that merges, this always 404s, which is the
// correct, safe state: no article is "self-published" before the data to render it exists.
//
// Article schema: left as a TODO placeholder pending confirmation of the exact JSON-LD shape
// the existing vault.dgaimpact.com article page uses -- see the companion plan doc. Do not
// invent fields; match the Vault page's own schema exactly once confirmed, so the two surfaces
// make identical structured-data claims about the same article.

const { pageShell, escapeHtml, formatDate } = require('../../lib/layout');

const FEED_URL = 'https://app.dgaimpact.com/api/public/dga-insights-feed';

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
    description: article.excerpt || article.title,
    canonical,
    ogImage: article.hero_image_url || undefined,
    ogType: 'article',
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
