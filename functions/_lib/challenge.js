export async function readLedger({DB:db,ASSETS},request) {
  const row = await db.prepare('SELECT version, document FROM challenge_revisions ORDER BY version DESC LIMIT 1').first()
  if(row) return {version:row.version, ledger:JSON.parse(row.document)}
  const source=await ASSETS.fetch(new URL('/gold-challenge.json',request.url).href)
  if(!source.ok) throw Error('Missing seed ledger')
  return {version:0,ledger:await source.json()}
}

export class Validation extends Error {}
function check(ok, msg) { if (!ok) throw new Validation(msg) }

function number(value, name, positive=true) {
  const raw = String(value ?? '').trim()
  check(/^-?\d{1,7}(?:\.\d{1,2})?$/.test(raw) && (!positive || +raw > 0), 'Check '+name+' (up to 2 decimal places).')
  return Number(raw)
}
function timestamp(value) {
  const stamp = String(value).replace('T',' ')
  const date = new Date(stamp.replace(' ','T')+'Z')
  check(/^20\d\d-\d\d-\d\d \d\d:\d\d:\d\d$/.test(stamp) && Number.isFinite(+date) &&
    date.toISOString().slice(0,19).replace('T',' ')===stamp && +date <= Date.now()+14*3600000, 'Check the MT5 date and time, including seconds.')
  return stamp
}
const fx = n=>n.toFixed(2)
const signed = n=>(n<0?'−':'+')+'$'+fx(Math.abs(n))
const cents = n=>Math.round(n*100)
export function balance(trades) {
  return trades.reduce((total,t)=>total+cents(t.net),30000)/100
}
function levels(d,side,entry) {
  const sl=number(d.sl,'stop loss')
  const tp=d.tp==null || d.tp==='' ? null : number(d.tp,'take profit')
  const direction=side==='BUY'?1:-1
  check(!tp || (tp-entry)*direction>0 && (tp-sl)*direction>0,'Check TP and SL against the trade direction.')
  return {sl:fx(sl),tp:tp?fx(tp):'—'}
}
export function transition(ledger,d) {
  check(d && typeof d==='object','Missing trade details.')
  const next=structuredClone(ledger)
  const {trades,updates,position:p}=next
  const last=trades.at(-1)
  let title,message
  if(d.action==='open'){
    check(!p,'A position is already open.')
    const {side}=d
    check(['BUY','SELL'].includes(side),'Select BUY or SELL.')
    const entry=number(d.entry,'entry')
    const lots=number(d.lots,'volume')
    const opened=timestamp(d.opened)
    check(opened>=last.closed,'Entry precedes the last close.')
    const id=String(d.id??'').trim()
    check(/^\d{0,20}$/.test(id),'Use digits only for the position ID.')
    check(!id || !trades.some(t=>String(t.brokerId)===id),'Position ID already recorded.')
    const {sl,tp}=levels(d,side,entry)
    check(side==='BUY'? +sl<=entry : +sl>=entry,'Check initial stop loss against the entry.')
    const symbol=d.symbol || 'XAUUSD+'
    check(['XAUUSD+','XAUUSD.s','XAUUSD'].includes(symbol),'Check gold symbol.')
    next.position={id:id||'trade-'+(last.id+1),side,symbol,lots,entry,opened,sl,tp}
    title='OPEN · '+side+' XAUUSD at '+fx(entry)
    message=lots+' lots of '+symbol+' opened '+opened+' MT5. TP '+tp+' · SL '+sl+'.'
  }else{
    check(p,'No open position. Refresh and try again.')
    if(d.action==='levels'){
      const {tp,sl}=levels(d,p.side,p.entry)
      check(tp!==(Number(p.tp)>0?fx(Number(p.tp)):'—') || sl!==fx(Number(p.sl)),'No change to publish.')
      Object.assign(p,{tp,sl})
      title='UPDATE · '+p.side+' XAUUSD from '+fx(p.entry)
      message='TP '+tp+' · SL '+sl+'. Position remains open.'
    }else{
      check(d.action==='close','Unknown action.')
      const closed=timestamp(d.closed)
      check(closed>=p.opened,'Close time precedes the entry.')
      const exit=number(d.exit,'exit')
      const net=number(d.net,'net P&L',false)
      const t={id:last.id+1,side:p.side==='BUY'?'Long':'Short',lots:p.lots,opened:p.opened,entry:p.entry,exit,closed,net}
      if(/^\d+$/.test(p.id)) t.brokerId=p.id
      for(const k of ['gross','commission','swap']){
        if(d[k]!=null && d[k]!=='') t[k]=number(d[k],k,false)
      }
      if(d.reason==='SL'||d.reason==='TP'){
        check(Number(p[d.reason.toLowerCase()])>0,'No matching level set.')
        t.order=d.reason+p[d.reason.toLowerCase()]
      }
      trades.push(t)
      delete next.position
      title='CLOSED · '+p.side+' at '+fx(exit)+' · '+signed(net)
      message='Trade #'+t.id+' closed '+closed+' MT5. '+p.lots+' lots from '+fx(p.entry)+'. Net '+signed(net)+'. No open position.'
    }
  }
  message+=' Realized balance $'+fx(balance(trades))+'.'
  updates.push({title,message,published:new Date().toISOString()})
  return next
}
