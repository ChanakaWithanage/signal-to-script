import test from 'node:test';
import assert from 'node:assert/strict';
import {DatabaseSync} from 'node:sqlite';
import * as gold from '../functions/api/gold-indicator.js';
import * as supertrend from '../functions/api/supertrend-indicator.js';

const trials = [
 {name:'supertrend', api:supertrend, filename:'Supertrend-DEMA-Trial.pine', title:'Supertrend + DEMA Trial'},
];

for (const {name,api,filename,title} of trials) {
 test(name+' trial choice, upgrade, expiry, legacy access and per-download records', async()=>{
  const db=new DatabaseSync(':memory:');
  const DB={
   prepare(sql){return {run:()=>db.exec(sql),bind:(...params)=>({sql,params})}},
   batch(queries){return queries.map(({sql,params})=>({results:db.prepare(sql).all(...params)}))}
  };
  const url='https://signaltoscript.com/api/'+name+'-indicator';
  const trialsTable=name+'_indicator_trials';
  const downloadsTable=name+'_indicator_downloads';
  const direct=name==='gold';
  if(direct){
   for(const init of [{method:'HEAD'},{headers:{'Sec-Purpose':'prefetch'}}])
    assert.equal((await api.onRequestGet({request:new Request(url,init),env:{DB}})).status,204);
  }
  const landing=await api.onRequestGet({request:new Request(url),env:{DB}});
  if(!direct){
  assert.equal(landing.status,302);
  assert.equal(landing.headers.get('Location'),'/'+name+'-indicator-trial');
  }
  const cookie=landing.headers.get('Set-Cookie').split(';')[0];
  assert.ok(cookie.startsWith('__Host-'+name+'_indicator='));
  const download=(tier,email='',browserCookie=cookie)=>{
   const request=new Request(url,{method:'POST',headers:{cookie:browserCookie,Origin:new URL(url).origin},body:new URLSearchParams({tier,email})});
   request.cf={country:'LK',city:'Colombo'};
   return api.onRequestPost({env:{DB},request});
  };
  if(!direct) assert.equal((await download('email','bad')).status,400);
  const first=direct?landing:await download('guest');
  assert.equal(first.status,200);
  assert.equal(first.headers.get('Content-Disposition'),'attachment; filename="'+filename+'"');
  assert.equal(first.headers.get('Cache-Control'),'no-store');
  const row=()=>db.prepare(`SELECT * FROM ${trialsTable} LIMIT 1`).get();
  const days=()=> (row().expires_ms-row().started_ms)/86400000;
  assert.equal(days(),5);
  const original=await first.text();
  assert.ok(original.startsWith('//@version=6'));
  assert.ok(original.includes('indicator("'+title));
  assert.ok(original.includes('runtime.error('));
  assert.ok(original.includes('if timenow >= '+row().expires_ms));
  const repeat=direct?await api.onRequestGet({request:new Request(url,{headers:{cookie}}),env:{DB}}):await download('guest');
  assert.equal(await repeat.text(),original);
  const longer=await download('email',' Test@example.COM ');
  assert.equal(days(),direct?5:10);
  const extended=await longer.text();
  assert.ok(extended.includes('if timenow >= '+row().expires_ms));
  assert.equal(await (await download('guest')).text(),extended);
  const events=()=>db.prepare(`SELECT * FROM ${downloadsTable} ORDER BY id`).all();
  assert.equal(events().length,4);
  assert.equal(events()[0].email,null);
  assert.equal(events()[0].trial_days,5);
  assert.equal(events()[2].trial_days,direct?5:10);
  assert.equal(events()[2].email,direct?null:'test@example.com');
  assert.equal(events()[2].country,'LK');
  assert.equal(events()[2].city,'Colombo');
  assert.equal(events()[2].region,null);
  assert.equal(new Date(events()[2].downloaded_at_utc).toISOString(),events()[2].downloaded_at_utc);
  db.exec(`UPDATE ${trialsTable} SET started_ms=0, expires_ms=1`);
  assert.equal((await download('email','test@example.com')).status,410);
  assert.equal(events().length,4);
  assert.equal((await download('email','new@example.com','')).status,200);
  assert.equal(events().at(-1).trial_days,direct?5:10);
  // Previously issued ten-day trials keep their original expiry.
  db.exec(`DELETE FROM ${downloadsTable}; DELETE FROM ${trialsTable} WHERE started_ms=0`);
  const legacy=db.prepare(`SELECT token_hash FROM ${trialsTable}`).get();
  const now=Date.now();
  db.prepare(`UPDATE ${trialsTable} SET token_hash=?,started_ms=?,expires_ms=? WHERE token_hash=?`)
    .run(await (await import('../functions/_lib/download-access.js')).hashToken(cookie.split('=')[1]),now,now+10*86400000,legacy.token_hash);
  assert.equal((await download('guest')).status,200);
  assert.equal(days(),10);
  db.close();
 });
}
test('Gold requires an emailed request and keeps a delivery record',async t=>{
 const url='https://signaltoscript.com/api/gold-indicator';
 assert.equal(gold.onRequestGet({request:new Request(url)}).status,303);
 const db=new DatabaseSync(':memory:');
 const env={DB:{prepare(sql){return {run:()=>db.exec(sql),bind:(...p)=>({run:()=>({meta:db.prepare(sql).run(...p)})})}}},RESEND_API_KEY:'test',TRIAL_EMAIL_FROM:'support@signaltoscript.com'};
 const submit=email=>gold.onRequestPost({env,request:new Request(url,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({email})})});
 assert.equal((await submit('bad')).status,400);
 const mock=t.mock.method(globalThis,'fetch',async()=>new Response('ok'));
 assert.equal((await submit('trial@example.com')).status,200);
 assert.deepEqual(JSON.parse(mock.mock.calls[0].arguments[1].body).to,['support@signaltoscript.com']);
 assert.equal((await submit('trial@example.com')).status,429);
 delete env.RESEND_API_KEY;
 assert.equal((await submit('fail@example.com')).status,503);
 assert.deepEqual(db.prepare('select status from gold_trial_requests').all().map(r=>r.status),['sent','failed']);
});
