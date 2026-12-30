# Gold trade desk

Visit /trade-admin on signaltoscript.com in Safari or Chrome. Use the owner Google account. Add the page to the home screen for quick access. The public page and stream keep reading /gold-challenge.json.

1. Copy a single Bybit XAUUSD position row with its MT5 timestamp or enter the fields manually. Include the full position ID when available. Use the actual MT5 time and fill price.
2. Review the public message, then confirm. Opening, updating levels and closing all require a separate confirmation. No orders are sent to a broker.
3. To close, tap Record exit and paste the full closing row or enter the actual exit, time and signed net P&L after costs. The sign toggle works on phone keyboards without a minus key. Only full closes are supported.
4. If the network drops after confirmation, refresh and check the public ledger before retrying. A stale version cannot publish twice. Refresh discards unsaved fields.

## Operations

The main site's D1 binding is DB. Apply scripts/trade-admin.sql before deployment. Provision a single row with id 1 in challenge_owner using the approved verified Google address in the private D1 console. Pin google_sub to the matching free_google_members account when available. Keep addresses and credential material out of Git. Without a matching owner, publication is disabled.

The original public/gold-challenge.json is the seed only. Once a revision exists, the latest D1 document is authoritative. Use the desk for future updates, including laptop updates. Never deploy an older static-only website as a rollback after publishing trades. Export the current public JSON first. Each successful publish appends one snapshot to challenge_revisions. Use those snapshots for reconciliation. Do not edit previous revisions. The same reader powers the public JSON and RSS.

Run node --test tests/trade-admin.test.mjs with Node 23 or newer. Tests use in-memory SQLite and a fake session. Never test publication with sample data on production.
