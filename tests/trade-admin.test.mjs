import test from 'node:test'
import assert from 'node:assert/strict'
import {DatabaseSync} from 'node:sqlite'
import {readFileSync} from 'node:fs'
import {parseRow} from '../public/trade-paste.js'
import {transition,balance} from '../functions/_lib/challenge.js'
import {onRequest} from '../functions/api/trade-admin.js'
import {onRequestGet as read} from '../functions/gold-challenge.json.js'
import {onRequestGet as feed} from '../functions/api/gold-challenge-feed.js'
import {ensureAccessSchema,hashToken} from '../functions/_lib/download-access.js'
const seed=JSON.parse(readFileSync('public/gold-challenge.json'))
const open='| **XAUUSD+**Gold US Dollar | **Buy** | **3,606.41** | **3,616.48** | **0.01** | **10.07 USDx** | **3,616.48 USDx** | **3,640.00/3,580.50** | **0.00 USDx** | **2026-12-29 06:58:21** | **207764422svg** | **--** |'
const close='XAUUSD+ Gold / US Dollar Close Long Buy 0.01 0.01 -25.94 -25.88 -0.06 USDx 0.0 USDx 0.00 USDx 3,606.41 2026-12-29 06:58:21 3,580.53 2026-12-29 16:36:51 207764422 [sl 3580.50]'
test('Bybit round trip including costs, sign and broker match',()=>{
  const before={trades:seed.trades.slice(0,26),updates:[]}
  const active=transition(before,{action:'open',...parseRow(open)})
  const p=active.position
  assert.equal(p.id,'207764422')
  assert.equal(p.entry,3606.41)
  assert.throws(()=>parseRow(close.replace('207764422','207764423'),p))
  assert.throws(()=>parseRow(close.replace('3,606.41','3,609.41'),p))
  const final=transition(active,{action:'close',...parseRow(close,p)})
  assert.deepEqual(final.trades.at(-1),seed.trades[26])
  assert.equal(balance(final.trades),693.81)
  assert.throws(()=>parseRow(open+open))
  assert.throws(()=>transition(before,{action:'open',...parseRow(open),sl:'3700'}))
})
test('owner-only publishing, stale writes, public feed and price levels',async()=>{
  const sql=new DatabaseSync(':memory:')
  const DB={prepare(q){
    const stmt=sql.prepare(q)
    let args=[]
    return {bind(...v){args=v;return this},first:()=>stmt.get(...args),run:()=>({meta:stmt.run(...args)})}
  },batch:stmts=>stmts.map(s=>s.run())}
  const env={DB,ASSETS:{fetch:async()=>Response.json(seed)}}
  sql.exec(readFileSync('scripts/trade-admin.sql','utf8'))
  await ensureAccessSchema(DB)
  sql.exec("INSERT INTO challenge_owner VALUES(1,'owner@example.org',NULL); INSERT INTO free_google_members(google_sub,email) VALUES('1','owner@example.org'),('2','guest@example.org')")
  for(const [id,key] of [['1','a'],['2','b']]){
    sql.prepare('INSERT INTO free_google_sessions(token_hash,google_sub,expires_at) VALUES (?,?,?)').run(await hashToken(key.repeat(64)),id,'2099-01-01')
  }
  const url='https://signaltoscript.com'
  const call=(data,key='a',origin=url)=>onRequest({env,request:new Request(url+'/api/trade-admin',{
    method:data?'POST':'GET',headers:{Origin:origin,Cookie:'__Host-sts_google='+key.repeat(64),'Content-Type':'application/json'},body:data?JSON.stringify(data):undefined})})
  assert.equal((await call(null,'')).status,401)
  assert.equal((await call(null,'b')).status,403)
  assert.equal((await call({},'a','https://example.org')).status,403)
  const publicData=async()=> (await read({env,request:new Request(url)})).json()
  assert.deepEqual(await publicData(),seed)
  let offset=0
  if(seed.position){
    const p=seed.position
    await publish({action:'close',closed:p.opened,exit:p.entry,net:0},0)
    offset=1
  }
  const entry={action:'open',side:'SELL',entry:'3600',sl:'3650',tp:'',opened:seed.position?.opened||seed.trades.at(-1).closed,lots:0.01,id:'99999999'}
  async function publish(trade,version){
    const {update}=await (await call({version,trade,mode:'review'})).json()
    assert.ok(update)
    const data={version,trade,mode:'publish',title:update.title,message:update.message}
    assert.equal((await call(data,'b')).status,403)
    assert.equal((await call({...data,title:'wrong'})).status,400)
    const responses=await Promise.all([call(data),call(data)])
    assert.deepEqual(responses.map(r=>r.status).sort(),[200,409])
  }
  await publish(entry,offset)
  assert.equal((await publicData()).position.tp,'—')
  assert.equal((await call({trade:entry,version:1+offset,mode:'review'})).status,400)
  await publish({action:'levels',sl:'3600',tp:'3550'},1+offset)
  assert.equal((await publicData()).position.sl,'3600.00')
  await publish({action:'close',net:'4.94',closed:entry.opened,exit:'3595'},2+offset)
  assert.equal((await publicData()).position,undefined)
  assert.equal((await (await call()).json()).balance,Number((balance(seed.trades)+4.94).toFixed(2)))
  assert.match(await (await feed({env,request:new Request(url)})).text(),/CLOSED · SELL at 3595.00/)
  assert.equal(sql.prepare('select count(*) as n from challenge_revisions').get().n,3+offset)
})
