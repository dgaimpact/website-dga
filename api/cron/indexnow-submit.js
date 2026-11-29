// IndexNow submission cron (2026-11-29) -- "ping IndexNow when an /insights article publishes."
// website-dga has no database, no publish webhook, and no persisted "have I seen this slug
// before" state (that would be new infrastructure, out of this PR's scope) -- so this runs on a
// daily schedule (vercel.json's `crons`) and resubmits every CURRENTLY renderable URL every time.
// That's safe, not wasteful in any way IndexNow itself cares about: re-submitting an
// already-indexed URL is explicitly fine per IndexNow's own spec, and the real-world effect is
// that a newly published article gets pinged within at most 24 hours of going live, fully
// self-contained in this repo. A more instant, publish-event-triggered ping would need a small
// webhook call FROM authority-hub-frontend's own publish path -- a separate, cross-repo change,
// flagged here rather than built silently.
//
// Also doubles as the "one-time submit of the current sitemap URLs" this PR asks for -- calling
// this route once by hand does exactly that, using the exact same URL set api/sitemap.js already
// serves (same feed, same `slug && body_html` filter), so IndexNow and the sitemap can never
// disagree about what's actually live.
const { submitToIndexNow } = require('../../lib/indexnow');

const FEED_URL = 'https://app.dgaimpact.com/api/public/dga-insights-feed';

module.exports = async (req, res) => {
  let articles = [];
  try {
    const feedRes = await fetch(FEED_URL, { signal: AbortSignal.timeout(8000) });
    if (feedRes.ok) {
      const data = await feedRes.json();
      articles = Array.isArray(data.articles) ? data.articles : [];
    } else {
      res.status(502).json({ error: `feed returned ${feedRes.status}` });
      return;
    }
  } catch (err) {
    res.status(502).json({ error: 'feed fetch failed: ' + (err && err.message) });
    return;
  }

  const urls = [
    'https://www.dgaimpact.com/',
    'https://www.dgaimpact.com/insights',
    ...articles
      .filter((a) => a.slug && a.body_html) // same renderable-page guarantee as the sitemap
      .map((a) => `https://www.dgaimpact.com/insights/${encodeURIComponent(a.slug)}`),
  ];

  const result = await submitToIndexNow(urls);
  if (!result.ok) {
    console.error('[indexnow-submit] failed:', result.error);
    res.status(502).json({ success: false, error: result.error, attempted: urls.length });
    return;
  }

  console.log(`[indexnow-submit] submitted ${result.submitted} URL(s) to IndexNow`);
  res.status(200).json({ success: true, submitted: result.submitted, urls });
};
