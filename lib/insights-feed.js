// Shared feed fetch + the one renderable-page guarantee every consumer (sitemap, IndexNow) must
// agree on: an article only counts as "live" once it has both `slug` and `body_html`. Kept here
// so the IndexNow routes can't drift from that rule independently of api/sitemap.js.
const FEED_URL = 'https://app.dgaimpact.com/api/public/dga-insights-feed';

async function fetchRenderableArticles() {
  const res = await fetch(FEED_URL, { signal: AbortSignal.timeout(8000) });
  if (!res.ok) throw new Error(`feed returned ${res.status}`);
  const data = await res.json();
  const articles = Array.isArray(data.articles) ? data.articles : [];
  return articles.filter((a) => a.slug && a.body_html);
}

const articleUrl = (slug) => `https://www.dgaimpact.com/insights/${encodeURIComponent(slug)}`;

module.exports = { fetchRenderableArticles, articleUrl, FEED_URL };
