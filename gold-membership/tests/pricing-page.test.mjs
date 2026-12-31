import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {GOLD_PLANS,SALE_PLANS,money} from '../functions/_lib/plans.js';

test('Pricing is shown on both dashboard and dedicated page, with valid plan links',async()=>{
 const index=await readFile(new URL('../public/index.html',import.meta.url),'utf8');
 const pricing=await readFile(new URL('../public/pricing.html',import.meta.url),'utf8');
 const css=await readFile(new URL('../public/pricing.css',import.meta.url),'utf8');
 const home=await readFile(new URL('../../public/index.html',import.meta.url),'utf8');
 const popup=await readFile(new URL('../../public/site-trial-prompt.js',import.meta.url),'utf8');
 const crypto=await readFile(new URL('../public/crypto-ui.js',import.meta.url),'utf8');
 for(const id of SALE_PLANS){
  const plan=GOLD_PLANS[id];
  for(const html of [index,pricing]){
   assert.doesNotMatch(html,/BLACK FRIDAY/i);
   assert.match(html,/VIP/);
   assert.match(html,/60% OFF/);
   assert.ok(html.includes(money(plan.priceCents)),id+' sale price missing');
   assert.ok(html.includes('<del>'+money(plan.regularCents)+'</del>'),id+' crossed-out reference price missing');
  }
  assert.ok(index.includes('data-plan="'+id+'"'),id+' homepage choice missing');
  assert.ok(pricing.includes('/?plan='+id+'#pricing'),id+' deep link missing');
  assert.ok(index.includes('name="plan" value="'+id+'"'),id+' request radio missing');
  assert.ok(crypto.includes('<option value="'+id+'">'+plan.label+' · '+plan.days+' days · '+money(plan.priceCents)),
   id+' crypto price differs from server pricing');
 }
 for(const html of [index,pricing,home,popup]) assert.ok(html.includes("/gold-indicator-trial"));
 assert.match(css,/grid-template-columns:1fr/);
 for(const html of [index,pricing,home,popup]){
  assert.ok(html.includes('+$1,783.94 net profit'));
  assert.ok(html.includes('Gold Breakout 15M backtest'));
  assert.doesNotMatch(html,/TradingView (?:Strategy Tester|backtest)/i);
  assert.match(html,/href="https:\/\/t\.me\/goldfreesignalroom"[^>]*>Join Free Telegram Signals/);
 }
});
test('Membership administration offers all durations and script sends plan to server',async()=>{
 const html=await readFile(new URL('../public/admin.html',import.meta.url),'utf8');
 const js=await readFile(new URL('../public/admin.js',import.meta.url),'utf8');
 const app=await readFile(new URL('../public/app.js',import.meta.url),'utf8');
 for(const id of Object.keys(GOLD_PLANS)){
  assert.ok(html.includes('<option value="'+id+'"'),id);
  assert.ok(app.includes(id+':{name:'),id+' missing in popup');
 }
 assert.match(js,/confirmPaid:true/);
 assert.match(js,/email,plan,requestId/);
 assert.match(app,/plan:document\.querySelector/);
});

test('Direct membership help is available on both pricing pages and in the request dialog',async()=>{
 const index=await readFile(new URL('../public/index.html',import.meta.url),'utf8');
 const pricing=await readFile(new URL('../public/pricing.html',import.meta.url),'utf8');
 for(const html of [index,pricing]){
  assert.match(html,/Need more information or help getting VIP access/);
  assert.ok(html.includes('mailto:support@signaltoscript.com?subject=Gold%20VIP%20membership%20inquiry'));
  assert.match(html,/Email us now/);
 }
 assert.match(index,/gold-contact-modal/);
});
