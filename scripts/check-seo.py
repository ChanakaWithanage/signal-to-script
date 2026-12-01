#!/usr/bin/env python3
"""Verify canonical URLs, social previews, sitemap and robots for signaltoscript.com."""
from pathlib import Path
import re
import xml.etree.ElementTree as ET

public = Path(__file__).resolve().parents[1] / "public"
domain = "https://signaltoscript.com"
pages = {
    "articles/sp500-opening-range-breakout-15m.html": "/articles/sp500-opening-range-breakout-15m",
    "articles/gold-breakout-session-study.html": "/articles/gold-breakout-session-study",
    "articles/portfolio-trend-dashboard.html": "/articles/portfolio-trend-dashboard",
    "index.html": "/",
    "articles/no-wick-ema-retest-strategy.html": "/articles/no-wick-ema-retest-strategy",
    "articles/free-pine-script-backtester-tradingview-alternative.html": "/articles/free-pine-script-backtester-tradingview-alternative",
    "articles/gold-breakout-15m-strategy.html": "/articles/gold-breakout-15m-strategy",
    "articles/supertrend-dema-reversal-strategy.html": "/articles/supertrend-dema-reversal-strategy",
    "articles/1r-bear-breakout-achievements.html": "/articles/1r-bear-breakout-achievements",
    "articles/pinbar-3-line-strike-combo-alerts.html": "/articles/pinbar-3-line-strike-combo-alerts",
    "articles/automate-tradingview-strategies-chrome-extension.html": "/articles/automate-tradingview-strategies-chrome-extension",
    "join.html": "/join",
    "privacy.html": "/privacy",
    "terms.html": "/terms",
    "refunds.html": "/refunds"
}
ns = {"s": "http://www.sitemaps.org/schemas/sitemap/0.9"}
xml = ET.parse(public / "sitemap.xml")
urls = [n.text for n in xml.findall(".//s:loc", ns)]
required = {domain + path for path in pages.values()}
assert len(set(urls)) == len(urls) and required <= set(urls), "Missing or duplicate sitemap URLs"
for url in set(urls) - required:
    match = re.fullmatch(re.escape(domain) + r"(/articles/[a-z0-9]+(?:-[a-z0-9]+)*)", url)
    assert match, f"Unexpected sitemap URL: {url}"
    path = match.group(1)
    pages[path.lstrip("/") + ".html"] = path

for filename, path in pages.items():
    html = (public / filename).read_text(encoding="utf-8")
    url = domain + path
    assert html.count('rel="canonical"') == 1, filename
    assert f'<link rel="canonical" href="{url}">' in html, filename
    assert f'<meta property="og:url" content="{url}">' in html, filename
    assert "signal-to-script.pages.dev" not in html, filename
    if filename == "index.html" or filename.startswith("articles/"):
        match = re.search(r'<meta property="og:image" content="([^"]+)">', html)
        assert match and match.group(1).startswith(domain + "/images/"), filename
        asset_path = match.group(1)[len(domain) + 1:]
        assert (public / asset_path).is_file(), (filename, asset_path)

assert domain + "/trial.html" not in urls, "Retired Gold trial must not be indexed"
checkout=(public/"checkout.html").read_text(encoding="utf-8")
assert 'name="robots" content="noindex, nofollow"' in checkout
assert "https://signaltoscript.com/checkout.html" not in urls
for page in public.rglob("*.html"):
    if page.name == "trial.html":
        continue  # Redirect-only page is not standalone indexed content.
    html = page.read_text(encoding="utf-8")
    assert 'class="policy-links"' in html, f"Policy footer missing: {page}"
    assert 'href="mailto:support@signaltoscript.com"' in html, f"Support email link missing: {page}"
    assert "github.com/signal2chart/tradingview-binance-bridge/issues/new" not in html, f"Stale GitHub support link: {page}"
    assert 'href="/#support">Contact</a>' not in html, f"Stale contact footer: {page}"
    for policy in ("/terms.html", "/refunds.html", "/privacy.html"):
        assert f'href="{policy}"' in html, f"Missing {policy} link in {page}"

for policy_page in ("privacy.html", "terms.html", "refunds.html"):
    html = (public / policy_page).read_text(encoding="utf-8")
    assert "support@signaltoscript.com" in html, f"Merchant contact missing in {policy_page}"

robots = (public / "robots.txt").read_text(encoding="utf-8")
assert f"Sitemap: {domain}/sitemap.xml" in robots
assert "Disallow: /" not in robots
print(f"SEO checks passed: {len(pages)} canonical pages, {len(urls)} sitemap URLs.")
