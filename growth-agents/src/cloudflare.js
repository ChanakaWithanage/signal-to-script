const GRAPHQL_ENDPOINT = "https://api.cloudflare.com/client/v4/graphql";

// Cloudflare's workersInvocationsAdaptive dataset is sampled. Totals below describe
// the returned rows, NOT complete account-wide production request totals.
export async function cloudflareWorkerMetrics(env, name = "gold-signal-room-alerts", hours = 24, fetcher = fetch, now = new Date()) {
  if (!env.CLOUDFLARE_ACCOUNT_ID || !env.CLOUDFLARE_ANALYTICS_TOKEN) {
    return { configured: false, note: "Missing CLOUDFLARE_ACCOUNT_ID or read-only CLOUDFLARE_ANALYTICS_TOKEN." };
  }
  const allowlist = String(env.CLOUDFLARE_WORKER_NAMES || "gold-signal-room-alerts,signaltoscript-growth-agents")
    .split(",").map((x) => x.trim()).filter(Boolean);
  if (!allowlist.includes(name)) throw new Error("Worker name not on configured allowlist");
  if (!Number.isInteger(hours) || hours < 1 || hours > 24) throw new Error("Hours must be 1-24");
  const start = new Date(now.getTime() - hours * 3600000);
  const query = [
    "query GetWorkersAnalytics($accountTag: string, $datetimeStart: string, $datetimeEnd: string, $scriptName: string) {",
    "viewer { accounts(filter: { accountTag: $accountTag }) {",
    "workersInvocationsAdaptive(limit: 100, filter: { scriptName: $scriptName, datetime_geq: $datetimeStart, datetime_leq: $datetimeEnd }) {",
    "sum { requests errors subrequests }",
    "dimensions { datetime scriptName status }",
    "} } } }"
  ].join(" ");
  const response = await fetcher(GRAPHQL_ENDPOINT, {
    method: "POST",
    headers: {
      Authorization: "Bearer " + env.CLOUDFLARE_ANALYTICS_TOKEN,
      "Content-Type": "application/json",
      Accept: "application/json"
    },
    body: JSON.stringify({ query, variables: {
      accountTag: env.CLOUDFLARE_ACCOUNT_ID,
      datetimeStart: start.toISOString(),
      datetimeEnd: now.toISOString(),
      scriptName: name
    }}),
    signal: AbortSignal.timeout(10000)
  });
  if (!response.ok) throw new Error("Cloudflare GraphQL request failed: HTTP " + response.status);
  const data = await response.json();
  if (data.errors?.length) throw new Error("Cloudflare GraphQL rejected the metrics query");
  const rows = data?.data?.viewer?.accounts?.[0]?.workersInvocationsAdaptive;
  if (!Array.isArray(rows)) throw new Error("Cloudflare metrics dataset was unavailable");
  const byStatus = {};
  let sampledRequests = 0;
  let sampledErrors = 0;
  for (const row of rows) {
    sampledRequests += Number(row.sum?.requests) || 0;
    sampledErrors += Number(row.sum?.errors) || 0;
    const status = String(row.dimensions?.status || "unknown");
    byStatus[status] = (byStatus[status] || 0) + (Number(row.sum?.requests) || 0);
  }
  return {
    configured: true, source: "Cloudflare GraphQL workersInvocationsAdaptive",
    worker: name, start: start.toISOString(), end: now.toISOString(), rows: rows.length,
    sampledRequests, sampledErrors, byStatus,
    incomplete: rows.length === 100,
    note: "Sampling and the 100-row limit mean these are NOT exhaustive traffic or error totals. Inspect Workers Observability for full incidents."
  };
}
