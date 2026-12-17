// 🧰 Job tools (Phase 2, Adi 2026-11-29): three helpers that run only in the browser, no server.
// 1. Search builder: ready searches for the last 24 h, so you're in the first wave of applicants.
// 2. Link checker: is a job link on the company's own hiring system, a job board, or a red flag?
// 3. Location reader: can you take this job from India? 🌍 / 🇮🇳 / 🏢 / 🚫 / ⚠️.
// The three pure functions are on window.JobTools so tests can call them without a page.
(function () {
  'use strict'

  // ── 1. Search builder ──────────────────────────────────────────────────────
  // where: ww | in | on. hours: 1 | 24 | 168. URL parameters are the sites' own (LinkedIn f_TPR =
  // posted within N seconds, f_WT = 1 on-site, 2 remote, 3 hybrid; Indeed fromage = days;
  // Google tbs=qdr:d = past day). Sites change these now and then: the links are a head start.
  function searchLinks(role, where, hours) {
    const q = String(role || '').trim() || 'software engineer'
    const enc = encodeURIComponent
    const secs = hours * 3600
    const days = Math.max(1, Math.round(hours / 24))
    const qdr = hours <= 1 ? 'h' : hours <= 24 ? 'd' : 'w'
    const place = where === 'ww' ? 'Worldwide' : 'India'
    const wt = where === 'on' ? '1%2C3' : '2'
    const atsPlace = where === 'ww' ? '(remote) (India OR "open to India" OR "work from India")' : where === 'in' ? '(remote) India' : '(Bengaluru OR Bangalore OR Hyderabad OR Pune OR Gurugram OR Mumbai OR Chennai OR Noida)'
    const ats = '(site:boards.greenhouse.io OR site:job-boards.greenhouse.io OR site:jobs.lever.co OR site:jobs.ashbyhq.com OR site:myworkdayjobs.com) "' + q + '" ' + atsPlace
    const links = [
      { n: 'Company hiring systems via Google', tier: 1, why: 'Jobs straight from Greenhouse, Lever, Ashby, Workday pages: the source, not a repost.', u: 'https://www.google.com/search?q=' + enc(ats) + '&tbs=qdr:' + qdr },
      { n: 'LinkedIn', tier: 3, why: 'Sorted newest first, posted in the window you picked.', u: 'https://www.linkedin.com/jobs/search/?keywords=' + enc(q) + '&location=' + enc(place) + '&f_TPR=r' + secs + '&f_WT=' + wt + '&sortBy=DD' }
    ]
    if (where !== 'ww') {
      links.push({ n: 'Indeed India', tier: 3, why: 'Posted in the last ' + days + (days === 1 ? ' day.' : ' days.'), u: 'https://in.indeed.com/jobs?q=' + enc(q) + '&l=' + enc(where === 'in' ? 'Remote' : 'India') + '&fromage=' + days + '&sort=date' })
      links.push({ n: 'Wellfound', tier: 2, why: 'Startup roles in India, pay shown.', u: 'https://wellfound.com/role/l/' + enc(q.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '')) + '/india' })
    }
    return links
  }

  // ── 2. Link checker ─────────────────────────────────────────────────────────
  const ATS = ['greenhouse.io', 'lever.co', 'ashbyhq.com', 'myworkdayjobs.com', 'workdayjobs.com', 'smartrecruiters.com', 'workable.com',
    'bamboohr.com', 'recruitee.com', 'teamtailor.com', 'jobvite.com', 'icims.com', 'successfactors.com', 'oraclecloud.com', 'breezy.hr',
    'keka.com', 'darwinbox.in', 'zohorecruit.com', 'zohorecruit.in', 'freshteam.com', 'rippling.com', 'gem.com', 'dover.com', 'pinpointhq.com']
  const BOARDS = ['linkedin.com', 'naukri.com', 'indeed.com', 'wellfound.com', 'instahyre.com', 'cutshort.io', 'hirist.tech', 'foundit.in',
    'glassdoor.com', 'glassdoor.co.in', 'remoteok.com', 'weworkremotely.com', 'remotive.com', 'himalayas.app', 'ycombinator.com',
    'workatastartup.com', 'hiring.cafe', 'jobgether.com', 'builtin.com', 'apna.co', 'shine.com', 'internshala.com']
  const CHAT = ['t.me', 'telegram.me', 'telegram.org', 'wa.me', 'whatsapp.com', 'signal.me', 'discord.gg']
  const SHORT = ['bit.ly', 'tinyurl.com', 'cutt.ly', 'rb.gy', 'shorturl.at', 'is.gd', 't.co', 'goo.gl']
  const FREE_MAIL = ['gmail.com', 'yahoo.com', 'yahoo.co.in', 'outlook.com', 'hotmail.com', 'rediffmail.com', 'proton.me', 'protonmail.com', 'icloud.com']
  const on = (host, list) => list.some(d => host === d || host.endsWith('.' + d))

  // verdict: ok (company hiring system), board (fine, but find it on the company site), check (unknown site), bad (red flag)
  function checkLink(input) {
    const raw = String(input || '').trim()
    if (!raw) return null
    const mail = /^[^\s@]+@([^\s@]+\.[^\s@]+)$/.exec(raw)
    if (mail) {
      const d = mail[1].toLowerCase()
      return on(d, FREE_MAIL)
        ? { verdict: 'bad', title: '🚩 Free email address', why: 'Real recruiters write from the company domain, not ' + d + '. Ask for a company email or skip.' }
        : { verdict: 'check', title: '🔍 Company email: check the domain', why: 'Make sure ' + d + ' is the company\'s real website, spelled exactly (scammers use look-alikes).' }
    }
    let url
    try { url = new URL(/^[a-z]+:\/\//i.test(raw) ? raw : 'https://' + raw) } catch { return { verdict: 'check', title: '⚠️ Not a link', why: 'Paste the full job link or the recruiter\'s email.' } }
    const host = url.hostname.toLowerCase().replace(/^www\./, '')
    if (on(host, CHAT)) return { verdict: 'bad', title: '🚩 Chat app link', why: 'Real companies don\'t hire through Telegram or WhatsApp groups. This is the most common job scam.' }
    if (/(^|\.)docs\.google\.com$|^forms\.gle$/.test(host)) return { verdict: 'bad', title: '🚩 Google Form', why: 'An application through a Google Form is a red flag. Look for the role on the company\'s careers page.' }
    if (on(host, SHORT)) return { verdict: 'check', title: '⚠️ Short link hides the real site', why: 'Open it carefully and check where it lands before you enter anything.' }
    if (/^\d+\.\d+\.\d+\.\d+$/.test(host)) return { verdict: 'bad', title: '🚩 Bare IP address', why: 'Real job pages live on a company or hiring-system domain.' }
    if (url.protocol === 'http:') return { verdict: 'check', title: '⚠️ Not secure (http)', why: 'Don\'t send your CV or ID over an http page.' }
    if (on(host, ATS)) return { verdict: 'ok', title: '✅ Company hiring system', why: host + ' is a hiring system companies post to directly, so the job comes from the source. Still check the company name in the link.' }
    if (on(host, BOARDS)) return { verdict: 'board', title: '📋 Job board', why: host + ' is a job board. Find the same role on the company\'s own careers page before applying (check 1 of 6).' }
    return { verdict: 'check', title: '🔍 Unknown site: is it the company\'s own?', why: 'If ' + host + ' is the company\'s own website, good. If not, search the role on the company\'s careers page.' }
  }

  // ── 3. Location reader ──────────────────────────────────────────────────────
  // More tech cities and the states that boards sometimes give instead of a city ("Remote - Karnataka").
  const INDIA = /\b(india|indian|bengaluru|bangalore|hyderabad|secunderabad|pune|mumbai|navi mumbai|thane|delhi|ncr|gurgaon|gurugram|noida|chennai|kolkata|ahmedabad|gandhinagar|kochi|cochin|jaipur|thiruvananthapuram|trivandrum|coimbatore|indore|chandigarh|mohali|bhubaneswar|visakhapatnam|vizag|mysore|mysuru|nagpur|vadodara|lucknow|mangalore|mangaluru|karnataka|telangana|maharashtra|tamil nadu|haryana|kerala)\b/
  const ANY = /\b(anywhere|worldwide|world-wide|global(ly)?|any (time ?zone|country|location)|work from anywhere)\b/
  const REGION = /\b(apac|asia(-pacific)?|emea|latam)\b/
  const INDIA_BLOCK = /\b(india (?:is )?(?:excluded|not eligible|not available|not supported|not permitted)|(?:excluding|except|not open to|not available in|not eligible in|not permitted in) india|no hiring in india|no india)\b/
  // Plain "us" is left out on purpose ("join us"); "Remote (US)" still matches as "remote us".
  const LOCKED = /\b(remote[\s-]+us|remote us|us only|us-only|us[- ]based|us time ?zones?|us hours|us citizens?|usa|u\.s\.a?|united states|americas?|north america|canada|latam|eu|europe(an)?|emea|uk|united kingdom|germany|cet|cest|est|edt|pst|pdt|cst|cdt|mst|authori[sz]ed to work in the (us|uk|eu))\b/
  const REMOTE = /\b(remote|work from home|wfh|distributed)\b/
  const HYBRID = /\b(hybrid|on-?site|in-?office|office)\b/

  // Returns { verdict: in | on | no | unclear, title, why }. Worldwide wording and APAC
  // are leads, not proof: country lists can exclude India, so the feed requires explicit India.
  function readLocation(text) {
    const t = ' ' + String(text || '').toLowerCase().replace(/[()\[\],;/|·•]+/g, ' ').replace(/\s+/g, ' ') + ' '
    if (!t.trim()) return null
    const india = INDIA.test(t), any = ANY.test(t), region = REGION.test(t), remote = REMOTE.test(t), hybrid = HYBRID.test(t)
    const locked = LOCKED.exec(t), indiaBlocked = INDIA_BLOCK.test(t)
    if (indiaBlocked) return { verdict: 'no', title: '🚫 India is excluded', why: 'The location text explicitly excludes India. Do not treat this role as eligible.' }
    if (india && remote && !hybrid) return { verdict: 'in', title: '🇮🇳 Remote India', why: 'The location explicitly names India and says remote.' }
    if (india) return { verdict: 'on', title: '🏢 India on-site or hybrid', why: 'It names a place in India' + (hybrid ? ' and an office.' : '. If it does not say remote, expect the office.') }
    if (locked) return { verdict: 'no', title: '🚫 Not open to India', why: '"' + locked[0].trim().toUpperCase() + '" ties it to another region. Skip unless the post explicitly includes India.' }
    if (region) return { verdict: 'unclear', title: '⚠️ Region listed, India not confirmed', why: 'APAC/Asia is not a country-level hiring guarantee. Check that India is on the role’s eligible-country list.' }
    if (any) return { verdict: 'unclear', title: '⚠️ Worldwide wording — verify India', why: '“Worldwide” can still have excluded countries. Check the role’s eligible-country list for India before treating it as applicable.' }
    if (remote) return { verdict: 'unclear', title: '⚠️ Remote, but where?', why: 'A bare “Remote” does not say which countries are eligible. Ask the recruiter or check the role’s country list.' }
    return { verdict: 'unclear', title: '⚠️ No place found', why: 'Paste the location line of the post, e.g. “Remote (India)” or “Bengaluru, hybrid”.' }
  }

  window.JobTools = { searchLinks, checkLink, readLocation }
  if (typeof document === 'undefined' || !document.getElementById('sb-role')) return

  // ── Page wiring ─────────────────────────────────────────────────────────────
  const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]))
  const TIER = { 1: '💎', 2: '🥇', 3: '🥈' }
  const sb = { where: 'in', hours: 24 }
  function drawSearch() {
    document.getElementById('sb-out').innerHTML = searchLinks(document.getElementById('sb-role').value, sb.where, sb.hours).map(l =>
      '<a class="src" href="' + esc(l.u) + '" target="_blank" rel="noopener"><h3>' + TIER[l.tier] + ' ' + esc(l.n) + ' ↗</h3><p>' + esc(l.why) + '</p></a>').join('')
    for (const id of ['sb-where', 'sb-hours']) document.querySelectorAll('#' + id + ' button.chip').forEach(b =>
      b.setAttribute('aria-pressed', String(b.dataset.v === String(id === 'sb-where' ? sb.where : sb.hours))))
  }
  document.getElementById('sb-role').addEventListener('input', drawSearch)
  document.getElementById('sb-where').addEventListener('click', e => { const b = e.target.closest('button.chip'); if (b) { sb.where = b.dataset.v; drawSearch() } })
  document.getElementById('sb-hours').addEventListener('click', e => { const b = e.target.closest('button.chip'); if (b) { sb.hours = Number(b.dataset.v); drawSearch() } })
  drawSearch()

  function show(id, r) {
    const box = document.getElementById(id)
    box.hidden = !r
    if (r) { box.className = 'verdict v-' + r.verdict; box.innerHTML = '<b>' + esc(r.title) + '</b><span>' + esc(r.why) + '</span>' }
  }
  document.getElementById('lc-in').addEventListener('input', e => show('lc-out', checkLink(e.target.value)))
  document.getElementById('lr-in').addEventListener('input', e => show('lr-out', readLocation(e.target.value)))
})()
