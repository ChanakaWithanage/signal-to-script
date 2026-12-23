import {test} from 'node:test';
import assert from 'node:assert/strict';
import {DatabaseSync} from 'node:sqlite';
import {onRequestGet,onRequestPost} from '../functions/api/gold-card.js';
test('Gold hosted payment pricing, redirect, manual review and duplicate callbacks',async t=>{
 const db=new DatabaseSync(':memory:');
 const env={DB:{prepare(sql){const s=db.prepare(sql);return {run:()=>s.run(),bind:(...args)=>({run:()=>({meta:s.run(...args)}),first:()=>s.get(...args)})}}},TRIAL_EMAIL_FROM:'support@signaltoscript.com',RESEND_API_KEY:'mock'};
 const url='https://signaltoscript.com/api/gold-card';
 let callback,mails=0;
 t.mock.method(globalThis,'fetch',async u=>{
  if(u==='https://api.resend.com/emails'){mails++;return new Response('ok')}
  const q=new URL(u).searchParams;
  assert.equal(q.get('address'),'0xbf0Ee5FC3b8DD9A9CDff376a7d39b4C6C34Ad7F0');
  callback=q.get('callback');
  return Response.json({callback_url:callback,address_in:'abc%2B%2F%3D',polygon_address_in:'0x'+'b'.repeat(40)});
 });
 const start=plan=>onRequestPost({env,request:new Request(url,{method:'POST',headers:{Origin:'https://signaltoscript.com','Content-Type':'application/json'},body:JSON.stringify({email:'test+1@example.com',plan,amount:0})})});
 assert.equal((await start('fake')).status,400);
 for(const [plan,amount] of Object.entries({weekly:'4.99',monthly:'14.99',lifetime:'144.99'})){
  const link=new URL((await (await start(plan)).json()).url);
  assert.equal(link.origin+link.pathname,'https://pay.card2crypto.org/pay.php');
  assert.deepEqual(Object.fromEntries(link.searchParams),{address:'abc+/=',amount,provider:'hosted',email:'test+1@example.com',currency:'USD'});
 }
 const notify=()=>onRequestGet({env,request:new Request(callback+'&value_coin=0.25&coin=polygon_usdc&txid_out=0x'+'1'.repeat(64))});
 await notify();await notify();
 assert.equal(mails,1);
 assert.equal(db.prepare("SELECT status FROM gold_card_orders WHERE plan='lifetime'").get().status,'review');
});
