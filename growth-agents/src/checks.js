import { TARGETS } from "./personas.js";

const CHECKS = [
  { key: "home", url: "https://signaltoscript.com/", html: true },
  { key: "gold_article", url: "https://signaltoscript.com/articles/gold-breakout-15m-strategy", html: true },
  { key: "gold_home", url: "https://gold.signaltoscript.com/", html: true },
  { key: "gold_pricing", url: "https://gold.signaltoscript.com/pricing", html: true },
  { key: "robots", url: "https://signaltoscript.com/robots.txt" },
  { key: "sitemap", url: "https://signaltoscript.com/sitemap.xml" },
  { key: "gold_robots", url: "https://gold.signaltoscript.com/robots.txt" },
  { key: "gold_sitemap", url: "https://gold.signaltoscript.com/sitemap.xml" }
];

export function htmlSignals(html, expectedUrl) {
  const tag = (pattern) => html.match(pattern)?.[1]?.trim() || null;
  const title = tag(/<title[^>]*>([^<]+)<\/title>/i);
  const h1 = tag(/<h1\b[^>]*>([\s\S]*?)<\/h1>/i)?.replace(/<[^>]+>/g, "").trim() || null;
  const description = tag(/<meta\s+name=["']description["']\s+content=["']([^"']+)["']/i)
    || tag(/<meta\s+content=["']([^"']+)["']\s+name=["']description["']/i);
  const canonical = tag(/<link\s+rel=["']canonical["']\s+href=["']([^"']+)["']/i)
    || tag(/<link\s+href=["']([^"']+)["']\s+rel=["']canonical["']/i);
  const issues = [];
  if (!title) issues.push("Missing page title");
  if (!description) issues.push("Missing meta description");
  if (!h1) issues.push("Missing H1");
  if (!canonical) issues.push("Missing canonical URL");
  else if (canonical !== expectedUrl) issues.push("Canonical URL differs from requested URL");
  if (!/property=["']og:title["']/i.test(html)) issues.push("Missing Open Graph title");
  if (!/property=["']og:description["']/i.test(html)) issues.push("Missing Open Graph description");
  if (!/property=["']og:image["']/i.test(html)) issues.push("Missing Open Graph image");
  return { title, h1, description, canonical, issues };
}

export function inspectResponse(key, url, status, text, html = false, now = new Date()) {
  const issues = [];
  if (status !== 200) issues.push("HTTP " + status + " on " + url);
  const result = { key, url, status, issues };
  if (status === 200 && html) {
    result.seo = htmlSignals(text, url);
    issues.push(...result.seo.issues);
    if (now >= new Date("2026-12-01T00:00:00Z") && /BLACK FRIDAY/i.test(text))
      issues.push("Review dated Black Friday copy and validity of promoted discounts");
  }
  if (status === 200 && key.endsWith("sitemap")) {
    result.urls = (text.match(/<loc>/g) || []).length;
    if (!result.urls) issues.push("No sitemap URLs detected");
  }
  if (status === 200 && key.endsWith("robots") && !/sitemap:/i.test(text))
    issues.push("Robots.txt does not advertise a sitemap");
  return result;
}

async function fetchCheck(check, fetcher, now) {
  try {
    const response = await fetcher(check.url, {
      headers: { "User-Agent": "SignalToScript-GrowthAudit/1.0" },
      signal: AbortSignal.timeout(8500)
    });
    const body = (await response.text()).slice(0, 150000);
    const finalUrl = response.url || check.url;
    const result = inspectResponse(check.key, finalUrl, response.status, body, Boolean(check.html), now);
    if (finalUrl !== check.url) {
      result.requestedUrl = check.url;
      result.issues.push("Audit URL redirects to " + finalUrl);
    }
    return result;
  } catch (error) {
    return { key: check.key, url: check.url, status: 0, issues: ["Network check failed: " + String(error?.name || "error")] };
  }
}

export async function runSiteAudit(fetcher = fetch, now = new Date()) {
  const pages = await Promise.all(CHECKS.map((check) => fetchCheck(check, fetcher, now)));
  return {
    checkedAt: now.toISOString(),
    target: TARGETS,
    pages,
    issues: pages.flatMap((page) => page.issues.map((issue) => ({ page: page.key, issue }))),
    notes: [
      "A successful HTTP response is not proof of working Telegram notifications, payment, or real-time signals.",
      "A public HTML audit cannot verify search rankings, Cloudflare private logs or Search Console metrics."
    ]
  };
}

export function summarizeFunnel(metrics) {
  const visits = Math.max(0, Number(metrics.visits) || 0);
  const signups = Math.max(0, Number(metrics.signups) || 0);
  const leads = Math.max(0, Number(metrics.leads) || 0);
  const purchases = Math.max(0, Number(metrics.purchases) || 0);
  const activeCustomers = Math.max(0, Number(metrics.activeCustomers) || 0);
  const rate = (numerator, denominator) => denominator ? Number((100 * numerator / denominator).toFixed(2)) : null;
  return {
    visits, signups, leads, purchases, activeCustomers,
    signupRatePct: rate(signups, visits),
    leadRatePct: rate(leads, visits),
    purchaseRatePct: rate(purchases, visits),
    visitorGap: Math.max(0, TARGETS.monthlyVisitors - visits),
    customerGap: Math.max(0, TARGETS.payingCustomers - activeCustomers),
    warning: "Only as reliable as the supplied analytics and payment data; traffic is not inferred from API calls."
  };
}

export function summarizeLogs(events = []) {
  const counts = { total: events.length, clientErrors: 0, serverErrors: 0, signalDelayReports: 0, topFailingPaths: [] };
  const failures = new Map();
  for (const event of events.slice(0, 500)) {
    const code = Number(event.status) || 0;
    if (code >= 400 && code < 500) counts.clientErrors++;
    if (code >= 500) counts.serverErrors++;
    const message = String(event.message || "").toLowerCase();
    if (/signal.*delay|telegram.*late|webhook.*delay/.test(message)) counts.signalDelayReports++;
    if (code >= 400) {
      const path = String(event.path || "unknown").split("?")[0].slice(0, 80);
      failures.set(path, (failures.get(path) || 0) + 1);
    }
  }
  counts.topFailingPaths = [...failures].sort((a,b) => b[1] - a[1]).slice(0, 5).map(([path, count]) => ({ path, count }));
  counts.sampled = events.length > 500;
  counts.note = events.length ? "Summary of caller-supplied log events, not Cloudflare account logs." : "No Cloudflare log access is configured. Error counts are unknown.";
  return counts;
}

export function contentOpportunities() {
  return [
    { title: "Gold 15-minute breakout: timezone and session pitfalls", intent: "educational", proof: "Reproducible chart examples", cta: "View Gold Signal Room" },
    { title: "How to backtest Pine Script v6 without misleading metrics", intent: "educational", proof: "Actual inputs, cost assumptions and trade logs", cta: "Try free backtester" },
    { title: "TradingView alerts vs delayed Telegram signals explained", intent: "comparison", proof: "Verified message timestamp case study", cta: "Explore free Telegram channel" },
    { title: "Gold breakout drawdown, recovery time and risk sizing", intent: "educational", proof: "Real backtest equity curve and caveats", cta: "Read strategy breakdown" }
  ].map((item) => ({ ...item, demand: "unverified hypothesis; check Search Console and community discussions before publishing" }));
}
