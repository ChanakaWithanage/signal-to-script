import {visitorMeta,utcTime,sriLankaTime} from './checkout-tracking.js';

export const prices={weekly:'6.99',monthly:'14.99',lifetime:'144.99'};
export const minimum={stripe:2,coinbase:2,creditcard:6,googlepay:10,applepay:10,hosted:0};
const christmasEnd=Date.parse('2026-12-28T00:00:00+05:30');
const newYearEnd=Date.parse('2027-01-01T00:00:00+05:30');
export function offer(now=Date.now()){
 const current={...prices};
 const christmas=now>=Date.parse('2026-12-25T00:00:00+05:30')&&now<christmasEnd;
 const newYear=now>=Date.parse('2026-12-26T00:00:00+05:30')&&now<newYearEnd;
 if(christmas)Object.assign(current,{weekly:'2.79',monthly:'6.99',lifetime:'57.99'});
 if(newYear)current.lifetime='19.99';
 const nextChange=christmas?christmasEnd:newYear?newYearEnd:now;
 return {regular:prices,prices:current,minimum,remaining:nextChange-now,newYear};
}
const initialized=new WeakMap();
async function ensure(db){
 if(!initialized.has(db))initialized.set(db,(async()=>{
  await db.prepare(`CREATE TABLE IF NOT EXISTS gold_funnel_events(
   event_id INTEGER PRIMARY KEY, created_ms INTEGER NOT NULL, created_at_utc TEXT NOT NULL,
   created_at_ist TEXT NOT NULL, flow TEXT NOT NULL, stage TEXT NOT NULL, source TEXT NOT NULL,
   attempt_id TEXT, session_id TEXT, order_id TEXT, trial_id TEXT, plan TEXT, usd TEXT,
   provider TEXT, country TEXT, region TEXT, city TEXT, visitor_timezone TEXT,
   browser_timezone TEXT, device TEXT, entry_page TEXT, detail TEXT
  )`).run();
  for(const field of ['attempt_id','order_id','created_ms'])await db.prepare(
   'CREATE INDEX IF NOT EXISTS idx_gold_events_'+field+' ON gold_funnel_events('+field+')').run();
  await db.prepare(`CREATE VIEW IF NOT EXISTS gold_funnel_attempts AS
   SELECT attempt_id,flow,min(created_at_ist) AS started_ist,max(created_at_ist) AS latest_ist,
    max(session_id) AS session_id,max(entry_page) AS entry_page,max(country) AS country,
    max(city) AS city,max(device) AS device,max(plan) AS plan,max(usd) AS usd,
    count(DISTINCT order_id) AS order_attempts,
    max(stage='payment_confirmed' AND source='server') AS paid,
    sum(stage='download_served' AND source='server') AS downloads,
    max(stage='trial_email_accepted' AND source='server') AS trial_email_accepted,
    (SELECT e.stage FROM gold_funnel_events e WHERE e.attempt_id=f.attempt_id ORDER BY e.event_id DESC LIMIT 1) AS last_event,
    (SELECT e.stage FROM gold_funnel_events e WHERE e.attempt_id=f.attempt_id AND e.source='server' ORDER BY e.event_id DESC LIMIT 1) AS last_server_stage,
    (SELECT e.provider FROM gold_funnel_events e WHERE e.attempt_id=f.attempt_id AND e.provider IS NOT NULL ORDER BY e.event_id DESC LIMIT 1) AS provider
   FROM gold_funnel_events f WHERE attempt_id IS NOT NULL GROUP BY attempt_id,flow`).run();
  // Session counts are per local day. Orders and requests include pre-tracking history.
  try {
   await db.prepare(`CREATE VIEW IF NOT EXISTS gold_sales_daily AS
    WITH activity AS (
     SELECT date(created_ms/1000,'unixepoch','+330 minutes') day,stage,session_id,
      NULL AS order_status,NULL AS trial_status,NULL AS buyer
     FROM gold_funnel_events
     UNION ALL
     SELECT date(created_utc,'+330 minutes'),NULL,NULL,status,NULL,lower(trim(email)) FROM gold_card_orders
     UNION ALL
     SELECT date(created_at_utc,'+330 minutes'),NULL,NULL,NULL,status,NULL FROM gold_trial_requests
    )
    SELECT day,
     count(DISTINCT CASE WHEN stage='plans_viewed' THEN session_id END) AS plans_viewed_sessions,
     count(DISTINCT CASE WHEN stage='plan_selected' THEN session_id END) AS plan_selected_sessions,
     count(DISTINCT CASE WHEN stage='checkout_submitted' THEN session_id END) AS checkout_submitted_sessions,
     count(DISTINCT CASE WHEN stage='redirect_requested' THEN session_id END) AS redirect_requested_sessions,
     count(DISTINCT CASE WHEN stage='checkout_cancelled' THEN session_id END) AS checkout_cancelled_sessions,
     count(DISTINCT CASE WHEN stage='checkout_invalid' THEN session_id END) AS checkout_invalid_sessions,
     count(DISTINCT CASE WHEN stage='trial_rate_limited' THEN session_id END) AS trial_rate_limited_sessions,
     count(DISTINCT buyer) AS order_emails,
     count(CASE WHEN order_status='checkout' THEN 1 END) AS unpaid_orders,
     count(CASE WHEN order_status='failed' THEN 1 END) AS failed_orders,
     count(CASE WHEN order_status='paid' THEN 1 END) AS paid_orders,
     count(trial_status) AS saved_trials,
     count(CASE WHEN trial_status='failed' THEN 1 END) AS mail_failed,
     count(CASE WHEN trial_status='pending' THEN 1 END) AS mail_pending,
     count(CASE WHEN trial_status='sent' THEN 1 END) AS mail_accepted
    FROM activity GROUP BY day ORDER BY day DESC`).run();
  } catch { console.error('Gold daily view unavailable') }
 })());
 try{await initialized.get(db)}catch(e){initialized.delete(db);throw e}
}
export function logger(env,flow,{request,body={},order,trialId,source='server'}={}){
 const db=env.DB;
 const plan=order?.plan??(typeof body?.plan==='string'&&Object.hasOwn(prices,body.plan)?body.plan:null);
 const provider=order?.provider??(typeof body?.provider==='string'&&Object.hasOwn(minimum,body.provider)?body.provider:null);
 const attempt=typeof body?.attemptId==='string'&&/^[a-f0-9-]{36}$/.test(body.attemptId)?body.attemptId:request?crypto.randomUUID():null;
 const meta=visitorMeta(request||{},{sessionId:typeof body?.sessionId==='string'?body.sessionId:null});
 const timezone=typeof body?.browserTimezone==='string'&&/^[A-Za-z_+/-]{1,60}$/.test(body.browserTimezone)?body.browserTimezone:null;
 const device=request?(/mobile|android|iphone|ipad/i.test(request.headers.get('user-agent')||'')?'mobile':'desktop'):null;
 const page=['home','strategy','study','challenge','checkout','gold_room','pricing','popup','ny_banner','ny_popup','other'].includes(body?.entry)?body.entry:null;
 return async(stage,detail=null)=>{
  const ms=Date.now();
  try{
   await ensure(db);
   await db.prepare(`INSERT INTO gold_funnel_events(created_ms,created_at_utc,created_at_ist,flow,stage,source,
    attempt_id,session_id,order_id,trial_id,plan,usd,provider,country,region,city,visitor_timezone,browser_timezone,device,entry_page,detail)
    VALUES(?,?,?,?,?,?,COALESCE(?,(SELECT attempt_id FROM gold_funnel_events WHERE order_id=? AND attempt_id IS NOT NULL ORDER BY event_id LIMIT 1)),?,?,?,?,?,?,?,?,?,?,?,?,?,?)`)
    .bind(ms,utcTime(ms),sriLankaTime(ms),flow,stage,source,attempt,order?.id??null,meta.sessionId,order?.id??null,
     trialId??null,plan,order?.usd??offer().prices[plan]??null,provider,meta.country,meta.region,meta.city,meta.timezone,timezone,device,page,detail).run();
   return true;
  }catch{console.error('Gold event write failed',stage);return false}
 };
}
