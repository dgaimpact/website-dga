// IndexNow one-time full-catalog submission (2026-11-29). This is the "one-time submit of the
// current sitemap URLs" this PR asks for -- deliberately a SEPARATE route from the daily
// indexnow-submit cron (which only pings articles published in the last 24h, to avoid resubmitting
// unchanged URLs repeatedly). Not scheduled in vercel.json -- it's meant to be called once by hand
// after this deploys (the key file and route both need to be live first; IndexNow verifies the
// key via a real fetch to the live domain, so this can't do anything useful before then).
//
// DELETE THIS FILE after that one call. Deliberately no auth of its own -- website-dga has no
// existing secret of its own to gate it with, and adding one (e.g. DGA_INTERNAL_KEY) just to
// protect a route meant to run exactly once would outlive its own purpose and couple this repo to
// a key that's currently under a rotation freeze elsewhere. A public URL that can fire IndexNow
// submissions on demand is a real exposure if it stays up indefinitely (repeated anonymous
// triggering could read as abuse to IndexNow, independent of the key itself being public) -- the
// fix is for this route to not exist any more once it's done its one job, not to defend it
// permanently. Trigger it once after merge+deploy, confirm the response, then remove this file in
// a follow-up commit.
const { submitToIndexNow } = require('../../lib/indexnow');
const { fetchRenderableArticles, articleUrl } = require('../../lib/insights-feed');

module.exports = async (req, res) => {
  let articles;
  try {
    articles = await fetchRenderableArticles();
  } catch (err) {
    res.status(502).json({ error: 'feed fetch failed: ' + (err && err.message) });
    return;
  }

  const urls = [
    'https://www.dgaimpact.com/',
    'https://www.dgaimpact.com/insights',
    ...articles.map((a) => articleUrl(a.slug)),
  ];

  const result = await submitToIndexNow(urls);
  if (!result.ok) {
    console.error('[indexnow-initial-submit] failed:', result.error);
    res.status(502).json({ success: false, error: result.error, attempted: urls.length });
    return;
  }

  console.log(`[indexnow-initial-submit] submitted ${result.submitted} URL(s) to IndexNow (one-time full catalog)`);
  res.status(200).json({ success: true, submitted: result.submitted, urls });
};
