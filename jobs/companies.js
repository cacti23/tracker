// 🏢 Saved company career sources for review.
// where: on = saved source points to an India office; in = remote-first source (verify India per role).
const JOB_COMPANIES = [
  { n: 'Google', where: 'on', city: 'Bengaluru, Hyderabad, Pune, Gurugram', u: 'https://www.google.com/about/careers/applications/jobs/results/?location=India' },
  { n: 'Microsoft', where: 'on', city: 'Hyderabad, Bengaluru, Noida', u: 'https://jobs.careers.microsoft.com/global/en/search?lc=India' },
  { n: 'Amazon', where: 'on', city: 'Bengaluru, Hyderabad, Chennai', u: 'https://www.amazon.jobs/en/search?base_query=&loc_query=India' },
  { n: 'Atlassian', where: 'in', city: 'Bengaluru, remote in India', u: 'https://www.atlassian.com/company/careers/all-jobs' },
  { n: 'Adobe', where: 'on', city: 'Noida, Bengaluru', u: 'https://careers.adobe.com/' },
  { n: 'Salesforce', where: 'on', city: 'Hyderabad, Bengaluru', u: 'https://www.salesforce.com/company/careers/' },
  { n: 'Postman', where: 'on', city: 'Bengaluru', u: 'https://www.postman.com/company/careers/' },
  { n: 'BrowserStack', where: 'in', city: 'Mumbai, remote in India', u: 'https://www.browserstack.com/careers' },
  { n: 'Freshworks', where: 'on', city: 'Chennai, Bengaluru', u: 'https://www.freshworks.com/company/careers/' },
  { n: 'Zoho', where: 'on', city: 'Chennai', u: 'https://www.zoho.com/careers/' },
  { n: 'Flipkart', where: 'on', city: 'Bengaluru', u: 'https://www.flipkartcareers.com/' },
  { n: 'Razorpay', where: 'on', city: 'Bengaluru', u: 'https://razorpay.com/jobs/' },
  { n: 'PhonePe', where: 'on', city: 'Bengaluru, Pune', u: 'https://www.phonepe.com/careers/' },
  { n: 'Swiggy', where: 'on', city: 'Bengaluru', u: 'https://careers.swiggy.in/' },
  { n: 'CRED', where: 'on', city: 'Bengaluru', u: 'https://careers.cred.club/' },
  { n: 'Meesho', where: 'on', city: 'Bengaluru', u: 'https://www.meesho.io/jobs' },
  { n: 'GitLab', where: 'in', city: 'All remote', u: 'https://about.gitlab.com/jobs/' },
  { n: 'Grafana Labs', where: 'in', city: 'Remote-first', u: 'https://grafana.com/about/careers/' },
  { n: 'Automattic', where: 'in', city: 'All remote', u: 'https://automattic.com/work-with-us/' },
  { n: 'Canonical', where: 'in', city: 'All remote', u: 'https://canonical.com/careers' },
  { n: 'Zapier', where: 'in', city: 'All remote', u: 'https://zapier.com/jobs' },
  { n: 'Doist', where: 'in', city: 'All remote', u: 'https://doist.com/careers' },
  { n: 'Remote', where: 'in', city: 'All remote', u: 'https://remote.com/careers' },

  // 🤖 AI / ML focused companies
  { n: 'OpenAI', where: 'in', city: 'All remote', u: 'https://openai.com/jobs' },
  { n: 'Anthropic', where: 'in', city: 'All remote', u: 'https://www.anthropic.com/jobs' },
  { n: 'Inflection AI', where: 'in', city: 'All remote', u: 'https://inflection.ai/careers' },
  { n: 'DeepMind', where: 'in', city: 'London, UK (global hiring)', u: 'https://deepmind.com/careers' },

  // ☁️ Cloud & Data platforms
  { n: 'Snowflake', where: 'on', city: 'Bengaluru, Chicago, Dublin', u: 'https://snowflake.com/careers' },
  { n: 'Databricks', where: 'on', city: 'Bengaluru, San Francisco', u: 'https://databricks.com/careers' },
  { n: 'Cloudera', where: 'on', city: 'Bengaluru, Houston', u: 'https://www.cloudera.com/careers/' },
  { n: 'Redis', where: 'on', city: 'Bengaluru, Fremont', u: 'https://redislabs.com/careers/' },

  // 🎯 Developer tools & platforms
  { n: 'Sentry', where: 'on', city: 'Bengaluru, Austin', u: 'https://sentry.io/careers/' },
  { n: 'DataDog', where: 'on', city: 'Bengaluru, New York', u: 'https://www.datadoghq.com/careers/' },
  { n: 'HashiCorp', where: 'in', city: 'All remote', u: 'https://www.hashicorp.com/jobs' },

  // 🚗 Transportation & logistics tech
  { n: 'Uber', where: 'on', city: 'Bengaluru, Hyderabad', u: 'https://jobs.uber.com/en/jobs/?location=IND' },
  { n: 'Grab', where: 'in', city: 'Southeast Asia + remote', u: 'https://grab.com/careers' },

  // 📱 Mobile & consumer tech
  { n: 'Spotify', where: 'in', city: 'New York, London, remote', u: 'https://jobs.spotify.com/' },
  { n: 'Netflix', where: 'in', city: 'Los Gatos, remote', u: 'https://jobs.netflix.com/' },

  // 💰 Finance & fintech
  { n: 'Stripe', where: 'on', city: 'Bengaluru, Dublin', u: 'https://stripe.com/careers' },

  // 🏢 Enterprise software
  { n: 'ServiceNow', where: 'on', city: 'Bengaluru', u: 'https://www.servicenow.com/careers/' },
  // Additional global engineering employers: official careers links; exact India eligibility is checked per opening.
  { n: 'NVIDIA', where: 'on', city: 'Bengaluru, Pune · verify the exact engineering opening', u: 'https://nvidia.wd5.myworkdayjobs.com/NVIDIAExternalCareerSite' },
  { n: 'Apple', where: 'on', city: 'India careers search · review team and role', u: 'https://jobs.apple.com/en-in/search?location=india-INDC' },
  { n: 'Tesla', where: 'unknown', city: 'Global careers · India location not confirmed', u: 'https://www.tesla.com/careers' },
  { n: 'CrowdStrike', where: 'unknown', city: 'Global careers · verify India location on each opening', u: 'https://www.crowdstrike.com/en-us/careers/' },
]
;(function () {
  if (typeof document === 'undefined' || !document.getElementById('co-list')) return
  const esc = s => String(s == null ? '' : s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]))
  const labels = { on: '🏢 India office / hybrid source', in: '🌐 Remote source · verify India', unknown: 'Location not verified' }
  let filter = 'all'
  let companies = JOB_COMPANIES.map(c => Object.assign({}, c, { feedConnected: false }))
  function careerUrl(c) {
    if (c.u) return c.u
    if (!c.ats || !c.token) return ''
    const host = { greenhouse: 'https://boards.greenhouse.io/', lever: 'https://jobs.lever.co/', ashby: 'https://jobs.ashbyhq.com/' }[c.ats]
    return host ? host + encodeURIComponent(c.token) : ''
  }
  function render() {
    const query = (document.getElementById('co-search')?.value || '').trim().toLowerCase()
    const rows = companies.filter(c =>
      (filter === 'all' || (filter === 'feed' ? c.feedConnected : c.where === filter)) &&
      (!query || (c.n + ' ' + (c.city || '') + ' ' + (c.ats || '') + ' ' + (c.token || '')).toLowerCase().includes(query)))
      .sort((a, b) => a.n.localeCompare(b.n))
    const meta = document.getElementById('co-meta')
    if (meta) meta.textContent = rows.length + ' of ' + companies.length + ' companies · ' + companies.filter(c => c.feedConnected).length + ' connected to the live job feed'
    document.getElementById('co-list').innerHTML = rows.map(c => {
      const url = careerUrl(c)
      const badges = (c.feedConnected ? '<span class="tag">📡 Feed connected · ' + esc(c.ats) + '</span>' : '') +
        '<span class="tag">' + esc(labels[c.where] || labels.unknown) + '</span>' +
        (c.verifiedOn ? '<span class="tag">Board checked ' + esc(c.verifiedOn) + '</span>' : '')
      const title = url ? '<a href="' + esc(url) + '" target="_blank" rel="noopener noreferrer">' + esc(c.n) + ' ↗</a>' : esc(c.n)
      return '<article class="src"><h3>' + title + '</h3><p>' + esc(c.city || 'Company is in the automated watchlist; verify location on the job post.') + '</p>' +
        (c.ats ? '<p>Hiring system: ' + esc(c.ats) + ' · Board: ' + esc(c.token) + '</p>' : '') +
        '<div class="tags">' + badges + '</div></article>'
    }).join('') || '<p class="none">No companies match these filters.</p>'
    document.querySelectorAll('#co-filter button.chip').forEach(b => b.setAttribute('aria-pressed', String(b.dataset.v === filter)))
  }
  document.getElementById('co-filter').addEventListener('click', e => {
    const b = e.target.closest('button.chip')
    if (b) { filter = b.dataset.v; render() }
  })
  document.getElementById('co-search')?.addEventListener('input', render)
  fetch('watchlist.json', { cache: 'no-store' }).then(r => {
    if (!r.ok) throw new Error('watchlist unavailable')
    return r.json()
  }).then(rows => {
    const byName = new Map(companies.map(c => [c.n.toLowerCase(), c]))
    for (const item of rows) {
      const key = String(item.name || '').toLowerCase()
      if (!key) continue
      const existing = byName.get(key)
      if (existing) Object.assign(existing, { ats: item.ats, token: item.token, verifiedOn: item.verifiedOn, feedConnected: true })
      else {
        const company = { n: item.name, where: 'unknown', city: 'Location not verified — check the official job post', ats: item.ats, token: item.token, verifiedOn: item.verifiedOn, feedConnected: true }
        companies.push(company); byName.set(key, company)
      }
    }
    render()
  }).catch(() => {
    render()
    const meta = document.getElementById('co-meta')
    if (meta) meta.textContent = 'Curated companies shown; automated watchlist could not be loaded.'
  })
  render()
  // 🚀 Adi, 2026-12-23: startup job boards in their own section, apart from employers. Drawn from the
  // "Funded startups" sources in sources.js so the Job sites page and this list never drift apart.
  const boardBox = document.getElementById('startup-board-list')
  if (boardBox && typeof JOB_SOURCES !== 'undefined') boardBox.innerHTML = JOB_SOURCES.filter(s => s.k === 'vc').map(s =>
    '<a class="src" href="' + esc(s.u) + '" target="_blank" rel="noopener noreferrer"><h3>' + esc(s.n) + ' ↗</h3><p>' + esc(s.w) + '</p>' +
    (s.v ? '<p class="vf">✅ ' + esc(s.v) + '</p>' : '') +
    '<div class="tags">' + s.f.map(x => '<span class="tag">' + esc(JOB_WHERE[x]) + '</span>').join('') +
    (s.paid ? '<span class="tag paid">💳 ' + esc(s.paid) + '</span>' : '') + '</div></a>'
  ).join('')
  const fundingBox = document.getElementById('funding-leads')
  const fundingHealth = document.getElementById('funding-source-health')
  if (fundingBox) fetch('funding-leads.json', { cache: 'no-store' }).then(r => {
    if (!r.ok) throw new Error('Funding feed unavailable')
    return r.json()
  }).then(data => {
    const sources = Array.isArray(data.sources) ? data.sources : []
    if (fundingHealth) {
      const ok = sources.filter(s => s.ok).length
      const checked = data.updated ? new Date(data.updated).toLocaleString('en-IN', { dateStyle: 'medium', timeStyle: 'short' }) : 'date unavailable'
      fundingHealth.innerHTML = esc(ok + '/' + sources.length + ' sources responded · Last checked ' + checked) +
        (sources.length ? '<br>' + sources.map(s => '<a href="' + esc(s.url || '#') + '" target="_blank" rel="noopener noreferrer">' + esc(s.source) + '</a> · ' + (s.ok ? 'OK (' + Number(s.matched || 0) + ' matches)' : 'Unavailable: ' + esc(s.error || 'request failed'))).join(' · ') : '')
    }
    const leads = Array.isArray(data.leads) ? data.leads : []
    fundingBox.innerHTML = leads.length ? leads.map(item =>
      '<article class="src"><h3>' + esc(item.title) + '</h3><p>' + esc(item.publishedAt || 'Date unavailable') + ' · ' + esc(item.source || 'Funding news') +
      (item.sourceStale ? ' · ⚠ Last-known signal' : ' · Needs verification') + '</p>' +
      '<p>' + esc(item.summary || 'Review the article to identify the company and verify its careers page.') + '</p>' +
      '<a href="' + esc(item.url) + '" target="_blank" rel="noopener noreferrer">Read funding signal ↗</a></article>'
    ).join('') : '<p class="none">No recent funding signals matched the discovery rules.</p>'
  }).catch(() => {
    if (fundingHealth) fundingHealth.textContent = 'Funding-news source status is unavailable.'
    fundingBox.innerHTML = '<p class="none">Funding signals could not be refreshed. Use the discovery sources above instead.</p>'
  })
})()
