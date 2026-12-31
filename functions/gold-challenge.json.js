import {readLedger} from './_lib/challenge.js'
export async function onRequestGet({env,request}) {
  const headers={'Cache-Control':'no-store','Access-Control-Allow-Origin':'https://gold.signaltoscript.com'}
  try {
    const {ledger,version}=await readLedger(env,request)
    return Response.json(ledger,{headers:{...headers,'X-Ledger-Version':String(version)}})
  }catch{
    return new Response('Ledger unavailable',{status:503,headers})
  }
}
