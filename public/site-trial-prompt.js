/* Site-wide Gold Breakout indicator offer. */
(()=>{
 'use strict';
 if(window.__stsGlobalGoldOffer)return;
 window.__stsGlobalGoldOffer=true;
 const OFFER_URL='/gold-indicator-trial';
 const end=Date.parse('2027-01-01T00:00:00+05:30');
 const newYear=()=>Date.now()>=Date.parse('2026-12-26T00:00:00+05:30')&&Date.now()<end;
 const pricing=!!document.getElementById?.('priceError');
 let dialog=null,nextDue=0;
 if(newYear()){
  const banner=document.createElement('a');
  banner.href=pricing?'#plans':OFFER_URL+'?src=ny_banner#plans';
  banner.style.cssText='display:flex;flex-wrap:wrap;align-items:center;justify-content:center;gap:5px 22px;background:linear-gradient(110deg,#0c172a,#123f39);color:#fff;padding:9px 8px;font:600 14px/1.4 system-ui;text-decoration:none;text-align:center';
  banner.innerHTML='<span><b style="color:#87edc9">New Year’s offer</b> · Gold Breakout lifetime<br><del style="color:#bfccd7">$144.99</del> <b style="font-size:20px;color:#ffda88">$19.99</b> one time</span>'+
   '<span><time role="timer" style="display:block;font:700 17px/1.5 monospace;letter-spacing:.03em"></time><span style="font-size:12px;color:#d2e5ed">Ends Dec 31 · 11:59 PM Sri Lanka</span></span>'+
   '<span style="padding:8px 12px;border-radius:7px;background:#ffda88;color:#122132">Get lifetime →</span>';
  const clock=banner.querySelector('time');
  function tick(){
   const left=Math.ceil((end-Date.now())/1000);
   if(left<=0){
    clearInterval(timer);
    banner.remove();
    if(dialog){dialog.close();dialog.remove();dialog=null}
    return;
   }
   const digits=n=>String(Math.floor(n)).padStart(2,'0');
   clock.textContent=digits(left/86400)+'d '+digits(left/3600%24)+'h '+digits(left/60%60)+'m '+digits(left%60)+'s';
  }
  document.body.prepend(banner);
  const timer=setInterval(tick,1000);
  tick();
 }
 if(pricing)return;
 const FIRST_PROMPT_MS=30000;
 const REPEAT_PROMPT_MS=120000;
 const NEXT_DUE_KEY='sts_gold_room_offer_next_due_v3';
 const CLICKED_KEY='sts_gold_room_offer_clicked_v3';
 const readKey=key=>{try{return sessionStorage.getItem(key)}catch{return null}};
 const writeKey=(key,value)=>{try{sessionStorage.setItem(key,String(value))}catch{}};
 if(readKey(CLICKED_KEY)==='1')return;
 nextDue=Number(readKey(NEXT_DUE_KEY))||Date.now()+FIRST_PROMPT_MS;
 writeKey(NEXT_DUE_KEY,nextDue);
 if(/^\/trial(?:\.html)?\/?$/.test(location.pathname))return;
 const style=document.createElement('link');
 style.rel='stylesheet';style.href='/site-trial-prompt.css?v=20261202-telegram';
 document.head.append(style);
 function setNext(){nextDue=Date.now()+REPEAT_PROMPT_MS;writeKey(NEXT_DUE_KEY,nextDue)}
 function create(){
  if(dialog)return dialog;
  dialog=document.createElement('dialog');
  dialog.className='sts-trial-offer sts-gold-launch-offer';
  dialog.setAttribute('aria-labelledby','sts-trial-offer-title');
  dialog.innerHTML=[
   '<button type="button" class="sts-trial-close" aria-label="Close free indicator offer">×</button>',
   '<span class="sts-trial-kicker">GOLD BREAKOUT 15M</span>',
   '<h2 id="sts-trial-offer-title">Try the Gold Breakout indicator free.</h2>',
   '<p class="sts-trial-description">Request a free trial by email.</p>',
   '<p class="sts-trial-marketing"><strong>+$1,783.94 net profit</strong> in the Gold Breakout 15M backtest on $10,000 starting capital, Aug 3–Nov 11, 2026.</p>',
   '<a class="sts-trial-primary" href="'+OFFER_URL+'">Request free trial</a>',
   '<p class="sts-trial-assurance"><a style="color:#dfaa41;font-weight:650" href="https://signaltoscript.com/gold-indicator-trial#plans">See indicator prices →</a> &nbsp; <a style="color:#dfaa41;font-weight:650" href="https://signaltoscript.com/copy" target="_blank" rel="noopener">Copy our trades on Bybit ↗</a></p>',
   '<a class="sts-trial-telegram" href="https://t.me/goldfreesignalroom" target="_blank" rel="noopener noreferrer">Join Free Telegram Signals</a>',
   '<small class="sts-trial-footnote">Free signals arrive 30 minutes later.</small>',
   '<button type="button" class="sts-trial-later">Keep browsing</button>'
  ].join('');
  if(newYear()){
   dialog.querySelector('.sts-trial-kicker').textContent='NEW YEAR’S OFFER · THROUGH DEC 31';
   dialog.querySelector('h2').textContent='Get lifetime Gold Breakout access';
   dialog.querySelector('.sts-trial-description').innerHTML='<del>$144.99</del> <b>$19.99</b> · One payment, no auto-renewal.';
   const primary=dialog.querySelector('.sts-trial-primary');
   primary.href=OFFER_URL+'?src=ny_popup#plans';
   primary.textContent='Get lifetime access · $19.99';
   const trial=dialog.querySelector('.sts-trial-assurance a');
   trial.href=OFFER_URL+'#trial';
   trial.textContent='Request free trial';
  }
  document.body.append(dialog);
  dialog.querySelector('.sts-trial-close').addEventListener('click',()=>dialog.close());
  dialog.querySelector('.sts-trial-later').addEventListener('click',()=>dialog.close());
  for(const link of dialog.querySelectorAll('.sts-trial-primary, .sts-trial-telegram')){
   link.addEventListener('click',()=>{writeKey(CLICKED_KEY,'1');dialog.close()});
  }
  dialog.addEventListener('click',event=>{if(event.target===dialog)dialog.close()});
  dialog.addEventListener('close',setNext);
  return dialog;
 }
 function tick(){
  if(readKey(CLICKED_KEY)==='1'||document.visibilityState!=='visible'||Date.now()<nextDue)return;
  if(Array.from(document.querySelectorAll('dialog[open]')).length)return;
  const offer=create();
  if(offer.open)return;
  offer.showModal();
  setNext();
 }
 setInterval(tick,1000);
})();
