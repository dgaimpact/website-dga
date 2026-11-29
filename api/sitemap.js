// Dynamic sitemap (2026-11-29): the static sitemap.xml only ever listed 2 fixed URLs
// (homepage, /insights index) and had no way to keep up with new articles being published.
// This generates it at request time from the same feed, so every article with a real,
// rendered page (article.body_html present) gets its own <url> entry automatically -- no
// article is ever listed here before its page is actually renderable.
//
// Kept as a separate function + rewrite (not a rewrite of the real static sitemap.xml, which
// has been removed) rather than a build step, same "static-Vercel-native, no new framework"
// constraint as api/insights.js.

const FEED_URL = 'https://app.dgaimpact.com/api/public/dga-insights-feed';

function xmlEscape(s) {
  return String(s || '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;');
}

module.exports = async (req, res) => {
  let articles = [];
  try {
    const feedRes = await fetch(FEED_URL, { signal: AbortSignal.timeout(8000) });
    if (feedRes.ok) {
      const data = await feedRes.json();
      articles = Array.isArray(data.articles) ? data.articles : [];
    }
  } catch (err) {
    console.error('[sitemap] feed fetch failed:', err && err.message);
  }

  const articleUrls = articles
    .filter((a) => a.slug && a.body_html) // only articles that actually have a renderable page today
    .map((a) => `  <url>
    <loc>https://www.dgaimpact.com/insights/${xmlEscape(encodeURIComponent(a.slug))}</loc>
    <lastmod>${xmlEscape(new Date(a.published_at).toISOString().slice(0, 10))}</lastmod>
    <changefreq>monthly</changefreq>
    <priority>0.5</priority>
  </url>`)
    .join('\n');

  const xml = `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
  <url>
    <loc>https://www.dgaimpact.com/</loc>
    <changefreq>monthly</changefreq>
    <priority>1.0</priority>
  </url>
  <url>
    <loc>https://www.dgaimpact.com/insights</loc>
    <changefreq>weekly</changefreq>
    <priority>0.6</priority>
  </url>
${articleUrls}
</urlset>
`;

  res.setHeader('Content-Type', 'application/xml; charset=utf-8');
  res.setHeader('Cache-Control', 'public, max-age=0, s-maxage=1800, stale-while-revalidate=3600');
  res.status(200).send(xml);
}
