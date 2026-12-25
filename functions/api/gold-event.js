import {logger,prices} from '../_lib/gold-events.js';
const stages=new Set(['plans_viewed','trial_invalid','trial_click','trial_network_error','trial_contact','plan_selected',
 'provider_selected','support_click','checkout_cancelled','checkout_invalid','checkout_click',
 'redirect_requested','popup_blocked','resume_clicked','checkout_network_error','waiting_timeout']);
export async function onRequestPost({request,env}){
 if(request.headers.get('Origin')!==new URL(request.url).origin||
    !request.headers.get('Content-Type')?.startsWith('application/json')||
    Number(request.headers.get('Content-Length'))>1024)return new Response(null,{status:403});
 const body=await request.json().catch(()=>null);
 if(!stages.has(body?.stage)||!/^([0-9a-f-]{36})$/.test(body.attemptId))return new Response(null,{status:400});
 const trial=body.stage.startsWith('trial_');
 if(!trial&&body.stage!=='plans_viewed'&&(typeof body.plan!=='string'||!Object.hasOwn(prices,body.plan)))return new Response(null,{status:400});
 const saved=await logger(env,body.stage==='plans_viewed'?'visibility':trial?'trial':'purchase',{request,body,source:'browser'})(body.stage);
 return new Response(null,{status:saved?204:503});
}
