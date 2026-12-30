#!/usr/bin/env node
// verify-insights-beyond-20-articles -- confirms the insights index, sitemap and article-detail
// routes all stay reachable past the feed's old hard .limit(20) (authority-hub-frontend
// app/api/public/dga-insights-feed/route.ts, raised to .limit(500) same day). None of these
// three consumers paginate independently -- each just renders whatever the feed returns -- so
// the only way to catch a regression here is a feed response with MORE than 20 articles, not 10
// or 20. No dependencies, matching this repo's zero-dependency convention.
// Run: node scripts/verify-insights-beyond-20-articles.js

const path = require('path');
const ROOT = path.resolve(__dirname, '..');

let failures = 0;
function check(name, ok, detail) {
  if (!ok) failures++;
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${!ok && detail ? '  — ' + detail : ''}`);
}

const ARTICLE_COUNT = 25; // > 20, the old cap, so a regression back to .limit(20) is caught
function buildFixtureArticles(n) {
  const articles = [];
  for (let i = 1; i <= n; i++) {
    const slug = `fixture-article-${String(i).padStart(2, '0')}`;
    articles.push({
      title: `Fixture Article ${i}`,
      slug,
      excerpt: `Excerpt for fixture article ${i}.`,
      body_html: `<p>Body for fixture article ${i}.</p>`,
      published_at: new Date(2026, 0, i).toISOString(),
      hero_image_url: null,
      url: `https://vault.dgaimpact.com/dga-impact-inc/${slug}`,
    });
  }
  return articles; // oldest-first (i=1 .. i=n ascending dates) -- caller reverses to match the real feed's newest-first order
}

function fakeReqRes(query) {
  const res = {
    _status: 200,
    _headers: {},
    _body: null,
    setHeader(k, v) { this._headers[k] = v; },
    status(code) { this._status = code; return this; },
    send(body) { this._body = body; return this; },
  };
  return { req: { query: query || {} }, res };
}

async function withMockedFetch(articles, fn) {
  const realFetch = global.fetch;
  global.fetch = async (url) => {
    if (String(url).includes('dga-insights-feed')) {
      return { ok: true, json: async () => ({ articles }) };
    }
    throw new Error(`Unexpected fetch in test: ${url}`);
  };
  try {
    return await fn();
  } finally {
    global.fetch = realFetch;
  }
}

function freshRequire(relPath) {
  const full = require.resolve(path.join(ROOT, relPath));
  delete require.cache[full];
  return require(full);
}

async function main() {
  const fixture = buildFixtureArticles(ARTICLE_COUNT).reverse(); // newest-first, matching the real feed's order
  const oldestSlug = fixture[fixture.length - 1].slug; // fixture-article-01 -- the one a 20-cap would have dropped
  const newestSlug = fixture[0].slug;

  check(`fixture has ${ARTICLE_COUNT} articles (> the old 20-article cap)`, fixture.length === ARTICLE_COUNT);
  check('fixture is newest-first', fixture[0].slug === newestSlug && fixture[fixture.length - 1].slug === oldestSlug);

  // ─── Index page (api/insights.js) ───
  await withMockedFetch(fixture, async () => {
    const insightsHandler = freshRequire('api/insights.js');
    const { req, res } = fakeReqRes();
    await insightsHandler(req, res);
    check('index route responded 200', res._status === 200);
    const html = String(res._body || '');
    check(
      `index HTML contains a card for the 21st+ article (${oldestSlug}, which a 20-article cap would have dropped)`,
      html.includes(`/insights/${oldestSlug}`),
    );
    check('index HTML still contains the newest article too', html.includes(`/insights/${newestSlug}`));
    // "Load more" design preserved: articles beyond PAGE_SIZE are present but hidden, not fetched later.
    check(
      `the 21st+ article's card is marked hidden (present in HTML up front, revealed client-side, no redesign)`,
      new RegExp(`data-card-index="${ARTICLE_COUNT - 1}"[^>]*hidden`).test(html),
    );
  });

  // ─── Sitemap (api/sitemap.js) ───
  await withMockedFetch(fixture, async () => {
    const sitemapHandler = freshRequire('api/sitemap.js');
    const { req, res } = fakeReqRes();
    await sitemapHandler(req, res);
    check('sitemap route responded 200', res._status === 200);
    const xml = String(res._body || '');
    const urlCount = (xml.match(/<url>/g) || []).length;
    check(
      `sitemap lists all ${ARTICLE_COUNT} articles plus homepage + /insights (${ARTICLE_COUNT + 2} <url> entries)`,
      urlCount === ARTICLE_COUNT + 2,
      `found ${urlCount}`,
    );
    check(
      `sitemap includes the 21st+ article (${oldestSlug})`,
      xml.includes(`/insights/${encodeURIComponent(oldestSlug)}`),
    );
  });

  // ─── Individual article page (api/insights/[slug].js) ───
  await withMockedFetch(fixture, async () => {
    const slugHandler = freshRequire('api/insights/[slug].js');
    const { req, res } = fakeReqRes({ slug: oldestSlug });
    await slugHandler(req, res);
    check(
      `article page for the 21st+ article (${oldestSlug}) responds 200, not 404`,
      res._status === 200,
      `got ${res._status}`,
    );
    const html = String(res._body || '');
    check('article page body contains that article\'s own content', html.includes(`Body for fixture article ${ARTICLE_COUNT}.`) === false && html.includes('Body for fixture article 1.'));
  });

  console.log(failures === 0 ? '\nAll checks passed.' : `\n${failures} check(s) FAILED.`);
  process.exit(failures === 0 ? 0 : 1);
}

main().catch((e) => {
  console.error('FATAL:', e && e.stack || e);
  process.exit(1);
});
