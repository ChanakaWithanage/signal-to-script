import {parseRow} from './trade-paste.js'
const $=id=>document.getElementById(id)
const field=name=>$('form').elements.namedItem(name)
const money=n=>n.toLocaleString('en-US',{style:'currency',currency:'USD'})
let state,action,draft,quoting=false
async function api(body,path='/api/trade-admin'){
  const r=await fetch(path,{cache:'no-store',signal:AbortSignal.timeout(15000),...(body?{
    method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(body)
  }:{})})
  const data=await r.json()
  if(!r.ok) throw Object.assign(Error(data.error||'Request failed.'),{status:r.status})
  return data
}
function login(){
  if($('google').childElementCount)return
  const script=document.createElement('script')
  script.src='https://accounts.google.com/gsi/client'
  script.onload=()=>{
    google.accounts.id.initialize({client_id:'121639481880-4lrf81h9me5o35tdv3p9jjb4gmr9983b.apps.googleusercontent.com',
      callback:async({credential})=>{
        try{await api({credential},'/api/google-login');await load()}
        catch(e){$('auth').textContent=e.message}
      }})
    google.accounts.id.renderButton($('google'),{theme:'outline',size:'large',text:'signin_with'})
  }
  script.onerror=()=>{$('auth').textContent='Could not load Google. Open in Safari or Chrome and refresh.'}
  document.head.append(script)
}
function mode(value){
  action=value
  $('title').textContent={open:'Record entry',levels:'Update levels',close:'Record exit'}[action]
  for(const [id,visible] of [['openFields',action==='open'],['riskFields',action!=='close'],['exitFields',action==='close']]){
    $(id).disabled=$(id).hidden=!visible
  }
  $('be').hidden=action!=='levels'
  $('actions').hidden=action==='open'
  for(const k of ['levels','close']) $(k).className=k===action?'active':''
  $('paste').hidden=action==='levels'
  $('error').textContent=''
}
async function load(note=''){
  $('notice').textContent=note||'Checking ledger…'
  $('refresh').disabled=true
  $('review').disabled=true
  try{
    state=await api()
    $('login').hidden=true
    $('desk').hidden=$('logout').hidden=false
    $('form').reset()
    $('paste').open=false
    $('row').value=$('problem').textContent=''
    const p=state.position
    $('balance').textContent=money(state.balance)
    $('position').textContent=p?p.side+' · '+p.lots+' lots @ '+p.entry.toFixed(2):'No open position'
    $('details').textContent=p?'TP '+p.tp+' · SL '+p.sl+' · '+p.opened+' MT5':state.latest.title
    $('estimate').textContent=''
    mode(p?'levels':'open')
    if(p){
      field('sl').value=p.sl
      field('tp').value=p.tp==='—'?'':p.tp
      quote()
    }
    $('recent').replaceChildren()
    for(const t of state.recent){
      const row=document.createElement('div'), result=document.createElement('strong')
      row.className='bar'
      result.className=t.net<0?'loss':'win'
      result.textContent=money(t.net)
      row.append('#'+t.id+' · '+t.side+' · '+t.closed.slice(0,10),result)
      $('recent').append(row)
    }
    $('notice').textContent=note
    $('review').disabled=false
  }catch(e){
    state=null
    $('desk').hidden=true
    $('login').hidden=false
    $('logout').hidden=e.status!==403
    $('notice').textContent=note
    $('auth').textContent=e.status===401?'':e.message
    login()
  }finally{$('refresh').disabled=false}
}
async function quote(){
  const p=state?.position
  if(!p||quoting||document.hidden)return
  quoting=true
  try{
    const {price,checked}=await api(null,'/api/gold-spot')
    if(!Number.isFinite(price)||!(Date.now()-checked<30000))throw Error()
    if(p===state?.position)$('estimate').textContent='Spot '+price.toFixed(2)+' · Est. '+money((price-p.entry)*p.lots*(p.side==='BUY'?100:-100))+' before costs · '+new Date(checked).toISOString().slice(11,19)+' UTC'
  }catch{if(p===state?.position)$('estimate').textContent='Spot estimate unavailable'}
  finally{quoting=false}
}
$('logout').onclick=async()=>{
  try{await api({},'/api/logout');location.reload()}catch(e){$('notice').textContent=e.message}
}
$('refresh').onclick=()=>load()
$('close').onclick=()=>mode('close')
$('levels').onclick=()=>mode('levels')
$('be').onclick=()=>field('sl').value=state.position.entry.toFixed(2)
$('negative').onclick=()=>{
  const f=field('net')
  f.value=f.value.startsWith('-')?f.value.slice(1):'-'+f.value.replace(/^\+/,'')
  f.focus()
}
$('fill').onclick=()=>{
  try{
    const parsed=parseRow($('row').value,state.position)
    for(const [key,value] of Object.entries(parsed))field(key).value=value
    $('row').value=$('problem').textContent=''
    $('paste').open=false
    $('error').textContent='Fields filled. Check the amounts and MT5 time before reviewing.'
  }catch(e){$('problem').textContent=e.message}
}
$('form').onsubmit=async e=>{
  e.preventDefault()
  $('review').disabled=true
  $('error').textContent=''
  const trade={action,...Object.fromEntries(new FormData(e.target))}
  for(const key of ['opened','closed'])if(trade[key]?.length===16)trade[key]+=':00'
  const version=state.version
  try{
    const {update}=await api({mode:'review',trade,version})
    draft={mode:'publish',trade,version,title:update.title,message:update.message}
    $('headline').textContent=update.title
    $('message').textContent=update.message
    $('extra').textContent=Object.entries(trade).filter(([key,v])=>v&&['id','reason','gross','commission','swap'].includes(key)).map(([k,v])=>k+' '+v).join(' · ')
    $('failure').textContent=''
    $('publish').disabled=false
    $('confirm').showModal()
  }catch(e){$('error').textContent=e.message}
  finally{$('review').disabled=false}
}
$('back').onclick=()=>$('confirm').close()
$('confirm').oncancel=e=>{if($('back').disabled)e.preventDefault()}
$('publish').onclick=async()=>{
  $('publish').disabled=$('back').disabled=true
  try{
    const result=await api(draft)
    $('confirm').close()
    window.scrollTo(0,0)
    await load('Published · '+result.update.title+'. The stream will pick it up on its next refresh.')
  }catch(e){
    $('failure').textContent=e.status&&e.status<500?e.message:'Delivery uncertain. Go back and refresh the ledger before retrying.'
  }finally{$('back').disabled=false}
}
load()
setInterval(quote,6000)
document.addEventListener('visibilitychange',()=>{if(!document.hidden)quote()})
