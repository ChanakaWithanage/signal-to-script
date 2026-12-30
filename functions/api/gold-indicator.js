import {logger} from '../_lib/gold-events.js';
import {sendEmail} from '../_lib/gold-trial.js';

const SUPPORT = 'Your trial has ended. Contact support@signaltoscript.com to request an extension or buy lifetime access at https://signaltoscript.com/gold-indicator-trial#plans. Follow free Gold alerts on Telegram: https://t.me/goldfreesignalroom (30-minute delay).';

export function indicator(expires) {
  return `//@version=6
// Free Gold Signal Room (30-minute delay): https://t.me/goldfreesignalroom
// Paste into TradingView Pine Editor and select Add to chart on XAUUSD 15m.
// Lifetime access: https://signaltoscript.com/gold-indicator-trial#plans
// Setup or trial extensions: support@signaltoscript.com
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

const headers={'Cache-Control':'no-store'};
const reply=(data,status=200)=>Response.json(data,{status,headers});
export function onRequestGet(){
 return new Response(null,{status:303,headers:{...headers,Location:'/gold-indicator-trial'}});
}
export async function onRequestPost({request,env}){
 const origin=request.headers.get('Origin');
 if(origin && origin!==new URL(request.url).origin)return reply({},403);
 if(!request.headers.get('Content-Type')?.startsWith('application/json'))return reply({},415);
 const data=await request.json().catch(()=>null);
 const db=env.DB,id=crypto.randomUUID();
 const log=logger(env,'trial',{request,body:data,trialId:id});
 await log('trial_submitted');
 const email=typeof data?.email==='string'?data.email.trim().toLowerCase():'';
 if(email.length>254||!/^[^\s@<>]{1,64}@[^\s@<>]+\.[a-z]{2,63}$/.test(email)){await log('trial_invalid_email');return reply({error:'Enter a valid email address.'},400);}
 try{
  await db.prepare("CREATE TABLE IF NOT EXISTS gold_trial_requests(id TEXT PRIMARY KEY,email TEXT NOT NULL,created_at_utc TEXT DEFAULT CURRENT_TIMESTAMP,country TEXT,status TEXT NOT NULL)").run();
  const result=await db.prepare("INSERT INTO gold_trial_requests(id,email,country,status) SELECT ?,?,?,'pending' WHERE NOT EXISTS (SELECT 1 FROM gold_trial_requests WHERE email=? AND created_at_utc>datetime('now','-5 minutes')) AND (SELECT COUNT(*) FROM gold_trial_requests WHERE created_at_utc>datetime('now','-1 minute'))<20").bind(id,email,request.cf?.country||null,email).run();
  if(!result.meta.changes){await log('trial_rate_limited');return reply({error:'Please wait a few minutes before trying again.'},429);}
  await log('trial_saved');
  let sent=false;
  try{
   await sendEmail(env,{to:'support@signaltoscript.com',subject:'Gold Breakout 15M — free trial request',text:'Please contact '+email+' to arrange a free Gold Breakout 15M indicator trial.\nRequest '+id});
   sent=true;await log('trial_email_accepted');
  }catch(err){
   const http=/^Email delivery returned (\d{3})$/.exec(err?.message);
   const reason=!env.RESEND_API_KEY?'missing_api_key':
    err?.message==='Email delivery has not been configured.'?'invalid_sender':
    http?'resend_http_'+http[1]:err?.name==='TimeoutError'?'timeout':'network_error';
   await log('trial_email_failed',reason);
   return reply({saved:true,error:'Request saved, but support could not be notified. Please use the email link below instead of submitting again.'},503);
  }finally{
   try{await db.prepare('UPDATE gold_trial_requests SET status=? WHERE id=?').bind(sent?'sent':'failed',id).run()}
   catch{await log('trial_status_update_failed')}
  }
  return reply({ok:true});
 }catch{await log('trial_failed');return reply({error:'Could not confirm your request. Please send your request using the email link below.'},503)}
}
