// SL-022 Phase 1, AI-crawler/Bing fix (2026-11-29): server-renders the /insights page with real
// article content in the initial HTML response, instead of insights.html's prior client-side
// fetch() + DOM render. A no-JS fetch of the old page returned ~109 words, almost entirely nav/
// footer boilerplate, with "Loading articles..." standing in for every article -- confirmed by a
// real fetch against the PR preview before this fix, not assumed.
//
// Self-publishing step (2026-11-29): cards now link to the article's own page on this domain
// (/insights/<slug>, api/insights/[slug].js) instead of out to vault.dgaimpact.com -- the
// Vault copy stays live and indexed until each dgaimpact.com page is verified live, per the
// per-article gate; nothing about the Vault pages themselves is touched here.
//
// "Load more" no longer re-fetches: ALL articles returned by the feed (up to 20, the feed's own
// current cap) are rendered into the HTML up front, most hidden via a `hidden` attribute. The
// button just removes `hidden` from the next 3, client-side, with no network call -- simpler than
// coordinating a second fetch, and it means every article is already in the crawlable HTML
// regardless of whether a visitor (or a bot) ever clicks the button at all.

const { pageShell, escapeHtml, formatDate } = require('../lib/layout');

const FEED_URL = 'https://app.dgaimpact.com/api/public/dga-insights-feed';
const PAGE_SIZE = 3;

function cardHtml(a, index) {
  const img = a.hero_image_url
    ? `<img src="${escapeHtml(a.hero_image_url)}" alt="${escapeHtml(a.title)}" loading="lazy">`
    : '';
  const hidden = index >= PAGE_SIZE ? ' hidden' : '';
  const href = a.slug ? `/insights/${encodeURIComponent(a.slug)}` : escapeHtml(a.url);
  return `<a class="insight-card" data-card-index="${index}"${hidden} href="${href}">` +
    img +
    `<div class="insight-card-body">` +
      `<div class="insight-card-date">${escapeHtml(formatDate(a.published_at))}</div>` +
      `<div class="insight-card-title">${escapeHtml(a.title)}</div>` +
      `<div class="insight-card-excerpt">${escapeHtml(a.excerpt)}</div>` +
      `<div class="insight-card-link">Read more →</div>` +
    `</div>` +
  `</a>`
}

function gridHtml(articles) {
  if (!articles || articles.length === 0) {
    return '<div class="insights-state">No articles published yet — check back soon.</div>'
  }
  const cards = articles.map((a, i) => cardHtml(a, i)).join('')
  const loadMoreButton = articles.length > PAGE_SIZE
    ? '<div class="insights-load-more"><button type="button" id="insights-load-more-btn">Load more articles</button></div>'
    : ''
  return `<div class="insights-grid" id="insights-grid-inner">${cards}</div><div id="insights-load-more-wrap">${loadMoreButton}</div>`
}

function render(articles) {
  const bodyContent = `
<section class="insights-hero">
  <div class="section-inner">
    <div class="section-label">Insights</div>
    <h1 class="section-title">What DGA Impact is learning about AI visibility</h1>
    <p class="section-desc">Articles from DGA's own monthly Authority Hub™ cycle — the same audit-and-content process we run for every subscriber, applied to ourselves.</p>
  </div>
</section>

<section style="padding-top: 0;">
  <div class="section-inner">
    <div class="insights-intro">
      <p>DGA Impact Inc. runs Authority Hub, a platform that helps professionals build the conditions for being found and cited by AI systems like ChatGPT, Gemini and Perplexity. Our own business goes through the same audit-and-content process our subscribers do: we check what AI systems currently say about us, then publish what we learn. These articles are that record, covering what we're finding and what we're fixing, written as we go.</p>
    </div>
    <div id="insights-root">${gridHtml(articles)}</div>
  </div>
</section>`;

  return pageShell({
    title: 'Insights | DGA Impact Inc.',
    description: 'AI visibility strategy articles from DGA Impact Inc., serving Niagara Falls / Fort Erie, ON.',
    canonical: 'https://www.dgaimpact.com/insights',
    bodyContent,
    extraScript: `
  // No fetch here anymore -- every article is already in the HTML above. "Load more" just
  // reveals the next PAGE_SIZE hidden cards already present in the DOM.
  (function () {
    var PAGE_SIZE = ${PAGE_SIZE};
    var btn = document.getElementById('insights-load-more-btn');
    if (!btn) return;
    btn.addEventListener('click', function () {
      var hiddenCards = document.querySelectorAll('.insight-card[hidden]');
      for (var i = 0; i < Math.min(PAGE_SIZE, hiddenCards.length); i++) {
        hiddenCards[i].removeAttribute('hidden');
      }
      if (document.querySelectorAll('.insight-card[hidden]').length === 0) {
        btn.parentElement.innerHTML = '';
      }
    });
  })();`,
  });
}

module.exports = async (req, res) => {
  let articles = []
  try {
    const feedRes = await fetch(FEED_URL, { signal: AbortSignal.timeout(8000) })
    if (feedRes.ok) {
      const data = await feedRes.json()
      articles = Array.isArray(data.articles) ? data.articles : []
    } else {
      console.error('[insights] feed returned', feedRes.status)
    }
  } catch (err) {
    console.error('[insights] feed fetch failed:', err && err.message)
  }

  res.setHeader('Content-Type', 'text/html; charset=utf-8')
  res.setHeader('Cache-Control', 'public, max-age=0, s-maxage=300, stale-while-revalidate=600')
  res.status(200).send(render(articles))
}
