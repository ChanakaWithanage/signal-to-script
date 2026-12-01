import test from "node:test";
import assert from "node:assert/strict";
import { cloudflareWorkerMetrics } from "../src/cloudflare.js";

test("Cloudflare metrics do not run without account credentials", async () => {
  const result = await cloudflareWorkerMetrics({});
  assert.equal(result.configured, false);
});

test("Cloudflare worker allowlist blocks querying unrelated services", async () => {
  await assert.rejects(() => cloudflareWorkerMetrics({
    CLOUDFLARE_ACCOUNT_ID: "account", CLOUDFLARE_ANALYTICS_TOKEN: "token",
    CLOUDFLARE_WORKER_NAMES: "gold-signal-room-alerts"
  }, "payment-processor"), /allowlist/);
});

test("Cloudflare metrics report clearly marked sampled observations", async () => {
  const mockFetch = async (url, options) => {
    assert.equal(url, "https://api.cloudflare.com/client/v4/graphql");
    assert.equal(options.method, "POST");
    assert.equal(JSON.parse(options.body).variables.scriptName, "gold-signal-room-alerts");
    return { ok: true, json: async () => ({ data: { viewer: { accounts: [{
      workersInvocationsAdaptive: [
        { sum: { requests: 12, errors: 2 }, dimensions: { status: "error" } },
        { sum: { requests: 40, errors: 0 }, dimensions: { status: "success" } }
      ]
    }] } } }) };
  };
  const metrics = await cloudflareWorkerMetrics({
    CLOUDFLARE_ACCOUNT_ID: "account", CLOUDFLARE_ANALYTICS_TOKEN: "token"
  }, "gold-signal-room-alerts", 2, mockFetch, new Date("2026-12-01T00:00:00Z"));
  assert.equal(metrics.sampledErrors, 2);
  assert.equal(metrics.sampledRequests, 52);
  assert.ok(metrics.note.includes("NOT exhaustive"));
});
