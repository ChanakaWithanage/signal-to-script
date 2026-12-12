// The public journal is the source for both sites. The plain link also works offline from the feed.
async function showChallengeProgress() {
  const card = document.querySelector('.cw-run')
  if (!card) return
  try {
    const response = await fetch('https://signaltoscript.com/gold-challenge.json', {cache:'no-store'})
    if (!response.ok) return
    const {trades} = await response.json()
    if (!trades.length) return
    const balances = [30000]
    for (const trade of trades) {
      if (!Number.isFinite(trade.net)) return
      balances.push(balances.at(-1) + Math.round(trade.net * 100))
    }
    const cents = balances.at(-1)
    const change = (cents - 30000) / 300
    const date = new Date(trades.at(-1).closed.slice(0,10)+'T00:00:00Z')
    const through = date.toLocaleDateString('en-GB',{day:'numeric',month:'short',year:'numeric',timeZone:'UTC'})
    const lowest = Math.min(...balances)
    const span = Math.max(...balances) - lowest || 1
    const points = balances.map((balance,i) => {
      const x = 3 + 114 * i / trades.length
      const y = 33 - 29 * (balance - lowest) / span
      return x.toFixed(1)+','+y.toFixed(1)
    })
    card.querySelector('.cw-number').textContent = '$300 → $'+(cents/100).toFixed(2)
    card.querySelector('.cw-note').textContent = (change>0?'+':'')+change.toFixed(2)+'% · '+trades.length+' closed trades · '+through
    card.querySelector('.cw-spark').innerHTML =
      '<svg viewBox="0 0 120 38"><polyline points="'+points.join(' ')+'" stroke="#ffda8e" stroke-width="2.6" fill="none" stroke-linejoin="round" stroke-linecap="round"/></svg>'
    if (cents >= 100000) card.querySelector('.cw-link').textContent = 'See how I reached $1,000 ↗'
  } catch {
    // Keep the journal link available if the latest figures cannot be loaded.
  }
}
showChallengeProgress()
