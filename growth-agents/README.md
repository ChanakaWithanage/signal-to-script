# SignalToScript Growth Agents (Cloudflare MCP)

This is a **separate** Cloudflare Worker. It does not replace either production Pages project, any Gold alert Worker, or the membership/payment backend.

## What is implemented

- Authenticated Streamable HTTP MCP at `/mcp` using Cloudflare Agents SDK (MCP SDK v2).
- Eight specialist instructions: Entrepreneur, SEO, Log Analyst, Market Analyst, Developer, QA, Content, Trust.
- MCP tools: `growth_targets`, `site_audit`, `agent_brief`, `ask_specialist`, `analyze_logs`, `analyze_funnel`, `content_opportunities`, , `cloudflare_worker_metrics` and `weekly_growth_review`.
- Read-only HTTP SEO/health audits of the **main** site and **Gold** subdomain, including canonicals, title, description, H1, robots and sitemaps.
- Weekly Monday 08:00 UTC scheduled specialist review using the Workers AI binding, with optional GitHub issue delivery.
- Guardrails: recommendations and reports only. **No automatic code merge, production deploy, trading execution, messaging, customer database access or payment changes.**

The log-analysis tool analyzes **sanitized events passed to it**. An optional read-only Cloudflare GraphQL integration retrieves **sampled Worker invocation metrics**, not full private logs; workersInvocationsAdaptive has a 100-row query limit in this implementation and must not be used as a complete traffic or error count. The market-analysis tool returns **hypotheses**, not verified search volume or real-time market research. To assess actual acquisition and conversions, connect Search Console/GA4 and payment metrics (aggregated only) in a later iteration.

## Local setup

From the repository root:

```bash
cd growth-agents
npm install
npm test
npx wrangler dev
```

Set a local secret in `growth-agents/.dev.vars` (file is ignored; do not commit):

```dotenv
MCP_SHARED_SECRET=REPLACE_WITH_A_LONG_RANDOM_SECRET
```

Test `http://localhost:8787/health` and connect an MCP client to `http://localhost:8787/mcp` with an Authorization header: `Bearer <MCP_SHARED_SECRET>`.

## Cloudflare deploy (separate Worker)

1. Verify Cloudflare Workers and Workers AI are enabled on your account. AI usage consumes daily free allocation; check current Cloudflare pricing and keep usage budgets.
2. From `growth-agents/`, run `npm install && npm test`.
3. Run `npx wrangler secret put MCP_SHARED_SECRET`. Generate at least 32 random bytes for this dedicated secret.
4. Run `npx wrangler deploy` and verify `https://signaltoscript-growth-agents.<account>.workers.dev/health`.
5. Configure a **private** MCP client with `https://signaltoscript-growth-agents.<account>.workers.dev/mcp` and the Bearer secret. Do not publish the secret or add the endpoint to the customer-facing site.
6. To deliver weekly reports as GitHub issues, create a fine-grained repository token scoped to this repository with **Issues: read/write** only, and run `npx wrangler secret put GITHUB_TOKEN`. The Worker never needs code-write or deployment permissions.
7. For sampled Cloudflare Worker health metrics, configure `CLOUDFLARE_ACCOUNT_ID` (nonsecret var), `CLOUDFLARE_WORKER_NAMES` (comma-separated allowed Worker names), and a **read-only Analytics token** using `npx wrangler secret put CLOUDFLARE_ANALYTICS_TOKEN`. Do not use an unrestricted Cloudflare API key.
8. Deploy again if you change the Wrangler configuration. The cron runs on **Mondays 08:00 UTC**.

If the GitHub token is not configured, scheduled review status is recorded to Workers Logs and no issue is created. The public `/health` endpoint deliberately reveals no secret metrics. All other endpoints are bearer-protected. Cron triggers run without HTTP bearer authentication but do not expose any public write endpoint.

## Important production precautions

- `MCP_SHARED_SECRET` must **never** be committed or reused with a production service. Rotate it if shared inadvertently.
- Keep the automated GitHub issue content limited to public observations and aggregated statistics; never send full customer emails, Telegram tokens, raw payment webhooks or DB records to the AI model.
- The `/review` endpoint and `weekly_growth_review` tool can generate eight Workers AI completions per invocation. Restrict access, watch quotas and costs, and avoid repeated manual runs.
- Workers Free has very low CPU budgets for cron work. Inference and fetching mainly spend wall time, but heavy scheduled jobs may still need to migrate to Cloudflare Workflows or a paid plan. This is a foundation, not a guarantee of uninterrupted execution at scale.
- The source of truth for customer or revenue metrics is your actual membership database and payment reconciliation, not public chart labels or claimed backtest returns.
- Review all trading performance claims with the underlying historical/live data, cost and drawdown methodology; do not automate financial recommendations or mass social posting.
- GitHub-hosted code is public in the existing repository. Never put config secrets or private account analytics into it.

## Operating rhythm

| Cadence | Owner | Output |
| --- | --- | --- |
| Daily | QA / Log | Inspect site checks, errors, Gold alert timing and conversion breakdowns |
| Weekly (automated) | Entrepreneur + all specialists | One review with evidence, priority and KPI; optional GitHub issue |
| 2x weekly | Content + SEO | Review 1–2 original articles, internal links and free channel CTA; only publish after editorial verification |
| Weekly | Developer | Address highest-impact reviewed tickets in PRs, run tests and confirm rollback |
| Monthly | Entrepreneur | Compare organic sessions, signup conversion, paid conversion, active customers, churn and revenue to actual baseline |

## First analytics integrations to add

1. Google Search Console: clicks, impressions, search terms, pages indexed, average search position.
2. GA4 or first-party privacy-conscious web analytics: landing page, referral source, site-to-Gold click, Telegram click, join intent.
3. D1 aggregate counts: new trial users, request-to-payment success, active paying accounts, renewal, cancellations.
4. Cloudflare Worker metrics are available as a sampled read-only GraphQL adapter when configured; add detailed read-only Observability for exceptions and capture Gold alert delivery timestamps separately.
5. Verified content research: actual TradingView documentation and real Pine charts, dated community questions and comparable competitor feature pages.

## Current repo-specific review findings

- The main publication already has canonical checks and a sitemap.
- The Gold website was missing its own robots/sitemap and canonical/social metadata; this branch adds them.
- On **December 1, 2026**, the site still contains Black Friday promotions after the November 27 event; validate whether the promotion is still active, then review its label, end date and displayed comparison prices **without automatically changing the offer**.
- QA must separately test both public and VIP Telegram delivery, including the current 30-minute delay logic. A public site HTTP audit cannot prove alert freshness.

Business target: **100,000 monthly visitors / 1,000 paying customers**. These are milestones, not current measured performance.
