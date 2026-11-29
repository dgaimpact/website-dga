// SL-022 Phase 1, AI-crawler/Bing fix (2026-11-29): server-renders the /insights page with real
// article content in the initial HTML response, instead of insights.html's prior client-side
// fetch() + DOM render. A no-JS fetch of the old page returned ~109 words, almost entirely nav/
// footer boilerplate, with "Loading articles..." standing in for every article -- confirmed by a
// real fetch against the PR preview before this fix, not assumed.
//
// vercel.json's rewrite now points /insights at this function instead of the static
// insights.html file, which has been removed -- one source of truth for this route, not two.
//
// "Load more" no longer re-fetches: ALL articles returned by the feed (up to 20, the feed's own
// current cap) are rendered into the HTML up front, most hidden via a `hidden` attribute. The
// button just removes `hidden` from the next 3, client-side, with no network call -- simpler than
// coordinating a second fetch, and it means every article is already in the crawlable HTML
// regardless of whether a visitor (or a bot) ever clicks the button at all.

const FEED_URL = 'https://app.dgaimpact.com/api/public/dga-insights-feed';
const PAGE_SIZE = 3;

function escapeHtml(s) {
  return String(s || '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function formatDate(iso) {
  try {
    return new Date(iso).toLocaleDateString('en-US', { year: 'numeric', month: 'long', day: 'numeric' });
  } catch (e) {
    return '';
  }
}

function cardHtml(a, index) {
  const img = a.hero_image_url
    ? `<img src="${escapeHtml(a.hero_image_url)}" alt="" loading="lazy">`
    : '';
  const hidden = index >= PAGE_SIZE ? ' hidden' : '';
  return `<a class="insight-card" data-card-index="${index}"${hidden} href="${escapeHtml(a.url)}" target="_blank" rel="noopener">` +
    img +
    `<div class="insight-card-body">` +
      `<div class="insight-card-date">${escapeHtml(formatDate(a.published_at))}</div>` +
      `<div class="insight-card-title">${escapeHtml(a.title)}</div>` +
      `<div class="insight-card-excerpt">${escapeHtml(a.excerpt)}</div>` +
      `<div class="insight-card-link">Read more →</div>` +
    `</div>` +
  `</a>`
}

function bodyHtml(articles) {
  if (!articles || articles.length === 0) {
    return '<div class="insights-state">No articles published yet — check back soon.</div>'
  }
  const cards = articles.map((a, i) => cardHtml(a, i)).join('')
  const loadMoreButton = articles.length > PAGE_SIZE
    ? '<div class="insights-load-more"><button type="button" id="insights-load-more-btn">Load more articles</button></div>'
    : ''
  return `<div class="insights-grid" id="insights-grid-inner">${cards}</div><div id="insights-load-more-wrap">${loadMoreButton}</div>`
}

function page(innerHtml) {
  return `<!DOCTYPE html>
<html lang="en">
<head>
<!-- Google tag (gtag.js) -->
<script async src="https://www.googletagmanager.com/gtag/js?id=G-BQC55F0656"></script>
<script>
  window.dataLayer = window.dataLayer || [];
  function gtag(){dataLayer.push(arguments);}
  gtag('js', new Date());
  gtag('config', 'G-BQC55F0656');
</script>
<meta charset="UTF-8">
<meta name="viewport" content="width=device-width, initial-scale=1.0">
<title>Insights | DGA Impact Inc.</title>
<meta name="description" content="AI visibility strategy articles from DGA Impact Inc., serving Niagara Falls / Fort Erie, ON.">
<link rel="canonical" href="https://www.dgaimpact.com/insights">
<meta property="og:title" content="Insights | DGA Impact Inc.™">
<meta property="og:description" content="AI visibility strategy articles from DGA Impact Inc.">
<meta property="og:image" content="https://dgaimpact.com/dga-logo.png">
<meta property="og:url" content="https://dgaimpact.com/insights">
<meta property="og:type" content="website">
<meta name="twitter:card" content="summary">
<link rel="preconnect" href="https://fonts.googleapis.com">
<link href="https://fonts.googleapis.com/css2?family=DM+Sans:ital,opsz,wght@0,9..40,300;0,9..40,400;0,9..40,500;0,9..40,600;0,9..40,700;0,9..40,800&family=DM+Mono:wght@400;500&display=swap" rel="stylesheet">
<style>
  :root {
    --navy: #0A1628;
    --navy-light: #0f2240;
    --navy-mid: #162a4a;
    --blue: #4A9FD8;
    --blue-dark: #2E5A7D;
    --green: #A4D65E;
    --green-dark: #7FB842;
    --white: #FFFFFF;
    --gray-50: #F8FAFC;
    --gray-100: #F1F5F9;
    --gray-200: #E2E8F0;
    --gray-300: #CBD5E1;
    --gray-400: #94A3B8;
    --gray-500: #64748B;
    --gray-600: #475569;
    --gray-700: #334155;
    --gray-800: #1E293B;
  }

  * { margin: 0; padding: 0; box-sizing: border-box; }

  body {
    font-family: 'DM Sans', sans-serif;
    color: var(--white);
    background: var(--navy);
    overflow-x: hidden;
    -webkit-font-smoothing: antialiased;
  }

  /* ─── NAV (identical to index.html) ─── */
  nav {
    position: fixed;
    top: 0; left: 0; right: 0;
    z-index: 100;
    background: rgba(10, 22, 40, 0.95);
    backdrop-filter: blur(20px);
    border-bottom: 1px solid rgba(74, 159, 216, 0.12);
    padding: 0 2rem;
    height: 68px;
    display: flex;
    align-items: center;
    justify-content: space-between;
  }
  .nav-brand { display: flex; align-items: center; gap: 10px; text-decoration: none; }
  .nav-logo { width: 36px; height: 36px; border-radius: 8px; background: var(--navy); padding: 2px; }
  .nav-name { font-size: 1.15rem; font-weight: 700; color: var(--white); letter-spacing: -0.02em; }
  .nav-links { display: flex; align-items: center; gap: 1.8rem; list-style: none; }
  .nav-links a { color: var(--gray-400); text-decoration: none; font-size: 0.88rem; font-weight: 500; transition: color 0.2s; }
  .nav-links a:hover { color: var(--white); }
  .nav-links a.nav-cta { color: var(--white); background: var(--blue); padding: 8px 16px; border-radius: 8px; }
  .nav-links a.nav-insights { color: var(--green); display: flex; align-items: center; gap: 6px; }
  .nav-pill-new {
    background: rgba(164, 214, 94, 0.14);
    color: var(--green);
    border: 1px solid rgba(164, 214, 94, 0.4);
    border-radius: 999px;
    padding: 1px 7px;
    font-size: 9px;
    font-weight: 700;
    letter-spacing: 0.04em;
  }

  section { padding: 100px 2rem; position: relative; }
  .section-inner { max-width: 1100px; margin: 0 auto; }
  .section-label { font-size: 0.78rem; font-weight: 700; letter-spacing: 0.12em; text-transform: uppercase; color: var(--blue); margin-bottom: 12px; }
  .section-title { font-size: clamp(1.8rem, 3vw, 2.5rem); font-weight: 800; letter-spacing: -0.02em; margin-bottom: 16px; line-height: 1.15; }
  .section-desc { font-size: 1.05rem; color: var(--gray-400); max-width: 640px; line-height: 1.7; margin-bottom: 48px; }

  .insights-hero { padding-top: 160px; padding-bottom: 40px; }

  .insights-intro {
    border-top: 1px solid rgba(74, 159, 216, 0.14);
    padding-top: 28px;
    margin-bottom: 48px;
  }
  .insights-intro p {
    max-width: 820px;
    font-size: 1rem;
    line-height: 1.75;
    color: var(--gray-300);
  }

  .insights-grid {
    display: grid;
    grid-template-columns: repeat(3, minmax(0, 1fr));
    gap: 28px;
  }

  @media (max-width: 980px) {
    .insights-grid { grid-template-columns: repeat(2, minmax(0, 1fr)); }
  }

  @media (max-width: 640px) {
    .insights-grid { grid-template-columns: 1fr; }
  }

  .insight-card[hidden] { display: none; }

  .insights-load-more {
    display: flex;
    justify-content: center;
    padding: 36px 0 0;
  }

  .insights-load-more button {
    font-family: inherit;
    font-size: 0.9rem;
    font-weight: 700;
    color: var(--gray-300);
    background: transparent;
    border: 1px solid rgba(255, 255, 255, 0.16);
    border-radius: 999px;
    padding: 11px 26px;
    cursor: pointer;
    transition: border-color 0.2s, color 0.2s;
  }

  .insights-load-more button:hover { border-color: var(--blue); color: var(--white); }

  .insight-card {
    background: var(--navy-light);
    border: 1px solid rgba(74, 159, 216, 0.14);
    border-radius: 14px;
    overflow: hidden;
    display: flex;
    flex-direction: column;
    text-decoration: none;
    transition: border-color 0.2s, transform 0.2s;
  }
  .insight-card:hover { border-color: var(--blue); transform: translateY(-2px); }
  .insight-card img { width: 100%; height: 170px; object-fit: cover; display: block; background: var(--navy-mid); }
  .insight-card-body { padding: 22px 22px 26px; display: flex; flex-direction: column; gap: 10px; flex: 1; }
  .insight-card-date { font-size: 0.78rem; color: var(--gray-500); font-family: 'DM Mono', monospace; }
  .insight-card-title { font-size: 1.08rem; font-weight: 700; color: var(--white); line-height: 1.4; }
  .insight-card-excerpt { font-size: 0.92rem; color: var(--gray-400); line-height: 1.6; flex: 1; }
  .insight-card-link { font-size: 0.85rem; color: var(--blue); font-weight: 600; margin-top: 4px; }

  .insights-state {
    text-align: center;
    color: var(--gray-400);
    padding: 60px 20px;
    font-size: 0.98rem;
  }

  footer { background: var(--navy-light); padding: 60px 2rem 30px; }
  .footer-inner { max-width: 1100px; margin: 0 auto; display: grid; grid-template-columns: 2fr 1fr 1fr 1fr; gap: 40px; }
  .footer-brand-section p { color: var(--gray-400); font-size: 0.92rem; line-height: 1.6; margin: 10px 0; max-width: 320px; }
  .footer-inc { color: var(--gray-500); font-size: 0.82rem; line-height: 1.6; }
  .footer-col h4 { font-size: 0.82rem; text-transform: uppercase; letter-spacing: 0.08em; color: var(--gray-500); margin-bottom: 14px; }
  .footer-col a { display: block; color: var(--gray-300); text-decoration: none; font-size: 0.9rem; margin-bottom: 10px; }
  .footer-col a:hover { color: var(--white); }
  .footer-bottom { max-width: 1100px; margin: 40px auto 0; padding-top: 24px; border-top: 1px solid rgba(255,255,255,0.08); display: flex; justify-content: space-between; flex-wrap: wrap; gap: 12px; color: var(--gray-500); font-size: 0.82rem; }
  .footer-bottom a { color: var(--gray-500); text-decoration: none; margin-left: 20px; }
  .footer-bottom a:hover { color: var(--white); }

  @media (max-width: 720px) {
    .nav-links { display: none; }
    .footer-inner { grid-template-columns: 1fr; }
  }
</style>
</head>
<body>

<!-- NAV -->
<nav>
  <div class="nav-brand">
    <img src="/dga-logo.png" alt="DGA Impact Inc.™" class="nav-logo">
    <span class="nav-name">DGA Impact Inc.™</span>
  </div>
  <ul class="nav-links">
    <li><a href="/#products">Products</a></li>
    <li><a href="/#opportunity">Why AI</a></li>
    <li><a href="/#about">About</a></li>
    <li><a href="/insights" class="nav-insights">Insights <span class="nav-pill-new">NEW</span></a></li>
    <li><a href="/#cta" class="nav-cta">Get Started →</a></li>
  </ul>
</nav>

<!-- INSIGHTS -->
<section class="insights-hero">
  <div class="section-inner">
    <div class="section-label">Insights</div>
    <h1 class="section-title">What DGA Impact is learning about AI visibility</h1>
    <p class="section-desc">Articles from DGA's own monthly Authority Hub™ cycle — the same audit-and-content process we run for every subscriber, applied to ourselves.</p>
  </div>
</section>

<section style="padding-top: 0;">
  <div class="section-inner">
    <div class="insights-intro">
      <p>DGA Impact Inc. runs Authority Hub, a platform that helps professionals build the conditions for being found and cited by AI systems like ChatGPT, Gemini and Perplexity. Our own business goes through the same audit-and-content process our subscribers do: we check what AI systems currently say about us, then publish what we learn. These articles are that record, covering what we're finding and what we're fixing, written as we go.</p>
    </div>
    <div id="insights-root">${innerHtml}</div>
  </div>
</section>

<!-- FOOTER (identical to index.html) -->
<footer>
  <div class="footer-inner">
    <div class="footer-brand-section">
      <div style="display:flex;align-items:center;gap:12px;margin-bottom:8px;">
        <img src="/dga-logo.png" alt="DGA Impact Inc." style="width:40px;height:40px;">
        <h3 style="margin:0;">DGA Impact Inc.™</h3>
      </div>
      <p>Building AI-powered platforms that help professionals grow, get found, and scale.</p>
      <div class="footer-inc">Niagara Falls, ON — serving Fort Erie, St. Catharines &amp; Regional Municipality of Niagara<br>(905) 351-8440<br>Federally Incorporated in Canada</div>
    </div>
    <div class="footer-col">
      <h4>Products</h4>
      <a href="https://ah.dgaimpact.com/">Authority Hub™</a>
      <a href="https://applaunch.dgaimpact.com/">AppLaunch™</a>
    </div>
    <div class="footer-col">
      <h4>Company</h4>
      <a href="/#about">About</a>
      <a href="https://www.linkedin.com/company/dga-impact-inc" target="_blank">LinkedIn</a>
      <a href="https://www.youtube.com/@AuthorityHubPodcast" target="_blank">YouTube</a>
      <a href="mailto:info@dgaimpact.com">Contact</a>
    </div>
    <div class="footer-col">
      <h4>Contact</h4>
      <a href="mailto:info@dgaimpact.com">info@dgaimpact.com</a>
      <a href="mailto:support@dgaimpact.com">support@dgaimpact.com</a>
      <a href="mailto:partnerships@dgaimpact.com">partnerships@dgaimpact.com</a>
    </div>
  </div>
  <div class="footer-bottom">
    <span>© 2026 DGA Impact Inc.™ All rights reserved.</span>
    <div>
      <a href="https://vvskswbyviypujwbpmor.supabase.co/storage/v1/object/public/legal-documents/dga-impact-privacy-policy-v2.pdf" target="_blank">Privacy Policy</a>
      <a href="https://vvskswbyviypujwbpmor.supabase.co/storage/v1/object/public/legal-documents/authority-hub-terms-of-service-v2.pdf" target="_blank">Terms of Service</a>
    </div>
  </div>
</footer>

<script>
  // No fetch here anymore -- every article is already in the HTML above. "Load more" just
  // reveals the next PAGE_SIZE hidden cards already present in the DOM.
  (function () {
    var PAGE_SIZE = ${PAGE_SIZE};
    var btn = document.getElementById('insights-load-more-btn');
    if (!btn) return;
    btn.addEventListener('click', function () {
      var hiddenCards = document.querySelectorAll('.insight-card[hidden]');
      for (var i = 0; i < Math.min(PAGE_SIZE, hiddenCards.length); i++) {
        hiddenCards[i].removeAttribute('hidden');
      }
      if (document.querySelectorAll('.insight-card[hidden]').length === 0) {
        btn.parentElement.innerHTML = '';
      }
    });
  })();
</script>

</body>
</html>
`
}

module.exports = async (req, res) => {
  let articles = []
  try {
    const feedRes = await fetch(FEED_URL, { signal: AbortSignal.timeout(8000) })
    if (feedRes.ok) {
      const data = await feedRes.json()
      articles = Array.isArray(data.articles) ? data.articles : []
    } else {
      console.error('[insights] feed returned', feedRes.status)
    }
  } catch (err) {
    console.error('[insights] feed fetch failed:', err && err.message)
  }

  res.setHeader('Content-Type', 'text/html; charset=utf-8')
  res.setHeader('Cache-Control', 'public, max-age=0, s-maxage=300, stale-while-revalidate=600')
  res.status(200).send(page(bodyHtml(articles)))
}
