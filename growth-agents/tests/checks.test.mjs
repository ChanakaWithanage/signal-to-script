import test from "node:test";
import assert from "node:assert/strict";
import { AGENTS, TARGETS, role } from "../src/personas.js";
import { htmlSignals, inspectResponse, runSiteAudit, summarizeFunnel, summarizeLogs, contentOpportunities } from "../src/checks.js";

test("specialists are distinct and growth targets are explicit", () => {
  assert.equal(Object.keys(AGENTS).length, 9);
  assert.equal(role("tech_lead").name, "Tech Lead");
  assert.equal(TARGETS.monthlyVisitors, 100000);
  assert.equal(TARGETS.payingCustomers, 1000);
  assert.throws(() => role("unlisted"));
});

test("on-page SEO audit detects missing canonical and social image", () => {
  const html = '<title>Test</title><h1>Test</h1><meta name="description" content="Example"><meta property="og:title" content="Test"><meta property="og:description" content="Example">';
  const findings = htmlSignals(html, "https://signaltoscript.com/");
  assert.ok(findings.issues.includes("Missing canonical URL"));
  assert.ok(findings.issues.includes("Missing Open Graph image"));
});

test("site audit uses only fixed first-party URLs", async () => {
  const fetcher = async (url) => ({
    status: 200,
    text: async () => url.endsWith(".xml")
      ? '<urlset><url><loc>https://signaltoscript.com/</loc></url></urlset>'
      : url.endsWith("robots.txt")
        ? "User-agent: *\nSitemap: https://signaltoscript.com/sitemap.xml"
        : '<title>Test</title><h1>Test</h1><link rel="canonical" href="' + url + '">'
  });
  const report = await runSiteAudit(fetcher, new Date("2026-11-01T00:00:00Z"));
  assert.equal(report.pages.length, 8);
  assert.equal(report.pages.filter((p) => p.status === 200).length, 8);
  assert.ok(report.pages.every((page) => new URL(page.url).hostname.endsWith("signaltoscript.com")));
});

test("dated promotions are review warnings, not automatic rewrites", () => {
  const finding = inspectResponse("home", "https://signaltoscript.com/", 200, '<title>Black Friday</title><h1>Sale</h1>', true, new Date("2026-12-01T00:00:00Z"));
  assert.ok(finding.issues.some((i) => i.includes("Review dated Black Friday")));
});

test("funnel calculation distinguishes targets from actuals and handles zero", () => {
  const f = summarizeFunnel({ visits: 1000, signups: 100, leads: 50, purchases: 10, activeCustomers: 9 });
  assert.equal(f.purchaseRatePct, 1);
  assert.equal(f.customerGap, 991);
  assert.equal(summarizeFunnel({ visits: 0 }).purchaseRatePct, null);
});

test("log parser reports failures and strips query strings from paths", () => {
  const report = summarizeLogs([
    { status: 500, path: "/api/login?token=private" },
    { status: 403, path: "/api/login?email=a" },
    { status: 200, message: "Telegram signal delay reported" }
  ]);
  assert.equal(report.serverErrors, 1);
  assert.equal(report.clientErrors, 1);
  assert.equal(report.signalDelayReports, 1);
  assert.equal(report.topFailingPaths[0].path, "/api/login");
  assert.equal(summarizeLogs([]).note.includes("unknown"), true);
});

test("content ideas are transparently unverified and not claims of demand", () => {
  assert.ok(contentOpportunities().every((item) => item.demand.includes("unverified hypothesis")));
});
