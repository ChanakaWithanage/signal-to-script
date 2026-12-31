import {randomToken, hashToken, noStore} from './download-access.js';

const DAY = 86400000;

export function indicatorTrial({cookie, landing, filename, tablePrefix, expiredMessage, indicator, direct = false}) {
  // The prefix and cookie are constants supplied by the route, never request data.
  const trialsTable = tablePrefix + '_trials';
  const downloadsTable = tablePrefix + '_downloads';
  const tokenPattern = new RegExp('(?:^|;\\s*)' + cookie + '=([a-f0-9]{64})(?:;|$)');

  function browserToken(request) {
    return request.headers.get('Cookie')?.match(tokenPattern)?.[1] || randomToken();
  }

  function trialCookie(token) {
    return cookie+'='+token+'; Path=/; Secure; HttpOnly; SameSite=Lax; Max-Age=31536000';
  }

  function onRequestGet({request, env}) {
    if (direct) {
      const purpose = request.headers.get('Sec-Purpose') || request.headers.get('Purpose') || '';
      if (request.method === 'HEAD' || /prefetch|prerender/i.test(purpose))
        return new Response(null, {status:204, headers:noStore()});
      return issue(request, env, null);
    }
    return new Response(null, {status:302, headers:{...noStore(), Location:landing,
      'Set-Cookie':trialCookie(browserToken(request))}});
  }

  async function onRequestPost({request, env}) {
    const headers = {...noStore(), 'X-Robots-Tag':'noindex, nofollow'};
    if (request.headers.get('Origin') !== new URL(request.url).origin)
      return new Response('Please open the trial download page.', {status:403, headers});
    if (direct) return issue(request, env, null); // Cached forms cannot upgrade a trial.
    let form;
    try { form = await request.formData(); }
    catch { return new Response('Invalid trial request.', {status:400, headers}); }
    const tier = form.get('tier');
    const email = tier === 'email' ? String(form.get('email') || '').trim().toLowerCase() : null;
    if (tier !== 'guest' && (tier !== 'email' || email.length > 254 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)))
      return new Response('Enter a valid email address to get the 10-day trial.', {status:400, headers});
    return issue(request, env, email);
  }

  async function issue(request, env, email) {
    const headers = {...noStore(), 'X-Robots-Tag':'noindex, nofollow'};
    const token = browserToken(request);
    const key = await hashToken(token);
    const now = Date.now();
    const db = env.DB;
    try {
      await db.prepare(`CREATE TABLE IF NOT EXISTS ${trialsTable} (token_hash TEXT PRIMARY KEY, started_ms INTEGER NOT NULL, expires_ms INTEGER NOT NULL)`).run();
      await db.prepare(`CREATE TABLE IF NOT EXISTS ${downloadsTable} (
        id INTEGER PRIMARY KEY, token_hash TEXT NOT NULL, downloaded_at_utc TEXT NOT NULL,
        email TEXT, country TEXT, region TEXT, city TEXT, trial_days INTEGER NOT NULL)`).run();
      const queries = [db.prepare(`INSERT OR IGNORE INTO ${trialsTable} (token_hash,started_ms,expires_ms) VALUES (?,?,?)`)
        .bind(key, now, now + (email ? 10 : 5)*DAY)];
      if (email) queries.push(db.prepare(`UPDATE ${trialsTable} SET expires_ms = max(expires_ms, started_ms + ?)
        WHERE token_hash = ? AND started_ms + ? > ?`).bind(10*DAY, key, 10*DAY, now));
      const cf = request.cf || {};
      queries.push(db.prepare(`INSERT INTO ${downloadsTable} (token_hash,downloaded_at_utc,email,country,region,city,trial_days)
        SELECT token_hash,?,?,?,?,?,(expires_ms-started_ms)/86400000 FROM ${trialsTable}
        WHERE token_hash=? AND expires_ms>?`).bind(new Date(now).toISOString(), email, cf.country || null,
          cf.region || null, cf.city || null, key, now));
      queries.push(db.prepare(`SELECT expires_ms FROM ${trialsTable} WHERE token_hash=?`).bind(key));
      const results = await db.batch(queries);
      const expires = results.at(-1).results[0].expires_ms;
      if (!Number.isSafeInteger(expires)) throw Error('Missing expiry');
      if (now >= expires) return new Response(expiredMessage, {status:410, headers});
      headers['Content-Disposition'] = 'attachment; filename="'+filename+'"';
      headers['Content-Type'] = 'text/plain; charset=utf-8';
      headers['X-Content-Type-Options'] = 'nosniff';
      headers['Set-Cookie'] = trialCookie(token);
      return new Response(indicator(expires), {headers});
    } catch {
      return new Response('Download temporarily unavailable. Please try again shortly.', {status:503, headers});
    }
  }

  return {onRequestGet, onRequestPost};
}
