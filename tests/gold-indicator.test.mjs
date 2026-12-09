import test from 'node:test';
import assert from 'node:assert/strict';
import {DatabaseSync} from 'node:sqlite';
import {onRequestGet} from '../functions/api/gold-indicator.js';

test('the trial attaches a timed indicator and keeps the first expiry on repeat downloads',async()=>{
 const db=new DatabaseSync(':memory:');
 const DB={
  prepare(sql){return {run:()=>db.exec(sql),bind:(...params)=>({sql,params})}},
  batch(queries){return queries.map(({sql,params})=>({results:db.prepare(sql).all(...params)}))}
 };
 const download=(cookie='')=>onRequestGet({env:{DB},request:new Request('https://signaltoscript.com/api/gold-indicator',{headers:{cookie}})});
 const first=await download();
 assert.equal(first.status,200);
 assert.match(first.headers.get('Content-Disposition'),/attachment.*\.pine/);
 assert.equal(first.headers.get('Cache-Control'),'no-store');
 const source=await first.text();
 const row=db.prepare('SELECT * FROM gold_indicator_trials').get();
 assert.equal(row.expires_ms-row.started_ms,10*86400000);
 assert.ok(source.startsWith('//@version=6\nindicator('));
 assert.ok(source.includes('if timenow >= '+row.expires_ms+'\n    runtime.error('));
 assert.ok(source.includes('support@signaltoscript.com'));
 const cookie=first.headers.get('Set-Cookie').split(';')[0];
 assert.equal(await (await download(cookie)).text(),source);
 assert.equal(db.prepare('SELECT count(*) AS n FROM gold_indicator_trials').get().n,1);
 db.prepare('UPDATE gold_indicator_trials SET expires_ms=0').run();
 const expired=await download(cookie);
 assert.equal(expired.status,410);
 assert.match(await expired.text(),/reactivate/);
 db.close();
});
