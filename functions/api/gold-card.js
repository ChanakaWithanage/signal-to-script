import {indicator} from './gold-indicator.js';
import {sendEmail} from '../_lib/gold-trial.js';

const wallet='0xbf0Ee5FC3b8DD9A9CDff376a7d39b4C6C34Ad7F0';
import {logger,offer,minimum} from '../_lib/gold-events.js';
const reply=(data,status=200)=>Response.json(data,{status,headers:{'Cache-Control':'no-store'}});
const unavailable=stage=>reply({stage,error:'Card checkout is unavailable. Please contact support for payment instructions.'},503);

export async function onRequestPost({request,env}){
 if(request.headers.get('Origin')!=='https://signaltoscript.com'||!request.headers.get('Content-Type')?.startsWith('application/json'))return reply({},403);
 const data=await request.json().catch(()=>null);
 const id=crypto.randomUUID(),key=crypto.randomUUID(),db=env.DB;
 const {prices}=offer();
 const log=logger(env,'purchase',{request,body:data,order:{id,usd:typeof data?.plan==='string'&&Object.hasOwn(prices,data.plan)?prices[data.plan]:null,provider:data?.provider==null?'hosted':null}});
 await log('checkout_submitted');
 const plan=data?.plan,email=typeof data?.email==='string'?data.email.trim().toLowerCase():'';
 if(typeof plan!=='string'||!Object.hasOwn(prices,plan)||email.length>254||!/^[-a-z0-9._+]+@[a-z0-9.-]+\.[a-z]{2,63}$/.test(email)){await log('invalid_input');return reply({error:'Check your plan and email address.'},400);}
 if(data.quotedUsd!==undefined&&data.quotedUsd!==prices[plan]){
  await log('price_changed');
  return reply({error:'The price has changed. Refresh to review the current price before paying.'},409);
 }
 const provider=data.provider??'hosted';

 if(typeof provider!=='string'||!Object.hasOwn(minimum,provider)||Number(prices[plan])<minimum[provider]){await log('invalid_provider');return reply({error:'Choose an available payment method.'},400);}
 let stage='storage';
 try{
  await db.prepare(`CREATE TABLE IF NOT EXISTS gold_card_orders(
   id TEXT PRIMARY KEY, callback_key TEXT UNIQUE, email TEXT, plan TEXT, usd TEXT,
   created_utc TEXT DEFAULT CURRENT_TIMESTAMP, status TEXT, tracking TEXT,
   polygon_address TEXT, received TEXT, coin TEXT, txid TEXT, notified INTEGER DEFAULT 0)`).run();
  await db.prepare(`CREATE TABLE IF NOT EXISTS gold_card_delivery(
   id TEXT PRIMARY KEY, provider TEXT NOT NULL, ipn TEXT NOT NULL, paid_ms INTEGER, tx TEXT UNIQUE,
   next_check INTEGER DEFAULT 0, notified INTEGER DEFAULT 0)`).run();
  const result=await db.prepare(`INSERT INTO gold_card_orders(id,callback_key,email,plan,usd,status)
   SELECT ?,?,?,?,?,'starting' WHERE (SELECT COUNT(*) FROM gold_card_orders WHERE created_utc>datetime('now','-1 minute'))<30
   AND (SELECT COUNT(*) FROM gold_card_orders WHERE email=? AND created_utc>datetime('now','-5 minutes'))<6`).bind(id,key,email,plan,prices[plan],email).run();
  if(!result.meta.changes){await log('rate_limited');return reply({error:'Please wait a few minutes before retrying.'},429);}
  await log('order_created');
  const callback='https://signaltoscript.com/api/gold-card?order='+key;
  const api=new URL('https://api.card2crypto.org/control/wallet.php');
  api.search=new URLSearchParams({address:wallet,callback});
  stage='gateway';
  await log('gateway_requested');
  const res=await fetch(api.href,{headers:{Accept:'application/json','User-Agent':'SignalToScript/1.0 (+https://signaltoscript.com)'},redirect:'manual'});
  stage='gateway-'+res.status;
  if(!res.ok)throw Error();
  const account=await res.json();
  stage=account.address_in?'tracking':'session';
  if(!account.address_in||!/^0x[a-f0-9]{40}$/i.test(account.polygon_address_in)||decodeURIComponent(account.callback_url)!==callback)throw Error();
  stage='save';
  if(!account.ipn_token)throw Error();
  const url=new URL(provider==='hosted'?'https://pay.card2crypto.org/pay.php':'https://pay.card2crypto.org/process-payment.php');
  await db.prepare('INSERT INTO gold_card_delivery(id,provider,ipn,next_check) VALUES(?,?,?,?)').bind(id,provider,decodeURIComponent(account.ipn_token),Date.now()+120000).run();
  url.search=new URLSearchParams({address:decodeURIComponent(account.address_in),amount:prices[plan],provider,email,currency:'USD'});
  await db.prepare("UPDATE gold_card_orders SET status='checkout',tracking=?,polygon_address=? WHERE id=?").bind(account.address_in,account.polygon_address_in,id).run();
  await log('checkout_ready');
  return reply({url:url.href,id});
 }catch(err){
  if(stage==='gateway')stage+='-'+err.name;
  try{await db.prepare("UPDATE gold_card_orders SET status='failed' WHERE id=?").bind(id).run()}catch{}
  await log('checkout_failed',stage);
  return unavailable(stage);
 }
}

const day=86400000;
const validId=s=>/^[a-f0-9-]{36}$/.test(s);
const expires=o=>o.plan==='lifetime'?null:o.paid_ms+(o.plan==='weekly'?7:30)*day;
const selectOrder=`SELECT o.id,o.plan,o.email,o.usd,o.status,o.txid,d.provider,d.ipn,d.paid_ms,d.next_check,d.notified
 FROM gold_card_orders o JOIN gold_card_delivery d ON d.id=o.id`;
async function notify(env,o,log){
 const db=env.DB;
 const claimed=await db.prepare('UPDATE gold_card_delivery SET notified=-1 WHERE id=? AND notified=0').bind(o.id).run();
 if(!claimed.meta.changes)return;
 try{
  await log('email_requested');
  const link='https://signaltoscript.com/api/gold-card?download='+o.id;
  await sendEmail(env,{to:o.email,subject:'Download your Gold Breakout 15M indicator',text:
   'Your '+o.plan+' payment is confirmed. Download your indicator here:\n'+link+
   '\n\nKeep this link private. Open the .pine file as text, paste it into the TradingView Pine Editor and add it to your 15-minute XAUUSD chart.'+
   (expires(o)?'\nAccess ends '+new Date(expires(o)).toUTCString()+'.':'')+'\nNeed help? support@signaltoscript.com'});
  await db.prepare('UPDATE gold_card_delivery SET notified=1 WHERE id=?').bind(o.id).run();
  await log('email_accepted');
 }catch{
  await log('email_failed');
  await db.prepare('UPDATE gold_card_delivery SET notified=0 WHERE id=?').bind(o.id).run();
 }
}
// Check the order's private payment token on notification. Browser polling reads D1 only,
// except for a delayed reconciliation after a missed or premature callback.
async function confirm(env,o,force,log){
 const db=env.DB,now=Date.now();
 if(o.paid_ms||(!force&&o.next_check>now))return;
 const claim=await db.prepare('UPDATE gold_card_delivery SET next_check=? WHERE id=? AND paid_ms IS NULL AND next_check<=?')
  .bind(now+180000,o.id,force?now+150000:now).run();
 if(!claim.meta.changes)return;
 await log('verification_started',force?'callback':'reconciliation');
 const url=new URL('https://api.card2crypto.org/control/payment-status.php');
 url.searchParams.set('ipn_token',o.ipn);
 let info;
 try{
  const r=await fetch(url.href,{headers:{Accept:'application/json','Cache-Control':'no-cache'},redirect:'manual',cache:'no-store'});
  if(!r.ok)return log('verification_failed','http_'+r.status);
  info=await r.json();
 }catch{return log('verification_failed','network_or_json')}
 if(info?.status!=='paid')return log(info?.status==='unpaid'?'payment_pending':'verification_failed');
 if(!/^0x[a-f0-9]{64}$/i.test(info.txid_out))return log('verification_failed','transaction');
 const tx=info.txid_out.toLowerCase(),amount=String(info.value_coin);
 if(!/^\d{1,12}(\.\d{1,18})?$/.test(amount)||!['polygon_usdc','bep20_usdc','polygon_usdt','bep20_usdt'].includes(info.coin))return log('verification_failed','amount_or_currency');
 const tolerance=Number(env.GOLD_FEE_TOLERANCE_PERCENT??50);
 const percent=Number.isInteger(tolerance)&&tolerance>=0&&tolerance<=50?tolerance:0;
 const [whole,fraction='']=amount.split('.');
 const sufficient=BigInt(whole+fraction.padEnd(18,'0'))*100n>=BigInt(o.usd.replace('.',''))*10n**16n*BigInt(100-percent);
 if(!sufficient){
  await db.prepare("UPDATE gold_card_orders SET status='short',received=?,coin=?,txid=? WHERE id=? AND status!='paid'").bind(amount,info.coin,tx,o.id).run();
  o.status='short';await log('payment_short');return;
 }
 const update=await db.prepare('UPDATE OR IGNORE gold_card_delivery SET paid_ms=?,tx=? WHERE id=? AND paid_ms IS NULL').bind(now,tx,o.id).run();
 if(!update.meta.changes)return log('duplicate_or_already_paid');
 o.paid_ms=now;
 await log('payment_confirmed');
 await db.prepare("UPDATE gold_card_orders SET status='paid',received=?,coin=?,txid=? WHERE id=?").bind(amount,info.coin,tx,o.id).run();
}
export async function onRequestGet(ctx){
 const {request,env}=ctx,q=new URL(request.url).searchParams,db=env.DB;
 if(q.get('offer')==='current')return reply(offer());
 const callback=q.has('order'),download=q.has('download');
 const key=callback?q.get('order'):download?q.get('download'):q.get('status');
 if(!validId(key))return reply({},400);
 const o=await db.prepare(selectOrder+(callback?' WHERE o.callback_key=?':' WHERE o.id=?')).bind(key).first();
 if(!o)return reply({},404);
 const log=logger(env,'purchase',{order:o});
 if(callback)await log('callback_received');
 if(!o.paid_ms&&(o.status==='checkout'||(callback&&o.status==='short'))&&(callback||!o.next_check||o.next_check<=Date.now()))await confirm(env,o,callback,log);
 if(o.paid_ms&&!o.notified){
  const job=notify(env,o,log);
  if(ctx.waitUntil)ctx.waitUntil(job);else await job;
 }
 if(callback)return o.paid_ms||o.status==='short'?reply({ok:true}):reply({pending:true},503);
 const end=o.paid_ms?expires(o):null;
 const status=!o.paid_ms?(o.status==='short'?'short':'pending'):end&&Date.now()>=end?'expired':'paid';
 if(!download)return reply({status});
 if(status!=='paid'){await log('download_denied',status);return reply({status},403)}
 let script=indicator(end).replace('Your trial has ended.','Your access has ended.');
 if(!end)script=script.replace(/if timenow >= null\n    runtime.error\([^\n]+\)\n/,'');
 await log('download_served');
 return new Response(script,{headers:{'Content-Type':'application/octet-stream','Cache-Control':'private, no-store',
 'X-Content-Type-Options':'nosniff','Referrer-Policy':'no-referrer',
 'Content-Disposition':'attachment; filename="Gold-Breakout-15M-'+o.plan+'.pine"'}});
}
