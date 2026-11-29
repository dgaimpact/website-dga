// IndexNow (2026-11-29) -- notifies Bing (and any other participating engine) the moment a URL
// is added/changed/published, instead of waiting for the next crawl. The key is PUBLIC BY DESIGN
// (served as a plain .txt file at the site root, proving domain ownership the same way a DNS
// TXT record would) -- it is not a secret and is never read from an env var or anywhere
// sensitive.
const INDEXNOW_KEY = '0ffb6df044e3c50546f5f18dbcaf8bdc';
const INDEXNOW_HOST = 'www.dgaimpact.com';
const INDEXNOW_ENDPOINT = 'https://api.indexnow.org/indexnow';

/** Submits one or more absolute URLs to IndexNow in a single call. Never throws -- a failed ping
 * must never break the page/cron that triggered it; the caller logs and moves on. */
async function submitToIndexNow(urls) {
  const urlList = Array.isArray(urls) ? urls : [urls];
  if (urlList.length === 0) return { ok: true, submitted: 0 };
  try {
    const res = await fetch(INDEXNOW_ENDPOINT, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json; charset=utf-8' },
      body: JSON.stringify({
        host: INDEXNOW_HOST,
        key: INDEXNOW_KEY,
        keyLocation: `https://${INDEXNOW_HOST}/${INDEXNOW_KEY}.txt`,
        urlList,
      }),
      signal: AbortSignal.timeout(8000),
    });
    // IndexNow returns 200 (processed) or 202 (accepted) on success per its own spec.
    if (res.status === 200 || res.status === 202) {
      return { ok: true, submitted: urlList.length };
    }
    const body = await res.text().catch(() => '');
    return { ok: false, submitted: 0, error: `IndexNow returned ${res.status}: ${body.slice(0, 200)}` };
  } catch (err) {
    return { ok: false, submitted: 0, error: err && err.message };
  }
}

module.exports = { submitToIndexNow, INDEXNOW_KEY, INDEXNOW_HOST };
