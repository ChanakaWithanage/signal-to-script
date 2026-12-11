import test from 'node:test';
import assert from 'node:assert/strict';
import {DatabaseSync} from 'node:sqlite';
import {onRequestGet,onRequestPost} from '../functions/api/gold-indicator.js';

test('trial choice, upgrade, expiry, legacy access and per-download records', async()=>{
 const db=new DatabaseSync(':memory:');
 const DB={
  prepare(sql){return {run:()=>db.exec(sql),bind:(...params)=>({sql,params})}},
  batch(queries){return queries.map(({sql,params})=>({results:db.prepare(sql).all(...params)}))}
 };
 const url='https://signaltoscript.com/api/gold-indicator';
 const landing=onRequestGet({request:new Request(url)});
 assert.equal(landing.status,302);
 const cookie=landing.headers.get('Set-Cookie').split(';')[0];
 const download=(tier,email='',browserCookie=cookie)=>{
  const request=new Request(url,{method:'POST',headers:{cookie:browserCookie,Origin:new URL(url).origin},body:new URLSearchParams({tier,email})});
  request.cf={country:'LK',city:'Colombo'};
  return onRequestPost({env:{DB},request});
 };
 assert.equal((await download('email','bad')).status,400);
 const first=await download('guest');
 assert.equal(first.status,200);
 assert.match(first.headers.get('Content-Disposition'),/attachment.*\.pine/);
 const row=()=>db.prepare('SELECT * FROM gold_indicator_trials LIMIT 1').get();
 const days=()=> (row().expires_ms-row().started_ms)/86400000;
 assert.equal(days(),5);
 const original=await first.text();
 assert.ok(original.includes('if timenow >= '+row().expires_ms));
 assert.equal(await (await download('guest')).text(),original);
 const longer=await download('email',' Test@example.COM ');
 assert.equal(days(),10);
 const extended=await longer.text();
 assert.ok(extended.includes('if timenow >= '+row().expires_ms));
 assert.equal(await (await download('guest')).text(),extended);
 const events=()=>db.prepare('SELECT * FROM gold_indicator_downloads ORDER BY id').all();
 assert.equal(events().length,4);
 assert.equal(events()[0].email,null);
 assert.equal(events()[2].email,'test@example.com');
 assert.equal(events()[2].country,'LK');
 assert.equal(events()[2].city,'Colombo');
 assert.equal(events()[2].region,null);
 assert.equal(new Date(events()[2].downloaded_at_utc).toISOString(),events()[2].downloaded_at_utc);
 db.exec('UPDATE gold_indicator_trials SET started_ms=0, expires_ms=1');
 assert.equal((await download('email','test@example.com')).status,410);
 assert.equal(events().length,4);
 assert.equal((await download('email','new@example.com','')).status,200);
 assert.equal(events().at(-1).trial_days,10);
 // A legacy ten-day trial has no event history.
 db.exec('DELETE FROM gold_indicator_downloads; DELETE FROM gold_indicator_trials WHERE started_ms=0');
 const legacy=db.prepare('SELECT token_hash FROM gold_indicator_trials').get();
 const now=Date.now();
 db.prepare('UPDATE gold_indicator_trials SET token_hash=?,started_ms=?,expires_ms=? WHERE token_hash=?')
   .run(await (await import('../functions/_lib/download-access.js')).hashToken(cookie.split('=')[1]),now,now+10*86400000,legacy.token_hash);
 assert.equal((await download('guest')).status,200);
 assert.equal(days(),10);
 db.close();
});
