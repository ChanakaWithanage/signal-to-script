import test from 'node:test';
import assert from 'node:assert/strict';
import {biquoteBars,fetchGoldCandles} from '../functions/_lib/gold-market.js';

const BAR_MS=15*60000;
const sampleBars=(count,now=Date.now())=>{
 const lastStart=Math.floor(now/BAR_MS)*BAR_MS-BAR_MS;
 return Array.from({length:count},(_,i)=>{
  const time=lastStart-(count-1-i)*BAR_MS;
  return {openTime:new Date(time).toISOString(),open:4200,high:4202,low:4198,close:4201,isOpen:false};
 });
};
test('biquote parser ignores open candles and invalid prices',()=>{
 const bars=biquoteBars({bars:[
  {openTime:'2026-11-30T12:00:00Z',open:4200,high:4202,low:4198,close:4201,isOpen:true},
  {openTime:'2026-11-30T11:45:00Z',open:4200,high:4202,low:4198,close:4201,isOpen:false},
  {openTime:'2026-11-30T11:30:00Z',open:-1,high:3,low:-2,close:1,isOpen:false}
 ]});
 assert.equal(bars.length,1);
 assert.equal(bars[0].time,Date.parse('2026-11-30T11:45:00Z'));
});
test('Scheduled live alerts require spot XAUUSD and never substitute Yahoo delayed futures',async()=>{
 const original=globalThis.fetch,urls=[];
 globalThis.fetch=async url=>{
  urls.push(String(url));
  return new Response('Unavailable',{status:503});
 };
 try{
  await assert.rejects(fetchGoldCandles(60,{recentOnly:true,requireSpot:true}),/withholding live alerts/);
  assert.ok(urls.length>=1);
  assert.ok(urls.every(url=>url.startsWith('https://biquote.io/')));
 }finally{globalThis.fetch=original}
});
test('Live alert source uses 1000 spot candles without calling Yahoo',async()=>{
 const original=globalThis.fetch,urls=[];
 globalThis.fetch=async url=>{
  urls.push(String(url));
  return Response.json({bars:sampleBars(192).reverse()});
 };
 try{
  const feed=await fetchGoldCandles(30,{recentOnly:true,requireSpot:true});
  assert.equal(feed.symbol,'XAUUSD');
  assert.match(feed.source,/biquote/);
  assert.ok(feed.bars.length>=150);
  assert.equal(feed.bars.at(-1).time,Math.max(...feed.bars.map(b=>b.time)));
  assert.ok(urls.every(url=>url.includes('biquote.io/api/XAUUSD/ohlc')));
  assert.ok(urls[0].includes('limit=192'));
 }finally{globalThis.fetch=original}
});
test('Rolling 192-bar spot feed does not pretend to offer a month of history',async()=>{
 const original=globalThis.fetch,urls=[];
 globalThis.fetch=async url=>{urls.push(String(url));return Response.json({bars:sampleBars(192)});};
 try{
  const feed=await fetchGoldCandles(60,{recentOnly:false,requireSpot:true});
  assert.equal(feed.symbol,'XAUUSD');
  assert.ok(feed.availableDays<5);
  assert.equal(feed.limitedHistory,true);
  assert.equal(urls.length,1,'provider is a rolling series; from/to cannot backfill it');
 }finally{globalThis.fetch=original}
});
test('Longer historical chart preserves real futures history without mixing spot bars',async()=>{
 const original=globalThis.fetch,urls=[];
 const bars=sampleBars(30*96);
 globalThis.fetch=async url=>{
  urls.push(String(url));
  if(String(url).includes('biquote.io'))return Response.json({bars:bars.slice(-192)});
  const ts=bars.map(b=>Math.floor(Date.parse(b.openTime)/1000));
  return Response.json({chart:{result:[{timestamp:ts,
    indicators:{quote:[{
     open:bars.map(b=>b.open),high:bars.map(b=>b.high),
     low:bars.map(b=>b.low),close:bars.map(b=>b.close)
    }]}}]}});
 };
 try{
  const feed=await fetchGoldCandles(30,{recentOnly:false,requireSpot:false});
  assert.equal(feed.symbol,'GC=F');
  assert.ok(feed.availableDays>28);
  assert.ok(urls.some(url=>url.includes('biquote.io')));
  assert.ok(urls.some(url=>url.includes('finance.yahoo.com')));
 }finally{globalThis.fetch=original}
});
