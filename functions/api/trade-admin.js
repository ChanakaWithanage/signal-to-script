import {memberToken, hashToken, noStore, correctOrigin} from '../_lib/download-access.js'
import {balance,readLedger,transition,Validation} from '../_lib/challenge.js'

const reply=(body,status=200)=>Response.json(body,{status,headers:noStore()})
const fail=(error,status)=>reply({error},status)
const conflict=()=>fail('Ledger changed. Refresh before reviewing again.',409)

export async function onRequest({request,env}) {
  try {
    const {DB}=env
    const token=memberToken(request)
    if(!token) return fail('Sign in to continue.',401)
    const user=await DB.prepare(`SELECT m.google_sub FROM free_google_sessions s
      JOIN free_google_members m ON m.google_sub=s.google_sub
      JOIN challenge_owner o ON o.id=1 AND o.email=m.email COLLATE NOCASE
      AND (o.google_sub IS NULL OR o.google_sub=m.google_sub)
      WHERE s.token_hash=? AND s.expires_at>?`).bind(await hashToken(token),new Date().toISOString()).first()
    if(!user) return fail('Sign in with the owner account.',403)
    const {ledger,version}=await readLedger(env,request)
    if(request.method==='GET'){
      return reply({version,position:ledger.position||null,balance:balance(ledger.trades),
        recent:ledger.trades.slice(-5).reverse(),latest:ledger.updates.at(-1)})
    }
    if(request.method!=='POST') return fail('Method unavailable.',405)
    if(!correctOrigin(request) || !request.headers.get('Content-Type')?.startsWith('application/json')) return fail('Invalid request.',403)
    const raw=await request.text()
    if(raw.length>4096) return fail('Request too large.',413)
    let data
    try{ data=JSON.parse(raw) }catch{return fail('Invalid request.',400)}
    if(data?.version!==version) return conflict()
    const next=transition(ledger,data.trade)
    const update=next.updates.at(-1)
    if(data.mode==='review') return reply({update})
    if(data.mode!=='publish'||data.title!==update.title||data.message!==update.message) return fail('Review this update first.',400)
    const result=await DB.prepare(`INSERT INTO challenge_revisions(version,document,action)
      SELECT ?,?,? WHERE COALESCE((SELECT MAX(version) FROM challenge_revisions),0)=?
      ON CONFLICT(version) DO NOTHING`).bind(version+1,JSON.stringify(next),data.trade.action,version).run()
    if(!result.meta.changes) return conflict()
    return reply({version:version+1,update})
  }catch(e){
    if(e instanceof Validation) return fail(e.message,400)
    return fail('Unable to verify ledger status. Refresh before retrying.',503)
  }
}
