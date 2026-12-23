// Temporary probe: prints the shape of public startup job pages. Deleted before merge.
'use strict'
const UA = { 'User-Agent': 'interview-prep-hub-jobs-feed' }
async function get(url) {
  try {
    const r = await fetch(url, { headers: UA, signal: AbortSignal.timeout(20000) })
    return { status: r.status, type: r.headers.get('content-type'), text: await r.text() }
  } catch (e) { return { status: 'ERR ' + e.message, text: '' } }
}
const unesc = s => s.replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&amp;/g, '&')
function keysDeep(o, depth = 0, prefix = '') {
  if (depth > 4 || !o || typeof o !== 'object') return
  for (const k of Object.keys(o).slice(0, 40)) {
    const v = o[k]
    const kind = Array.isArray(v) ? 'array[' + v.length + ']' : typeof v
    console.log(prefix + k + ': ' + kind + (typeof v !== 'object' ? ' = ' + String(v).slice(0, 80) : ''))
    if (Array.isArray(v) && v.length && typeof v[0] === 'object') keysDeep(v[0], depth + 1, prefix + '  ')
    else if (v && typeof v === 'object' && !Array.isArray(v)) keysDeep(v, depth + 1, prefix + '  ')
  }
}
;(async () => {
  for (const u of ['https://www.ycombinator.com/jobs/role/software-engineer/india', 'https://www.ycombinator.com/jobs/role/software-engineer/remote', 'https://www.ycombinator.com/companies/signoz/jobs']) {
    const r = await get(u)
    console.log('\n===== ' + u + ' -> ' + r.status + ' len=' + r.text.length)
    const m = r.text.match(/data-page="([^"]+)"/)
    if (m) { try { const dp = JSON.parse(unesc(m[1])); keysDeep(dp); console.log(JSON.stringify(dp.props).slice(0, 2500)) } catch (e) { console.log('parse fail', e.message) } }
    else console.log('no data-page', (r.text.match(/<script[^>]*>/g) || []).slice(0, 8).join(' '), r.text.slice(0, 600))
  }
  for (const u of ['https://careers.peakxv.com/jobs', 'https://jobs.accel.com/jobs', 'https://jobs.lsvp.com/jobs', 'https://jobs.blume.vc/jobs', 'https://jobs.nexusvp.com/jobs']) {
    const r = await get(u)
    const n = (r.text.match(/<script id="__NEXT_DATA__"[^>]*>([\s\S]*?)<\/script>/) || [])[1]
    console.log('\n===== ' + u + ' -> ' + r.status + ' len=' + r.text.length + ' nextdata=' + !!n)
    if (n) { try { const j = JSON.parse(n); keysDeep(j.props && j.props.pageProps); console.log(JSON.stringify(j.props.pageProps).slice(0, 2500)) } catch (e) { console.log('parse fail', e.message) } }
    else console.log(r.text.slice(0, 500))
  }
  for (const u of ['https://api.getro.com/robots.txt', 'https://www.getro.com/terms-of-service']) { const r = await get(u); console.log('\n===== ' + u + ' -> ' + r.status); console.log(r.text.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').match(/.{0,300}(scrap|crawl|automat|robot).{0,300}/gi)?.slice(0, 4).join('\n---\n') || r.text.slice(0, 300)) }
  const t = await get('https://www.ycombinator.com/legal')
  console.log('\n===== yc legal -> ' + t.status); console.log(t.text.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').match(/.{0,300}(scrap|crawl|automat|robot|spider).{0,300}/gi)?.slice(0, 4).join('\n---\n') || 'no scraping clause found')
})()
