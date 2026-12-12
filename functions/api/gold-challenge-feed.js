const escapeXml = text => String(text).replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;')

export async function onRequestGet({env,request}){
  const source = await env.ASSETS.fetch(new URL('/gold-challenge.json',request.url).href)
  if(!source.ok) return new Response('Journal unavailable',{status:503})
  const {trades,updates} = await source.json()
  const link = 'https://signaltoscript.com/gold-challenge'
  const events = updates.slice().reverse().map(u=>({
    id:u.published,title:u.title,message:u.message,date:new Date(u.published).toUTCString()
  }))
  for(const t of trades.slice(0,13).reverse()){
    events.push({id:'history-'+t.id,title:'Trade #'+t.id+' · '+t.side+' XAUUSD',
      message:t.closed+' MT5 · Entry '+t.entry+' · Exit '+t.exit+' · Net USD '+t.net.toFixed(2)})
  }
  const items = events.map(e=>`<item>
    <guid isPermaLink="false">gold-${escapeXml(e.id)}</guid>
    <title>${escapeXml(e.title)}</title><link>${link}</link>
    <description>${escapeXml(e.message)}</description>
    ${e.date ? '<pubDate>'+e.date+'</pubDate>' : ''}
  </item>`).join('\n')
  return new Response(`<?xml version="1.0" encoding="UTF-8"?>
<rss version="2.0"><channel><title>$300 to $1,000 Gold Challenge</title>
<link>${link}</link><description>New XAUUSD entries, stop changes and exits from CW.</description>
${items}</channel></rss>`,{headers:{'Content-Type':'application/rss+xml; charset=utf-8','Cache-Control':'no-store'}})
}
