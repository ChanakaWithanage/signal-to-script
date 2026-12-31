export async function onRequestGet(){
  try {
    const r=await fetch('https://biquote.io/api/XAUUSD/ohlc?interval=15m&limit=2',{
      cf:{cacheEverything:true,cacheTtl:5},signal:AbortSignal.timeout(4500)
    })
    if(!r.ok) throw Error()
    const data=await r.json()
    const bar=data.bars.find(b=>b.isOpen)
    const age=Date.now()-Date.parse(bar.openTime)
    if(data.symbol!=='XAUUSD'||data.interval!=='15m'||!(age>=0&&age<930000)||!Number.isFinite(bar.close)||bar.close<=0) throw Error()
    return Response.json({price:bar.close,checked:Date.now()},{headers:{'Cache-Control':'public, max-age=4'}})
  }catch{
    return new Response('Quote unavailable',{status:503})
  }
}
