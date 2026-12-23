import {sendEmail} from '../_lib/gold-trial.js';

const wallet='0xbf0Ee5FC3b8DD9A9CDff376a7d39b4C6C34Ad7F0';
const prices={weekly:'4.99',monthly:'14.99',lifetime:'144.99'};
const reply=(data,status=200)=>Response.json(data,{status,headers:{'Cache-Control':'no-store'}});
const unavailable=stage=>reply({stage,error:'Card checkout is unavailable. Please contact support for payment instructions.'},503);

export async function onRequestPost({request,env}){
 if(request.headers.get('Origin')!=='https://signaltoscript.com'||!request.headers.get('Content-Type')?.startsWith('application/json'))return reply({},403);
 const data=await request.json().catch(()=>null);
 const plan=data?.plan,email=typeof data?.email==='string'?data.email.trim().toLowerCase():'';
 if(typeof plan!=='string'||!Object.hasOwn(prices,plan)||email.length>254||!/^[-a-z0-9._+]+@[a-z0-9.-]+\.[a-z]{2,63}$/.test(email))return reply({error:'Check your plan and email address.'},400);
 const id=crypto.randomUUID(),key=crypto.randomUUID(),db=env.DB;
 let stage='storage';
 try{
  await db.prepare(`CREATE TABLE IF NOT EXISTS gold_card_orders(
   id TEXT PRIMARY KEY, callback_key TEXT UNIQUE, email TEXT, plan TEXT, usd TEXT,
   created_utc TEXT DEFAULT CURRENT_TIMESTAMP, status TEXT, tracking TEXT,
   polygon_address TEXT, received TEXT, coin TEXT, txid TEXT, notified INTEGER DEFAULT 0)`).run();
  const result=await db.prepare(`INSERT INTO gold_card_orders(id,callback_key,email,plan,usd,status)
   SELECT ?,?,?,?,?,'starting' WHERE (SELECT COUNT(*) FROM gold_card_orders WHERE created_utc>datetime('now','-1 minute'))<30
   AND (SELECT COUNT(*) FROM gold_card_orders WHERE email=? AND created_utc>datetime('now','-5 minutes'))<6`).bind(id,key,email,plan,prices[plan],email).run();
  if(!result.meta.changes)return reply({error:'Please wait a few minutes before retrying.'},429);
  const callback='https://signaltoscript.com/api/gold-card?order='+key;
  const api=new URL('https://api.card2crypto.org/control/wallet.php');
  api.search=new URLSearchParams({address:wallet,callback});
  stage='gateway';
  const res=await fetch(api.href,{headers:{Accept:'application/json','User-Agent':'SignalToScript/1.0 (+https://signaltoscript.com)'},redirect:'manual'});
  stage='gateway-'+res.status;
  if(!res.ok)throw Error();
  const account=await res.json();
  stage=account.address_in?'tracking':'session';
  if(!account.address_in||!/^0x[a-f0-9]{40}$/i.test(account.polygon_address_in)||decodeURIComponent(account.callback_url)!==callback)throw Error();
  stage='save';
  const url=new URL('https://pay.card2crypto.org/pay.php');
  url.search=new URLSearchParams({address:decodeURIComponent(account.address_in),amount:prices[plan],provider:'hosted',email,currency:'USD'});
  await db.prepare("UPDATE gold_card_orders SET status='checkout',tracking=?,polygon_address=? WHERE id=?").bind(account.address_in,account.polygon_address_in,id).run();
  return reply({url:url.href,id});
 }catch(err){
  if(stage==='gateway')stage+='-'+err.name;
  try{await db.prepare("UPDATE gold_card_orders SET status='failed' WHERE id=?").bind(id).run()}catch{}
  return unavailable(stage);
 }
}

// A callback is a lead for manual verification, never proof of payment or permission to deliver.
export async function onRequestGet({request,env}){
 const q=new URL(request.url).searchParams,key=q.get('order'),amount=q.get('value_coin'),coin=q.get('coin'),tx=q.get('txid_out');
 if(!/^[a-f0-9-]{36}$/.test(key)||!/^\d{1,12}(\.\d{1,18})?$/.test(amount)||!coin||!/^\w{1,40}$/.test(coin)||!tx||!/^[a-z0-9_-]{12,150}$/i.test(tx))return reply({},400);
 const order=await env.DB.prepare("UPDATE gold_card_orders SET status='review',received=?,coin=?,txid=? WHERE callback_key=? AND status='checkout' RETURNING id,email,plan,usd").bind(amount,coin,tx,key).first();
 if(order){
  try{
   await sendEmail(env,{to:'support@signaltoscript.com',subject:'Verify Gold Breakout payment before delivery',text:
    ['Unverified Card2Crypto notification. Check the transaction and the amount received in your wallet before sending access.',order.id,order.email,order.plan+' USD '+order.usd,amount+' '+coin,tx,wallet].join('\n')});
   await env.DB.prepare('UPDATE gold_card_orders SET notified=1 WHERE id=?').bind(order.id).run();
  }catch{console.error('Gold payment review email failed',order.id)}
 }
 return reply({ok:true});
}
