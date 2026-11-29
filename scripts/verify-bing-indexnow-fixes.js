#!/usr/bin/env node
// verify-bing-indexnow-fixes -- plain-Node structural check for the Bing meta-description fix and
// the IndexNow build (2026-11-29). No dependencies, matching this repo's own zero-dependency
// convention. Run: node scripts/verify-bing-indexnow-fixes.js

const fs = require('fs');
const path = require('path');
const ROOT = path.resolve(__dirname, '..');

let failures = 0;
function check(name, ok, detail) {
  if (!ok) failures++;
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${!ok && detail ? '  — ' + detail : ''}`);
}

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

check('the actual description field prefers the override, falls back to the old behavior for any future article', /META_DESCRIPTION_OVERRIDES\[article\.slug\] \|\| article\.excerpt \|\| article\.title/.test(slugPage));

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

const cronRoute = fs.readFileSync(path.join(ROOT, 'api/cron/indexnow-submit.js'), 'utf8');
const sitemapRoute = fs.readFileSync(path.join(ROOT, 'api/sitemap.js'), 'utf8');
check('indexnow-submit uses the SAME renderable-page filter as the sitemap (slug && body_html)', /a\.slug && a\.body_html/.test(cronRoute) && /a\.slug && a\.body_html/.test(sitemapRoute));

const vercelJson = JSON.parse(fs.readFileSync(path.join(ROOT, 'vercel.json'), 'utf8'));
check('vercel.json schedules the IndexNow cron', Array.isArray(vercelJson.crons) && vercelJson.crons.some((c) => c.path === '/api/cron/indexnow-submit'));
check('the key file path is NOT caught by any rewrite (it would never be reachable as a plain static file otherwise)', !vercelJson.rewrites.some((r) => new RegExp('^' + r.source.replace(/:[a-zA-Z]+/g, '[^/]+') + '$').test(`/${keyMatch[1]}.txt`)));

console.log(`\n${failures === 0 ? 'ALL CHECKS PASSED' : failures + ' CHECK(S) FAILED'}`);
process.exit(failures === 0 ? 0 : 1);
