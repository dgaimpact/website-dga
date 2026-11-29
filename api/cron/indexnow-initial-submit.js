// IndexNow one-time full-catalog submission (2026-11-29). This is the "one-time submit of the
// current sitemap URLs" this PR asks for -- deliberately a SEPARATE route from the daily
// indexnow-submit cron (which only pings articles published in the last 24h, to avoid resubmitting
// unchanged URLs repeatedly). Not scheduled in vercel.json -- it's meant to be called once by hand
// after this deploys (the key file and route both need to be live first; IndexNow verifies the
// key via a real fetch to the live domain, so this can't do anything useful before then).
//
// Safe to call more than once by accident: IndexNow's own spec treats resubmitting an
// already-indexed URL as fine, this just isn't something that should run on a recurring schedule.
// No auth -- it only submits already-public URLs to IndexNow's own public endpoint using the
// public key file, the same thing anyone could already do by hand with that same public
// information.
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
