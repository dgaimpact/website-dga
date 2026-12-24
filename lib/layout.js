// Shared page shell for every /insights-family serverless function (api/insights.js,
// api/insights/[slug].js). Extracted 2026-11-29 so the listing page and the new article-detail
// page can never drift out of sync on nav, footer, or the base CSS tokens -- the same reasoning
// as lib/vault/article-body.ts in authority-hub-frontend (one function, not two copies).
// Outside api/ on purpose: Vercel's Node function bundler traces local requires from each
// api/*.js entry file, so this is included in whichever function(s) actually require() it.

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

const BASE_CSS = `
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

  /* ─── Article detail page ─── */
  .article-hero-image {
    width: 100%;
    max-height: 420px;
    object-fit: cover;
    border-radius: 14px;
    margin-bottom: 36px;
    background: var(--navy-mid);
  }
  .article-back-link {
    display: inline-flex;
    align-items: center;
    gap: 6px;
    color: var(--blue);
    text-decoration: none;
    font-size: 0.9rem;
    font-weight: 600;
    margin-bottom: 28px;
  }
  .article-back-link:hover { color: var(--white); }
  .article-date {
    font-size: 0.82rem;
    color: var(--gray-500);
    font-family: 'DM Mono', monospace;
    margin-bottom: 14px;
  }
  .article-body {
    max-width: 760px;
    color: var(--gray-200);
    font-size: 1.05rem;
    line-height: 1.8;
  }
  .article-body h2 { font-size: 1.5rem; font-weight: 800; color: var(--white); margin: 40px 0 16px; line-height: 1.3; }
  .article-body h3 { font-size: 1.2rem; font-weight: 700; color: var(--white); margin: 32px 0 14px; line-height: 1.35; }
  .article-body p { margin: 0 0 20px; }
  .article-body ul, .article-body ol { margin: 0 0 20px; padding-left: 1.4rem; }
  .article-body li { margin-bottom: 8px; }
  .article-body a { color: var(--blue); text-decoration: underline; }
  .article-body strong { color: var(--white); }
  .article-body blockquote {
    border-left: 3px solid var(--green-dark);
    margin: 24px 0;
    padding: 4px 0 4px 20px;
    color: var(--gray-300);
    font-style: italic;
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
`;

const NAV_HTML = `
<nav>
  <div class="nav-brand">
    <img src="/dga-icon-dark.svg" alt="DGA Impact Inc.™" class="nav-logo">
    <span class="nav-name">DGA Impact Inc.™</span>
  </div>
  <ul class="nav-links">
    <li><a href="/#products">Products</a></li>
    <li><a href="/#opportunity">Why AI</a></li>
    <li><a href="/#about">About</a></li>
    <li><a href="/insights" class="nav-insights">Insights <span class="nav-pill-new">NEW</span></a></li>
    <li><a href="/#cta" class="nav-cta">Get Started →</a></li>
  </ul>
</nav>`;

const FOOTER_HTML = `
<footer>
  <div class="footer-inner">
    <div class="footer-brand-section">
      <div style="display:flex;align-items:center;gap:12px;margin-bottom:8px;">
        <img src="/dga-icon-dark.svg" alt="DGA Impact Inc." style="width:40px;height:40px;">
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
  <!-- Nexus CRM sign-up form (Steve, Dec 2026) — Nexus owns the contact,
       confirmation and delivery entirely; this app takes no part. Embed is
       Nexus's own, byte-for-byte, except the fixed height="600px" attribute
       is replaced by the .nexus-signup-frame class below so the media query
       can actually override it.

       Heights (Steve, Dec 2026 — the form was scrolling inside the original
       600px/480px box on every page checked): 820px desktop / 980px under a
       480px breakpoint are first guesses sized to fit the whole form without
       internal scrolling — may still need adjusting from the preview. The
       script below listens for a real resize message and overrides these
       with the form's actual height when one arrives — found by reading
       Nexus's own JS bundle (main-sM-DdHLA.js, same bundle for both the DGA
       and TMGN forms) statically: it runs a ResizeObserver on its own
       document.body and calls window.parent.postMessage({source:"an-pay",
       type:"height", px:<number>}, <origin>). That code path is reached
       through an object set via a "pay.back" server round-trip that, from
       static reading alone, looks built for payment/checkout embeds
       (/pay/.../checkout/...), not plain lead-capture /form/ embeds —
       genuinely unconfirmed whether it ever fires here. The listener is kept
       anyway: cheap, correctly origin/shape/range-restricted, and harmless
       if it never fires, since the CSS heights above remain the fallback
       either way. -->
  <style>
    .nexus-signup-frame { height: 820px; }
    @media (max-width: 480px) {
      .nexus-signup-frame { height: 980px; }
    }
  </style>
  <iframe
    src="https://go.dgaimpact.com/form/334fff31-8b3f-4616-8356-81f9ae9f6ec9"
    class="nexus-signup-frame"
    style="border: none; border-radius: 8px; width: 100%;"
    title="Stay in the Loop"
    loading="lazy"
    data-ax-visit
  ></iframe>
  <script>
  (function () {
    function axVisit(src) {
      try {
        var to = new URL(src, location.href);
        if (!/^https?:$/.test(location.protocol) || !/^https?:$/.test(to.protocol)) return src;
        new URLSearchParams(location.search).forEach(function (value, key) {
          if (value && /^(fbclid|gclid|gbraid|wbraid|ttclid|li_fat_id|msclkid|epik|ScCid|twclid|ad_id|hsa_ad|utm_[A-Za-z0-9_]{1,40})$/.test(key)) to.searchParams.set(key, value.slice(0, 500));
        });
        var page = location.origin + location.pathname + location.search;
        to.searchParams.set('ax_page', page.length > 2000 ? location.origin + location.pathname : page);
        if (document.referrer) to.searchParams.set('ax_ref', document.referrer.slice(0, 2000));
        return to.toString();
      } catch (e) {
        return src;
      }
    }
    function axSendVisit() {
      var frames = document.querySelectorAll('iframe[data-ax-visit]');
      for (var i = 0; i < frames.length; i++) {
        var frame = frames[i], src = frame.getAttribute('src');
        if (!src || frame.getAttribute('data-ax-visit') === 'sent') continue;
        frame.setAttribute('data-ax-visit', 'sent');
        frame.setAttribute('src', axVisit(src));
      }
    }
    axSendVisit();
    if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', axSendVisit);

    // Auto-resize, if Nexus's form ever sends it (see comment above).
    // Origin-locked to the form's own host, message-shape-checked, numeric only, clamped.
    window.addEventListener('message', function (event) {
      if (event.origin !== 'https://go.dgaimpact.com') return;
      var data = event.data;
      if (!data || data.source !== 'an-pay' || data.type !== 'height') return;
      var px = Number(data.px);
      if (!isFinite(px)) return;
      px = Math.max(300, Math.min(2000, px));
      var frames = document.querySelectorAll('iframe.nexus-signup-frame');
      for (var i = 0; i < frames.length; i++) {
        if (frames[i].contentWindow === event.source) frames[i].style.height = px + 'px';
      }
    });
  })();
  </script>
  <div class="footer-bottom">
    <span>© 2026 DGA Impact Inc.™ All rights reserved.</span>
    <div>
      <a href="https://ah.dgaimpact.com/privacy" target="_blank" rel="noopener noreferrer">Privacy Policy</a>
      <a href="https://ah.dgaimpact.com/terms" target="_blank" rel="noopener noreferrer">Terms of Service</a>
    </div>
  </div>
</footer>`;

/**
 * @param {object} opts
 * @param {string} opts.title - <title> text
 * @param {string} opts.description - meta description / og:description
 * @param {string} opts.canonical - full canonical URL (https://www.dgaimpact.com/...)
 * @param {string} [opts.ogImage] - absolute image URL, defaults to the DGA logo
 * @param {string} [opts.extraHead] - extra <head> markup (e.g. JSON-LD <script>)
 * @param {string} opts.bodyContent - the page's own <section> markup
 * @param {string} [opts.extraScript] - extra inline <script> markup appended before </body>
 */
function pageShell(opts) {
  const ogImage = opts.ogImage || 'https://dgaimpact.com/dga-og-image-1200x630.png';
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
<title>${escapeHtml(opts.title)}</title>
<meta name="description" content="${escapeHtml(opts.description)}">
<link rel="canonical" href="${escapeHtml(opts.canonical)}">
<meta property="og:title" content="${escapeHtml(opts.title)}">
<meta property="og:description" content="${escapeHtml(opts.description)}">
<meta property="og:image" content="${escapeHtml(ogImage)}">
<meta property="og:url" content="${escapeHtml(opts.canonical)}">
<meta property="og:type" content="${opts.ogType || 'website'}">
<meta name="twitter:card" content="summary">
<link rel="preconnect" href="https://fonts.googleapis.com">
<link href="https://fonts.googleapis.com/css2?family=DM+Sans:ital,opsz,wght@0,9..40,300;0,9..40,400;0,9..40,500;0,9..40,600;0,9..40,700;0,9..40,800&family=DM+Mono:wght@400;500&display=swap" rel="stylesheet">
${opts.extraHead || ''}
<style>${BASE_CSS}</style>
</head>
<body>
${NAV_HTML}
${opts.bodyContent}
${FOOTER_HTML}
${opts.extraScript ? `<script>${opts.extraScript}</script>` : ''}
</body>
</html>
`;
}

module.exports = { pageShell, escapeHtml, formatDate, NAV_HTML, FOOTER_HTML };
