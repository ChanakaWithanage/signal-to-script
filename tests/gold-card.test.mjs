import {test} from 'node:test';
import assert from 'node:assert/strict';
import {DatabaseSync} from 'node:sqlite';
import {onRequestGet,onRequestPost} from '../functions/api/gold-card.js';
for(const sale of [false,true])test((sale?'Holiday ':'Regular ')+'Gold purchase, callback verification, automatic delivery and expiry',async t=>{
 t.mock.timers.enable({apis:['Date'],now:Date.parse(sale?'2026-12-26T12:00Z':'2027-01-01T12:00Z')});
 const db=new DatabaseSync(':memory:');
 const env={DB:{prepare(sql){const s=db.prepare(sql);return {run:()=>s.run(),bind:(...args)=>({run:()=>({meta:s.run(...args)}),first:()=>s.get(...args)})}}},TRIAL_EMAIL_FROM:'support@signaltoscript.com',RESEND_API_KEY:'mock'};
 const url='https://signaltoscript.com/api/gold-card';
 let callback,mails=0,info={status:'unpaid'};
 t.mock.method(globalThis,'fetch',async (u,opts)=>{
  if(u==='https://api.resend.com/emails'){assert.deepEqual(JSON.parse(opts.body).to,['test+1@example.com']);mails++;return new Response('ok')}
  const q=new URL(u).searchParams;
  if(q.has('ipn_token')){assert.equal(q.get('ipn_token'),'secret+');return Response.json(info)}
  assert.equal(q.get('address'),'0xbf0Ee5FC3b8DD9A9CDff376a7d39b4C6C34Ad7F0');
  callback=q.get('callback');
  return Response.json({callback_url:callback,address_in:'abc%2B%2F%3D',polygon_address_in:'0x'+'b'.repeat(40),ipn_token:'secret%2B'});
 });
 const start=(plan,provider,quotedUsd)=>onRequestPost({env,request:new Request(url,{method:'POST',headers:{Origin:'https://signaltoscript.com','Content-Type':'application/json'},body:JSON.stringify({email:'test+1@example.com',plan,provider,quotedUsd,amount:0})})});
 const get=link=>onRequestGet({env,request:new Request(link)});
 const download=id=>get(url+'?download='+id);
 const notify=()=>get(callback+'&value_coin=999&coin=polygon_usdc&txid_out=0x'+'1'.repeat(64));
 assert.equal((await start('fake')).status,400);
 assert.equal((await start('weekly','applepay')).status,400);
 const quote=await (await get(url+'?offer=current')).json();
 assert.equal(quote.remaining>0,sale);
 assert.equal((await start('monthly','stripe',sale?'14.99':'6.99')).status,409);
 if(sale)assert.equal((await start('weekly','creditcard')).status,400);
 let n=0;
 for(const [plan,amount,provider] of sale?[['weekly','2.79','stripe'],['monthly','6.99','creditcard'],['lifetime','19.99','hosted']]:[['weekly','6.99','stripe'],['monthly','14.99','creditcard'],['lifetime','144.99','hosted']]){
  const data=await (await start(plan,provider,quote.prices[plan])).json(),link=new URL(data.url);
  assert.equal(link.pathname,provider==='hosted'?'/pay.php':'/process-payment.php');
  assert.deepEqual(Object.fromEntries(link.searchParams),{address:'abc+/=',amount,provider,email:'test+1@example.com',currency:'USD'});
  assert.equal((await download(data.id)).status,403);
  if(!n){
   await notify();assert.equal((await download(data.id)).status,403);
   db.exec('UPDATE gold_card_delivery SET next_check=0');
  }
  info={status:'paid',coin:'polygon_usdc',value_coin:amount,txid_out:'0x'+String(++n).repeat(64)};
  await notify();await notify();
  assert.equal(mails,n);
  const file=await download(data.id);
  assert.equal(file.status,200);
  const text=await file.text();
  assert.equal(text,await (await download(data.id)).text());
  if(n===3)assert.doesNotMatch(text,/if timenow/);
  else{
   const ts=db.prepare('select paid_ms from gold_card_delivery where id=?').get(data.id).paid_ms;
   assert.ok(text.includes(String(ts+(n===1?7:30)*86400000)));
   db.prepare('UPDATE gold_card_delivery SET paid_ms=1 WHERE id=?').run(data.id);
   assert.equal((await download(data.id)).status,403);
  }
 }
 const duplicate=await (await start('weekly')).json();await notify();
 assert.equal((await download(duplicate.id)).status,403);
 const short=await (await start('weekly')).json();
 info.value_coin=sale?'1.394999':'3.494999';info.txid_out='0x'+'a'.repeat(64);await notify();
 assert.equal((await download(short.id)).status,403);
 assert.equal(mails,3);
 const half=await (await start('weekly')).json();
 info.value_coin=sale?'1.395':'3.495';info.txid_out='0x'+'b'.repeat(64);await notify();
 assert.equal((await download(half.id)).status,200);assert.equal(mails,4);

 const events=db.prepare('SELECT * FROM gold_funnel_events ORDER BY event_id').all();
 for(const stage of ['gateway_requested','checkout_ready','callback_received','payment_short','payment_confirmed','download_served','download_denied','email_accepted','duplicate_or_already_paid']){
  assert.ok(events.some(e=>e.stage===stage),stage);
 }
 assert.equal(new Set(events.filter(e=>e.order_id===half.id).map(e=>e.attempt_id)).size,1);
 assert.doesNotMatch(JSON.stringify(events),/test\+1@example|secret\+|pay.card2crypto/);
 const view=db.prepare('SELECT * FROM gold_funnel_attempts WHERE paid=1').all();
 assert.equal(view.length,4);
 assert.ok(view.every(r=>r.downloads>0));
});

test('Lifetime discount continues after Christmas and expires at Colombo midnight',async()=>{
 const {offer}=await import('../functions/_lib/gold-events.js');
 const end=Date.parse('2026-12-31T18:30Z');
 assert.deepEqual(offer(end-1).prices,{weekly:'6.99',monthly:'14.99',lifetime:'19.99'});
 assert.equal(offer(end-1).remaining,1);
 assert.equal(offer(end).prices.lifetime,'144.99');
 assert.equal(offer(end).remaining,0);
});
