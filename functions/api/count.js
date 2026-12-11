const AVAILABLE = new Set(['supertrend-dema-reversal','1r-bear-breakout-achievements','goat-trap-pinbar-3ls-combo','supertrend-visual-bridge','no-wick-ema-retest-strategy','gold-breakout-15m','gold-indicator-trial']);
export async function onRequestGet({ request, env }) {
  const slug = new URL(request.url).searchParams.get('script');
  if (!AVAILABLE.has(slug)) return Response.json({ error: 'Unknown script' }, { status: 404, headers: { 'Cache-Control': 'no-store' } });
  if (!env.DB) return Response.json({ count: null, configured: false }, { headers: { 'Cache-Control': 'no-store' } });
  try {
    if (slug === 'gold-indicator-trial') {
      const row = await env.DB.prepare('SELECT COUNT(*) AS trials FROM gold_indicator_trials WHERE started_ms >= ?')
        .bind(Date.parse('2026-12-09T11:55:16Z')).first();
      return Response.json({ trial_starts_since_launch: row.trials }, {headers:{'Cache-Control':'no-store'}});
    }
    const record = await env.DB.prepare('SELECT downloads FROM script_downloads WHERE slug = ?').bind(slug).first();
    return Response.json({ count: Number(record?.downloads ?? 0) }, { headers: { 'Cache-Control': 'no-store' } });
  } catch {
    return Response.json({ count: null, configured: false }, { status: 503, headers: { 'Cache-Control': 'no-store' } });
  }
}
