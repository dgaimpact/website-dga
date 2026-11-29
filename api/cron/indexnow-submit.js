// IndexNow incremental submission cron (2026-11-29, revised same day) -- "ping IndexNow when an
// /insights article publishes."
//
// First version resubmitted every current URL on every daily run. Repeated resubmission of
// unchanged URLs can read as spam to IndexNow, so this now submits only the homepage, the
// /insights index, and articles PUBLISHED in the last 24 hours (by `published_at` -- the only
// timestamp the feed exposes; there is no `updated_at`, so an edit to an already-published
// article can't be detected and re-pinged by this route. That's a real gap, flagged rather than
// silently assumed away: closing it would need the feed to start exposing a last-modified
// timestamp, which is authority-hub-frontend's side, not this repo's).
//
// website-dga still has no database or publish webhook, so "last 24 hours" on a daily schedule is
// the self-contained way to approximate "on publish" without new infrastructure -- a newly
// published article is pinged within at most 24 hours, once, and is not resubmitted again by this
// route afterward. The one-time full-catalog submission this PR also asks for is a SEPARATE route
// (api/cron/indexnow-initial-submit.js), triggered once by hand after this deploys, not a
// property of this daily cron.
const { submitToIndexNow } = require('../../lib/indexnow');
const { fetchRenderableArticles, articleUrl } = require('../../lib/insights-feed');

const ONE_DAY_MS = 24 * 60 * 60 * 1000;

module.exports = async (req, res) => {
  let articles;
  try {
    articles = await fetchRenderableArticles();
  } catch (err) {
    res.status(502).json({ error: 'feed fetch failed: ' + (err && err.message) });
    return;
  }

  const now = Date.now();
  const recentlyPublished = articles.filter((a) => {
    const publishedAt = new Date(a.published_at).getTime();
    return Number.isFinite(publishedAt) && now - publishedAt <= ONE_DAY_MS;
  });

  if (recentlyPublished.length === 0) {
    console.log('[indexnow-submit] nothing published in the last 24h, nothing to submit');
    res.status(200).json({ success: true, submitted: 0, urls: [] });
    return;
  }

  const urls = recentlyPublished.map((a) => articleUrl(a.slug));
  const result = await submitToIndexNow(urls);
  if (!result.ok) {
    console.error('[indexnow-submit] failed:', result.error);
    res.status(502).json({ success: false, error: result.error, attempted: urls.length });
    return;
  }

  console.log(`[indexnow-submit] submitted ${result.submitted} URL(s) published in the last 24h to IndexNow`);
  res.status(200).json({ success: true, submitted: result.submitted, urls });
};
