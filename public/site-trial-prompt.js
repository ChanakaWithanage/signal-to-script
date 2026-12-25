/* Site-wide Gold Breakout indicator offer. */
(()=>{
 'use strict';
 if(window.__stsGlobalGoldOffer)return;
 window.__stsGlobalGoldOffer=true;
 const OFFER_URL='/gold-indicator-trial';
 const end=Date.parse('2026-12-28T00:00:00+05:30');
 const christmas=()=>Date.now()>=Date.parse('2026-12-25T00:00:00+05:30')&&Date.now()<end;
 if(christmas()){
  const links=Array.from(document.querySelectorAll('a[href$="/gold-indicator-trial#plans"]'));
  const original=links.map(a=>a.textContent);
  links.forEach(a=>{if(a.textContent.startsWith('Get the indicator')||a.textContent.startsWith('See indicator prices'))a.textContent='Christmas sale · Up to 60% off →'});
  const banner=document.createElement('a');
  banner.href=OFFER_URL+'#plans';
  banner.style.cssText='display:block;background:#103e36;color:#fff6da;text-align:center;padding:10px 16px;font:600 15px/1.5 system-ui;text-decoration:none';
  banner.innerHTML='Gold Breakout Christmas sale &nbsp; · &nbsp; 30 days <del>$14.99</del> <b style="color:#ffda88">$6.99</b> &nbsp; · &nbsp; Ends Dec 27 →';
  document.body.prepend(banner);
  setTimeout(()=>{
   banner.remove();
   links.forEach((a,i)=>a.textContent=original[i]);
   if(dialog){dialog.close();dialog.remove();dialog=null}
  },end-Date.now());
 }
 const FIRST_PROMPT_MS=30000;
 const REPEAT_PROMPT_MS=120000;
 const NEXT_DUE_KEY='sts_gold_room_offer_next_due_v3';
 const CLICKED_KEY='sts_gold_room_offer_clicked_v3';
 let dialog=null,nextDue=0;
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
  if(christmas()){
   dialog.querySelector('.sts-trial-kicker').textContent='CHRISTMAS SALE · THROUGH DEC 27';
   dialog.querySelector('h2').textContent='Get Gold Breakout for 30 days';
   dialog.querySelector('.sts-trial-description').innerHTML='<del>$14.99</del> <b>$6.99</b> · One payment, no auto-renewal.';
   const primary=dialog.querySelector('.sts-trial-primary');
   primary.href=OFFER_URL+'#plans';
   primary.textContent='See plans · Up to 60% off';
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
