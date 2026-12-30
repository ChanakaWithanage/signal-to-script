-- Run in D1 Console. Rolling 30 days. Each row is independent.
-- Sessions may repeat across steps. Missing session IDs are excluded from sessions.
-- checkout_ready means a link was issued. Redirects cannot prove provider page load.
-- Order and trial rows show current status by creation date. Emails are a proxy for people.
-- A single attempt may emit several failure events. Do not sum across stages.
WITH activity AS (
 SELECT 'event/' || source AS kind, stage AS result, detail AS reason,
        session_id, attempt_id, NULL AS email
 FROM gold_funnel_events
 WHERE created_ms >= unixepoch('now','-30 days') * 1000
 UNION ALL
 SELECT 'order', status, NULL, NULL, id, lower(trim(email))
 FROM gold_card_orders WHERE created_utc >= datetime('now','-30 days')
 UNION ALL
 SELECT 'trial', status, NULL, NULL, id, lower(trim(email))
 FROM gold_trial_requests WHERE created_at_utc >= datetime('now','-30 days')
 UNION ALL
 SELECT 'checkout issued', 'checkout, short or paid', NULL, NULL, id, lower(trim(email))
 FROM gold_card_orders WHERE created_utc >= datetime('now','-30 days')
 AND status IN ('checkout','short','paid')
)
SELECT kind, result, reason, count(*) AS records,
 count(DISTINCT attempt_id) AS attempts_or_requests,
 CASE WHEN kind LIKE 'event/%' THEN count(DISTINCT nullif(session_id,'')) END AS sessions,
 CASE WHEN kind NOT LIKE 'event/%' THEN count(DISTINCT nullif(email,'')) END AS distinct_emails
FROM activity GROUP BY kind, result, reason ORDER BY kind, result, reason;
