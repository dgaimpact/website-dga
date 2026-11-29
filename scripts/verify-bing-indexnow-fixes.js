#!/usr/bin/env node
// verify-bing-indexnow-fixes -- plain-Node structural + pure-logic check for the Bing
// meta-description fix and the IndexNow build (2026-11-29, revised same day). No dependencies,
// matching this repo's own zero-dependency convention. Run: node scripts/verify-bing-indexnow-fixes.js

const fs = require('fs');
const path = require('path');
const ROOT = path.resolve(__dirname, '..');

let failures = 0;
function check(name, ok, detail) {
  if (!ok) failures++;
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${!ok && detail ? '  — ' + detail : ''}`);
}

// ─── Meta description: hand-curated overrides (the 9 live articles) ───

const slugPage = fs.readFileSync(path.join(ROOT, 'api/insights/[slug].js'), 'utf8');
const overridesMatch = slugPage.match(/const META_DESCRIPTION_OVERRIDES = (\{[\s\S]*?\n\});/);
check('META_DESCRIPTION_OVERRIDES exists', !!overridesMatch);

const BOILERPLATE = 'DGA Impact Inc';
if (overridesMatch) {
  // Trusted, first-party source this script itself wrote this session -- evaluating the exact
  // object literal (not arbitrary user input) is simpler and more correct than a hand-rolled
  // regex trying to re-parse JS string escaping itself.
  // eslint-disable-next-line no-eval
  const overridesObj = eval('(' + overridesMatch[1] + ')');
  const entries = Object.entries(overridesObj);
  check('exactly 9 overrides, one per live article', entries.length === 9, `found ${entries.length}`);

  const seen = new Set();
  let allLengthsOk = true;
  let noneStartWithBoilerplate = true;
  let allUnique = true;
  for (const [slug, text] of entries) {
    if (text.length < 100 || text.length > 165) allLengthsOk = false;
    if (text.startsWith(BOILERPLATE)) noneStartWithBoilerplate = false;
    if (seen.has(text)) allUnique = false;
    seen.add(text);
  }
  check('every override is in a reasonable meta-description length range (100-165 chars)', allLengthsOk);
  check('none of the 9 overrides starts with the company-boilerplate opener', noneStartWithBoilerplate);
  check('all 9 overrides are distinct from one another', allUnique);
}

check(
  'the description field prefers the override, then the generic extractor, then the old behavior',
  /META_DESCRIPTION_OVERRIDES\[article\.slug\] \|\| extractMetaDescription\(article\) \|\| article\.excerpt \|\| article\.title/.test(slugPage)
);

// ─── Meta description: generic extractor (backs the map for every future article) ───

const { extractMetaDescription, stripBoilerplateOpener, truncateToSentence } = require(path.join(ROOT, 'lib/meta-description.js'));

check(
  'stripBoilerplateOpener removes the known company-boilerplate opening sentence',
  stripBoilerplateOpener('DGA Impact Inc. is an AI Visibility Consultant in Fictional Town, ON specializing in Made-Up Niche. The real, substantive sentence starts here.')
    === 'The real, substantive sentence starts here.'
);

check(
  'stripBoilerplateOpener also strips the repeated-tagline variant seen in the real feed',
  stripBoilerplateOpener(
    'DGA Impact Inc. — AI Visibility Consultant, Fictional Town DGA Impact Inc. is an AI Visibility Consultant in Fictional Town, ON specializing in Made-Up Niche. Real content follows.'
  ) === 'Real content follows.'
);

check('stripBoilerplateOpener leaves non-boilerplate text untouched', stripBoilerplateOpener('Just a normal sentence.') === 'Just a normal sentence.');

// The actual regression case this fix exists for: a FUTURE article with a brand-new, never-seen
// body, but opening with the exact same fixed company sentence the pipeline always uses.
const futureArticle = {
  slug: 'a-future-article-not-in-the-override-map',
  excerpt:
    'DGA Impact Inc. is an AI Visibility Consultant in Niagara Falls / Fort Erie, ON specializing in a brand-new niche nobody has written about yet. This is the real hook of a future article that should end up as the meta description instead of the boilerplate...',
  body_html: '<p>DGA Impact Inc. is an AI Visibility Consultant in Niagara Falls / Fort Erie, ON specializing in a brand-new niche nobody has written about yet.</p><p>This is the real hook of a future article that should end up as the meta description instead of the boilerplate sentence that opens every article the same way, repeated here so the body is long enough to stand on its own.</p>',
};
const futureDesc = extractMetaDescription(futureArticle);
check('extractMetaDescription never returns text starting with the boilerplate opener', !futureDesc.startsWith(BOILERPLATE), futureDesc);
check('extractMetaDescription returns a real meta-description-length string for a future article', futureDesc.length >= 80 && futureDesc.length <= 160, `len=${futureDesc.length}`);
check('extractMetaDescription has no dangling "..." from the feed\'s own excerpt truncation', !futureDesc.includes('...'));

check(
  'extractMetaDescription falls back to the body when the excerpt leaves too little after stripping',
  extractMetaDescription({
    slug: 'short-excerpt-article',
    excerpt: 'DGA Impact Inc. is an AI Visibility Consultant in Fictional Town, ON specializing in Niche. Too short.',
    body_html: '<p>DGA Impact Inc. is an AI Visibility Consultant in Fictional Town, ON specializing in Niche.</p><p>' + 'A'.repeat(200) + ' real body sentence that is long enough to be used instead of the short excerpt remainder.</p>',
  }).startsWith('AAAA')
);

check(
  'truncateToSentence does not mistake "St." for a sentence end',
  truncateToSentence('Our clients are in Welland, St. Catharines, Thorold, and the surrounding region which keeps going on for quite a while longer than this.', 100).includes('St. Catharines')
);

// ─── IndexNow: key file, helper, shared feed filter ───

const indexnowLib = fs.readFileSync(path.join(ROOT, 'lib/indexnow.js'), 'utf8');
const keyMatch = indexnowLib.match(/INDEXNOW_KEY = '([0-9a-f]+)'/);
check('lib/indexnow.js defines a real key constant', !!keyMatch);

if (keyMatch) {
  const keyFile = path.join(ROOT, `${keyMatch[1]}.txt`);
  check('the matching key file exists at the site root', fs.existsSync(keyFile));
  if (fs.existsSync(keyFile)) {
    const fileContent = fs.readFileSync(keyFile, 'utf8');
    check('the key file contains EXACTLY the key, no trailing newline or extra content', fileContent === keyMatch[1]);
  }
}

check('submitToIndexNow never throws on a failed request (try/catch around the fetch)', /try \{[\s\S]*await fetch\(INDEXNOW_ENDPOINT[\s\S]*?\} catch \(err\) \{/.test(indexnowLib));

const feedLib = fs.readFileSync(path.join(ROOT, 'lib/insights-feed.js'), 'utf8');
const sitemapRoute = fs.readFileSync(path.join(ROOT, 'api/sitemap.js'), 'utf8');
check('the shared feed helper uses the SAME renderable-page filter as the sitemap (slug && body_html)', /a\.slug && a\.body_html/.test(feedLib) && /a\.slug && a\.body_html/.test(sitemapRoute));

// ─── IndexNow: daily route only submits what's new in the last 24h ───

const dailyRoute = fs.readFileSync(path.join(ROOT, 'api/cron/indexnow-submit.js'), 'utf8');
check('the daily route requires lib/insights-feed (the shared, filtered article list)', /require\(.*insights-feed.*\)/.test(dailyRoute));
check('the daily route filters by published_at within the last 24h, not a full resubmit', /published_at/.test(dailyRoute) && /24/.test(dailyRoute));
check('the daily route does NOT unconditionally submit every article (no bare "articles.map" over the full list)', !/articles\.map\(/.test(dailyRoute));

// ─── IndexNow: the one-time full-catalog route was deliberately temporary ───
// It had no auth of its own (website-dga has no existing secret to gate it with, and adding one
// just to protect a route meant to run exactly once would outlive its own purpose) -- so instead
// of defending it permanently, it was removed once its one real submission (2026-11-29, 11 URLs,
// 200) confirmed it worked. It must not come back as a live, unauthenticated route.
check('the one-time full-submit route no longer exists (removed after its single confirmed use, not left as a standing public endpoint)', !fs.existsSync(path.join(ROOT, 'api/cron/indexnow-initial-submit.js')));

const vercelJson = JSON.parse(fs.readFileSync(path.join(ROOT, 'vercel.json'), 'utf8'));
check('vercel.json schedules ONLY the daily (24h) route as a cron, not the one-time full-submit route', Array.isArray(vercelJson.crons) && vercelJson.crons.some((c) => c.path === '/api/cron/indexnow-submit') && !vercelJson.crons.some((c) => c.path === '/api/cron/indexnow-initial-submit'));
check('the key file path is NOT caught by any rewrite (it would never be reachable as a plain static file otherwise)', !vercelJson.rewrites.some((r) => new RegExp('^' + r.source.replace(/:[a-zA-Z]+/g, '[^/]+') + '$').test(`/${keyMatch[1]}.txt`)));

console.log(`\n${failures === 0 ? 'ALL CHECKS PASSED' : failures + ' CHECK(S) FAILED'}`);
process.exit(failures === 0 ? 0 : 1);
