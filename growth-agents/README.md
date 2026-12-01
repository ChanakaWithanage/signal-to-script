# SignalToScript Growth Agents

The Cloudflare Worker provides an authenticated MCP server for nine roles. The Entrepreneur, SEO Expert, Log Analyst, Market Analyst, Developer, QA Specialist, Content Strategist, Trust Reviewer and Tech Lead support the targets of 100,000 monthly visitors and 1,000 active paying customers.

[Operating cycle](OPERATING-CYCLE.md) describes the scheduled implementation run, QA evidence, the Tech Lead's merge decision and verification of Cloudflare Pages releases. The Worker provides evidence and recommendations. The scheduled implementation run uses GitHub to open and merge qualifying PRs. The linked Pages projects deploy the website changes from `main`.

## Worker endpoints

- `GET /health` returns basic service health.
- `POST /review` runs a specialist review. The MCP tool `growth_review` provides the same review and `weekly_growth_review` remains a compatibility alias.
- `/mcp` provides Streamable HTTP tools for targets, public site audits, individual specialist briefs, funnel calculations, sanitized log summaries, sampled Cloudflare Worker metrics and content hypotheses.

Set the `Authorization: Bearer <MCP_SHARED_SECRET>` header for `/review` and `/mcp`.

The Cloudflare Cron Trigger checks at 08:00 UTC daily and performs a review every third UTC day, anchored on December 1, 2026. The separate ChatGPT implementation task runs on the same three-day cycle at 13:30 in Asia/Colombo. A Worker review can use up to nine Workers AI inferences. Cron logs record availability findings and specialist status. The optional public GitHub issue contains deterministic public-site observations.

## Local validation

```sh
cd growth-agents
npm ci
npm test
npx wrangler deploy --dry-run
npx wrangler dev
```

Set `MCP_SHARED_SECRET` in a local ignored `.dev.vars` file using a dedicated random secret. For example, generate one with `openssl rand -hex 32`.

## Worker deployment

Connect the existing GitHub repo to a standalone Cloudflare Worker named `signaltoscript-growth-agents`. For Workers Builds, use `main` as the production branch, `growth-agents` as the root and `npx wrangler deploy` as the deploy command. Wrangler can also deploy the Worker from that directory with `npm ci && npx wrangler deploy`. Set `MCP_SHARED_SECRET` as an encrypted Worker runtime secret. Verify a successful health check, HTTP 401 without authentication, and an authenticated MCP initialization before configuring a private client.

Optional Worker configuration:

- `GITHUB_TOKEN` with Issues read/write for this repository enables one public site audit issue per review date.
- `CLOUDFLARE_ACCOUNT_ID`, `CLOUDFLARE_WORKER_NAMES` and the read-only secret `CLOUDFLARE_ANALYTICS_TOKEN` enable sampled Workers invocation metrics. Sampling and a 100-row query limit apply.

Search Console, analytics and aggregate membership/payment metrics establish the actual growth baseline. Public route checks alone cannot confirm trading-alert delivery or private customer flows.
