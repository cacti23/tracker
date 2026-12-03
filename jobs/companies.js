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
]
;(function () {
  if (typeof document === 'undefined' || !document.getElementById('co-list')) return
  const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]))
  const label = { on: '🏢 India office source', in: '🌐 Remote role · verify India' }
  let filter = 'all'
  function render() {
    document.getElementById('co-list').innerHTML = JOB_COMPANIES.filter(c => filter === 'all' || c.where === filter)
      .sort((a, b) => a.n.localeCompare(b.n))
      .map(c => '<a class="src" href="' + esc(c.u) + '" target="_blank" rel="noopener"><h3>' + esc(c.n) + ' ↗</h3><p>' + esc(c.city) +
        '</p><div class="tags"><span class="tag">' + label[c.where] + '</span></div></a>').join('')
    document.querySelectorAll('#co-filter button.chip').forEach(b => b.setAttribute('aria-pressed', String(b.dataset.v === filter)))
  }
  document.getElementById('co-filter').addEventListener('click', e => { const b = e.target.closest('button.chip'); if (b) { filter = b.dataset.v; render() } })
  render()
  const watchlist=document.getElementById('watchlist-companies')
  if(watchlist)fetch('watchlist.json',{cache:'no-store'}).then(r=>{if(!r.ok)throw new Error('watchlist unavailable');return r.json()}).then(rows=>{
    watchlist.innerHTML=rows.map(c=>'<article class="src"><h3>'+esc(c.name)+'</h3><p>ATS: '+esc(c.ats)+' · '+esc(c.token)+'</p><div class="tags"><span class="tag">Verified '+esc(c.verifiedOn||'date unavailable')+'</span></div></article>').join('')
  }).catch(()=>{watchlist.innerHTML='<p class="none">Could not load watchlist verification dates.</p>'})
})()
