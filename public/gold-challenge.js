const el = id => document.getElementById(id)
const money = value => value.toLocaleString('en-US',{style:'currency',currency:'USD'})
const signed = value => (value > 0 ? '+' : '') + money(value)
const tone = value => value < 0 ? 'down' : 'up'
const fields = ['Trade','Lots','Entry','Exit','Swap','Order level','Net P&L','Balance']
let historyRows = []
let activePosition = null
let current, loading = false
const supportsAlerts = 'Notification' in window
let enabled = supportsAlerts && Notification.permission === 'granted' && localStorage.getItem('challengeAlerts') === 'yes'

function alertsLabel(){
  el('notify').textContent = enabled ? 'Turn off browser alerts' : 'Enable browser alerts'
  el('notice').textContent = 'Keep this page open for entry, stop and exit alerts. Checks every 30 seconds.'
  if(!supportsAlerts || Notification.permission === 'denied'){
    el('notify').hidden = true
    el('notice').textContent = 'Browser alerts unavailable. Subscribe in a feed reader or leave this page open for updates.'
  }
}
alertsLabel()
el('notify').onclick = async () => {
  try {
    if(!enabled && await Notification.requestPermission() !== 'granted') return alertsLabel()
    enabled = !enabled
    localStorage.setItem('challengeAlerts',enabled ? 'yes' : 'no')
    alertsLabel()
  } catch {
    el('notice').textContent = 'Use the RSS feed for alerts on this device.'
  }
}

function chart(values){
  const low = Math.min(...values), high = Math.max(...values)
  const points = values.map((v,i)=>[12 + i*560/(values.length-1),166-140*(v-low)/(high-low || 1)])
  const line = points.map(p=>p.join(',')).join(' ')
  const dots = points.map(([x,y],i)=>`<circle cx="${x}" cy="${y}" r="5" fill="#196348" stroke="white" stroke-width="2"><title>${i?'Trade '+i:'Start'} · ${money(values[i])}</title></circle>`).join('')
  el('chart').innerHTML = `<svg viewBox="0 0 585 186" role="img" aria-label="Balance after each trade from $300 to ${money(values.at(-1))}">
  <defs><linearGradient id="shade" x2="0" y2="1"><stop stop-color="#399c77" stop-opacity=".26"/><stop offset="1" stop-color="#399c77" stop-opacity="0"/></linearGradient></defs>
  <path d="M12 26H572 M12 96H572 M12 166H572" stroke="#dae5de" stroke-dasharray="4 5"/>
  <polygon points="12,180 ${line} 572,180" fill="url(#shade)"/>
  <polyline points="${line}" fill="none" stroke="#196348" stroke-width="4" stroke-linejoin="round"/>${dots}</svg>`
}

function selected(){
  const filter = el('filter').value
  return historyRows.filter(t=>filter==='All trades'||t.side===filter||
    (filter==='Wins' && t.net>0)||(filter==='Losses' && t.net<0))
}
function renderRows(){
  const body = el('rows')
  body.replaceChildren()
  const activeFilter = el('filter').value
  if(activePosition && (activeFilter === 'All trades' || activeFilter === 'Short' && activePosition.side === 'SELL' || activeFilter === 'Long' && activePosition.side === 'BUY')){
    const p = activePosition
    const row = body.insertRow()
    row.className = 'open-position'
    const values = ['OPEN · ' + (p.side === 'SELL' ? 'Short' : 'Long'),p.lots,Number(p.entry).toFixed(2),'OPEN', '—', 'TP ' + (Number(p.tp)>0?Number(p.tp).toFixed(2):'—') + ' / SL ' + Number(p.sl).toFixed(2), Number.isFinite(p.lastReportedPnl)?'Unrealized: ' + signed(p.lastReportedPnl):'Open', '—']
    values.forEach((value,i)=>{
      const cell = row.insertCell()
      cell.dataset.label = fields[i]
      cell.textContent = value
      if(i === 6 && Number.isFinite(p.lastReportedPnl)) cell.className = tone(Number(p.lastReportedPnl))
      if(i === 2){const time=document.createElement('small');time.textContent=p.opened+' MT5';cell.append(time)}
      if(i === 6 && Number.isFinite(p.lastReportedPnl)){const note=document.createElement('small');note.textContent='Broker snapshot, not live';cell.append(note)}
    })
  }
  for(const t of selected()){
    const row = body.insertRow()
    const cells = ['#'+t.id+' '+t.side,t.lots,t.entry.toFixed(2),t.exit.toFixed(2),t.swap == null ? '—' : signed(t.swap),
      t.order?.replace(/^(TP|SL)/,'$1 ') || '—',signed(t.net),money(t.balance)]
    cells.forEach((value,i)=>{
      const cell = row.insertCell()
      cell.dataset.label = fields[i]
      cell.textContent = value
      if(i===6) cell.className = tone(t.net)
      if(i===2 || i===3){
        const time = document.createElement('small')
        time.textContent = i===2 ? t.opened : t.closed
        cell.append(time)
      }
    })
  }
  if(!body.rows.length) body.insertRow().insertCell().textContent = 'No matching trades'
}
el('filter').onchange = renderRows
el('csv').onclick = ()=>{
  const keys = ['id','side','lots','opened','entry','closed','exit','swap','order','net','balance']
  const csv = [keys,...selected().map(t=>keys.map(k=>t[k]))].map(row=>row.join(',')).join('\r\n')
  const a = document.createElement('a')
  a.href = URL.createObjectURL(new Blob([csv],{type:'text/csv'}))
  a.download = 'gold-challenge.csv'
  a.click()
  setTimeout(()=>URL.revokeObjectURL(a.href),1000)
}

function render({trades,updates,position}){
  activePosition = position || null
  let cents = 30000
  const balances = [300]
  historyRows = trades.map(t=>{
    cents += Math.round(t.net*100)
    balances.push(cents/100)
    return {...t,balance:cents/100}
  }).reverse()
  const profit = (cents-30000)/100
  const wins = trades.filter(t=>t.net>0).length
  const last = historyRows[0]
  el('balance').textContent = money(cents/100)
  el('gain').textContent = signed(profit)+' ('+(profit/3).toFixed(2)+'%)'
  el('gain').className = tone(profit)
  el('record').textContent = wins+' wins · '+trades.filter(t=>t.net<0).length+' losses · '+(100*wins/trades.length).toFixed(1)+'% win rate'
  el('last').textContent = 'Through '+last.closed.slice(0,10)
  el('progress').value = Math.max(0,profit)
  el('percent').textContent = (profit/7).toFixed(1)+'% of profit goal'
  el('left').textContent = profit>=700 ? 'Target reached' : money(700-profit)+' to go'
  chart(balances)
  renderRows()
  const latest = updates.at(-1)
  const signal = el('signal')
  signal.replaceChildren()
  const heading = document.createElement('h2')
  heading.textContent = latest?.title || 'No open trade posted'
  const detail = document.createElement('p')
  detail.textContent = latest?.message || 'Last close · '+last.side+' at '+last.exit.toFixed(2)+' ('+signed(last.net)+')'
  const stamp = document.createElement('small')
  stamp.textContent = latest ? 'Posted '+new Date(latest.published).toLocaleString() : last.closed+' MT5'
  signal.append(heading,detail,stamp)
}

async function refresh(){
  if(loading) return
  loading = true
  try{
    const response = await fetch('/gold-challenge.json',{cache:'no-store'})
    if(!response.ok) throw Error()
    const data = await response.json()
    el('error').textContent = ''
    if(JSON.stringify(data)===JSON.stringify(current)) return
    render(data)
    const fresh = current ? data.updates.filter(u=>!current.updates.some(v=>v.published===u.published)) : []
    current = data
    refreshEstimate()
    if(enabled) for(const update of fresh){
      try{
        new Notification(update.title,{body:update.message,tag:'gold-'+update.published})
      }catch{
        el('notice').textContent = 'This browser could not display alerts. Use the RSS feed instead.'
      }
    }
  }catch{
    el('error').textContent = 'Updates unavailable. Retrying in 30 seconds. Displayed results may be stale.'
  }finally{loading=false}
}
refresh()
setInterval(refresh,30000)
document.addEventListener('visibilitychange',()=>{if(!document.hidden) refresh()})

let quoting=false, previousQuote, changedAt
async function refreshEstimate(){
  const x=current?.position
  if(!x || quoting || document.hidden) return
  const panel=el('signal')
  let output=el('floatingEstimate')
  if(!output){
    output=document.createElement('p')
    output.id='floatingEstimate'
    output.setAttribute('aria-live','off')
    panel.append(output)
  }
  quoting=true
  try{
    const r=await fetch('/api/gold-spot',{signal:AbortSignal.timeout(4900)})
    if(!r.ok) throw Error()
    const {price,checked}=await r.json()
    if(!Number.isFinite(price)||!Number.isFinite(checked)||Date.now()-checked>30000) throw Error()
    if(previousQuote!==price){previousQuote=price;changedAt=Date.now()}
    if(Date.now()-changedAt>180000||el('error').textContent) throw Error()
    const pnl=Math.round((price-x.entry)*x.lots*100*(x.side==='BUY'?1:-1)*100)/100
    output.className=tone(pnl)
    output.textContent='Estimated unrealized P&L '+signed(pnl)+' · XAUUSD spot '+price.toFixed(2)+' · '+new Date(checked).toISOString().slice(11,19)+' UTC · Before costs'
  }catch{
    output.className=''
    output.textContent='Unrealized P&L unavailable · Retrying'
  }finally{quoting=false}
}
setInterval(refreshEstimate,5000)
