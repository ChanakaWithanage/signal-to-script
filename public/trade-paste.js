// Parse one copied Bybit MT5 row locally. Only reviewed fields go to the server.
export function parseRow(text,p) {
  const clean=text.replace(/<br\s*\/?>|[*|]/gi,' ').replace(/[,\u200b]/g,'').replace(/−/g,'-').replace(/\s+/g,' ').trim()
  const times=[...clean.matchAll(/\d{4}-\d\d-\d\d \d\d:\d\d:\d\d/g)]
  const side=clean.match(/\b(Buy|Sell)\b/i)?.[1].toUpperCase()
  const nums=s=>s.match(/[+-]?\d+(?:\.\d+)?/g)||[]
  const bad=()=>{throw Error('Paste one full Bybit position or closing row, including MT5 time.')}
  if(!times.length||times.length>2||/XAUUSD/i.test(clean.replace(/XAUUSD/i,'')))bad()
  const before=clean.slice(0,times[0].index)
  const id=clean.slice(times.at(-1).index+19).trim().match(/^(\d+)(?:svg)?\b/i)?.[1] || ''
  const opened=times[0][0]
  if(times.length===1){
    if(p)throw Error('A position is already open. Paste its closing row.')
    const pair=before.match(/(--|\d+(?:\.\d+)?)\s*\/\s*(\d+(?:\.\d+)?)/)
    if(!pair||!side||/close (long|short)/i.test(before))bad()
    const parts=nums(before.slice(0,pair.index))
    if(parts.length!==5)bad()
    const [entry,,lots]=parts
    return {side,entry,lots,opened,id,tp:pair[1]==='--'?'':pair[1],sl:pair[2],symbol:clean.match(/XAUUSD(?:\+|\.s)?/)?.[0]||'XAUUSD+'}
  }
  if(!p)throw Error('There is no open position to close.')
  const parts=nums(before)
  if(parts.length!==8&&parts.length!==7)bad()
  const [lots,net,gross,commission,,swap,entry]=parts.slice(-7)
  const exits=nums(clean.slice(times[0].index+19,times[1].index))
  if(exits.length!==1)bad()
  if((side&&p.side!==side)||+entry!==p.entry||p.opened!==opened||+lots!==p.lots||
    +parts[0]!==p.lots||(id&&/^\d+$/.test(p.id)&&id!==p.id)) throw Error('This close does not match the full open position. Check ID, time, entry, size and direction.')
  return {exit:exits[0],closed:times[1][0],net,gross,commission,swap,reason:clean.match(/\[(sl|tp)\b/i)?.[1].toUpperCase()||''}
}
