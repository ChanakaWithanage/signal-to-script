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
  return Response.json({bars:sampleBars(1000).reverse()});
 };
 try{
  const feed=await fetchGoldCandles(30,{recentOnly:true,requireSpot:true});
  assert.equal(feed.symbol,'XAUUSD');
  assert.match(feed.source,/biquote/);
  assert.ok(feed.bars.length>=900);
  assert.equal(feed.bars.at(-1).time,Math.max(...feed.bars.map(b=>b.time)));
  assert.ok(urls.every(url=>url.includes('biquote.io/api/XAUUSD/ohlc')));
  assert.ok(urls[0].includes('limit=1000'));
 }finally{globalThis.fetch=original}
});
test('Historical spot chart pulls earlier candles in bounded windows',async()=>{
 const original=globalThis.fetch,urls=[];
 const now=Date.now(),all=sampleBars(30*96,now);
 globalThis.fetch=async raw=>{
  const url=new URL(raw);urls.push(url);
  const from=url.searchParams.has('from')?Date.parse(url.searchParams.get('from')):-Infinity;
  const to=url.searchParams.has('to')?Date.parse(url.searchParams.get('to')):Infinity;
  const selected=all.filter(b=>{
   const t=Date.parse(b.openTime);
   return t>=from&&t<to;
  });
  return Response.json({bars:selected.slice(-1000).reverse()});
 };
 try{
  const feed=await fetchGoldCandles(30,{recentOnly:false,requireSpot:false});
  assert.equal(feed.symbol,'XAUUSD');
  assert.ok(feed.availableDays>28, 'actual spot history should cover at least 28 days');
  assert.ok(urls.some(url=>url.searchParams.has('from')));
  assert.ok(urls.every(url=>Number(url.searchParams.get('limit'))<=1000));
 }finally{globalThis.fetch=original}
});
