import {randomToken, hashToken, noStore} from '../_lib/download-access.js';

const DAY = 86400000;
const COOKIE = '__Host-gold_indicator';
const SUPPORT = 'Your trial has ended. Contact support@signaltoscript.com to extend your trial. Follow free Gold alerts on Telegram: https://t.me/goldfreesignalroom (30-minute delay).';

export function indicator(expires) {
  return `//@version=6
// Free Gold Signal Room (30-minute delay): https://t.me/goldfreesignalroom
// Indicator setup and trial support: support@signaltoscript.com
indicator("Gold Breakout 15M · Signal to Script", overlay=true)
if timenow >= ${expires}
    runtime.error("${SUPPORT}")
if not (timeframe.isminutes and timeframe.multiplier == 15)
    runtime.error("Open a 15-minute gold chart to use Gold Breakout 15M.")

string zone = "GMT+3"
int brokerDay = dayofmonth(time, zone)
int sessionHour = hour(time, zone)
bool newDay = na(brokerDay[1]) or brokerDay != brokerDay[1]
var float rangeHigh = na
var float rangeLow = na
var int candles = 0
var int firstHour = na
var int lastHour = na
var int side = 0
var float stop = na
var bool used = false
bool buy = false
bool sell = false
bool exitSignal = false

if barstate.isconfirmed
    if newDay
        exitSignal := side != 0
        rangeHigh := na
        rangeLow := na
        candles := 0
        firstHour := na
        lastHour := na
        side := 0
        stop := na
        used := false
    if sessionHour < 7
        rangeHigh := na(rangeHigh) ? high : math.max(high, rangeHigh)
        rangeLow := na(rangeLow) ? low : math.min(low, rangeLow)
        firstHour := na(firstHour) ? sessionHour : firstHour
        lastHour := sessionHour
        candles += 1
    bool ready = candles >= 20 and firstHour <= 2 and lastHour == 6 and rangeHigh > rangeLow
    if ready and sessionHour >= 7 and sessionHour < 20 and not used
        bool up = high >= rangeHigh
        bool down = low <= rangeLow
        used := up or down
        buy := up and not down
        sell := down and not up
        if buy or sell
            side := buy ? 1 : -1
            stop := buy ? math.max(open, rangeHigh) * 0.99 : math.min(open, rangeLow) * 1.01
    if side != 0 and (hour(time_close, zone) == 20 or sessionHour >= 20 or (side == 1 ? low <= stop : high >= stop))
        exitSignal := true
        side := 0
        stop := na

plot(sessionHour < 20 ? rangeHigh : na, "Overnight high", color=color.teal, style=plot.style_linebr)
plot(sessionHour < 20 ? rangeLow : na, "Overnight low", color=color.orange, style=plot.style_linebr)
plot(stop, "Stop-loss", color=color.red, style=plot.style_linebr)
plotshape(buy, "Buy", shape.labelup, location.belowbar, color.teal, text="BUY", textcolor=color.white)
plotshape(sell, "Sell", shape.labeldown, location.abovebar, color.red, text="SELL", textcolor=color.white)
plotshape(exitSignal, "Exit", shape.xcross, location.abovebar, color.gray)
alertcondition(buy, "Gold BUY", "Gold Breakout 15M BUY")
alertcondition(sell, "Gold SELL", "Gold Breakout 15M SELL")
alertcondition(exitSignal, "Gold EXIT", "Gold Breakout 15M EXIT")
`;
}

function browserToken(request) {
  return request.headers.get('Cookie')?.match(/(?:^|;\s*)__Host-gold_indicator=([a-f0-9]{64})(?:;|$)/)?.[1] || randomToken();
}

function trialCookie(token) {
  return COOKIE+'='+token+'; Path=/; Secure; HttpOnly; SameSite=Lax; Max-Age=31536000';
}

export function onRequestGet({request}) {
  return new Response(null, {status:302, headers:{...noStore(), Location:'/gold-indicator-trial',
    'Set-Cookie':trialCookie(browserToken(request))}});
}

export async function onRequestPost({request, env}) {
  const headers = {...noStore(), 'X-Robots-Tag':'noindex, nofollow'};
  if (request.headers.get('Origin') !== new URL(request.url).origin)
    return new Response('Please open the trial download page.', {status:403, headers});
  let form;
  try { form = await request.formData(); }
  catch { return new Response('Invalid trial request.', {status:400, headers}); }
  const tier = form.get('tier');
  const email = tier === 'email' ? String(form.get('email') || '').trim().toLowerCase() : null;
  if (tier !== 'guest' && (tier !== 'email' || email.length > 254 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)))
    return new Response('Enter a valid email address to get the 10-day trial.', {status:400, headers});
  const token = browserToken(request);
  const key = await hashToken(token);
  const now = Date.now();
  const db = env.DB;
  try {
    await db.prepare('CREATE TABLE IF NOT EXISTS gold_indicator_trials (token_hash TEXT PRIMARY KEY, started_ms INTEGER NOT NULL, expires_ms INTEGER NOT NULL)').run();
    await db.prepare(`CREATE TABLE IF NOT EXISTS gold_indicator_downloads (
      id INTEGER PRIMARY KEY, token_hash TEXT NOT NULL, downloaded_at_utc TEXT NOT NULL,
      email TEXT, country TEXT, region TEXT, city TEXT, trial_days INTEGER NOT NULL)`).run();
    const queries = [db.prepare('INSERT OR IGNORE INTO gold_indicator_trials (token_hash,started_ms,expires_ms) VALUES (?,?,?)')
      .bind(key, now, now + (email ? 10 : 5)*DAY)];
    if (email) queries.push(db.prepare(`UPDATE gold_indicator_trials SET expires_ms = max(expires_ms, started_ms + ?)
      WHERE token_hash = ? AND started_ms + ? > ?`).bind(10*DAY, key, 10*DAY, now));
    const cf = request.cf || {};
    queries.push(db.prepare(`INSERT INTO gold_indicator_downloads (token_hash,downloaded_at_utc,email,country,region,city,trial_days)
      SELECT token_hash,?,?,?,?,?,(expires_ms-started_ms)/86400000 FROM gold_indicator_trials
      WHERE token_hash=? AND expires_ms>?`).bind(new Date(now).toISOString(), email, cf.country || null,
        cf.region || null, cf.city || null, key, now));
    queries.push(db.prepare('SELECT expires_ms FROM gold_indicator_trials WHERE token_hash=?').bind(key));
    const results = await db.batch(queries);
    const expires = results.at(-1).results[0].expires_ms;
    if (!Number.isSafeInteger(expires)) throw Error('Missing expiry');
    if (now >= expires) return new Response(SUPPORT, {status:410, headers});
    headers['Content-Disposition'] = 'attachment; filename="Gold-Breakout-15M-Trial.pine"';
    headers['Content-Type'] = 'text/plain; charset=utf-8';
    headers['X-Content-Type-Options'] = 'nosniff';
    headers['Set-Cookie'] = trialCookie(token);
    return new Response(indicator(expires), {headers});
  } catch {
    return new Response('Download temporarily unavailable. Please try again shortly.', {status:503, headers});
  }
}
