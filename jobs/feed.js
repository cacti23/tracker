// 📡 Fresh feed: India-eligible target roles plus opt-in worldwide remote leads.
(function () {
  'use strict'
  const SEEN_KEY = 'jobs-feed-last-visit-v1'
  const APP_KEY = 'jobs-applications-v1'
  const WHERE = { in: '🇮🇳 Remote India', on: '🏢 India on-site / hybrid', ww: '🌍 Verify: remote worldwide / unclear' }
  const INDIA = /\b(india|indian|bengaluru|bangalore|hyderabad|pune|mumbai|delhi|ncr|gurgaon|gurugram|noida|chennai|kolkata|ahmedabad|kochi|jaipur)\b/i
  const REMOTE = /\b(remote|work from home|wfh|distributed)\b/i
  const INDIA_BLOCK = /\b(india (?:is )?(?:excluded|not eligible|not available|not supported|not permitted)|(?:excluding|except|not open to|not available in|not eligible in|not permitted in) india|no hiring in india|no india)\b/i
  const NOT_TARGET = /\b(manager|director|sales|recruit(er|ing)|marketing|legal|counsel|finance|accountant|support|customer success|technical services|sales engineer|developer relations|devrel|program manager|project manager|hardware|mechanical|electrical|civil|manufacturing|facilities|data cent(?:er|re)|technician|intern(ship)?)\b/i
  const esc = s => String(s == null ? '' : s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]))
  const state = { where: 'all', role: 'all', freshness: '7', q: '', worldwide: true, feed: null, lastVisit: null }

  function ago(iso, now) {
    const ms = (now || Date.now()) - new Date(iso).getTime()
    if (!(ms >= 0)) return ''
    const h = Math.floor(ms / 3600000)
    if (h < 1) return 'just now'
    if (h < 48) return h + ' h ago'
    return Math.floor(h / 24) + ' days ago'
  }
  function ageDays(j, now) {
    const d = new Date(j.posted || j.firstSeen).getTime()
    return Number.isFinite(d) ? Math.max(0, Math.floor(((now || Date.now()) - d) / 86400000)) : null
  }
  function roleCategory(title) {
    const t = String(title || '').replace(/technical staff/ig, 'mts')
    if (NOT_TARGET.test(t)) return null
    if (/\bforward[ -]deployed\b/i.test(t)) return 'Forward-deployed'
    if (/\b(?:qa|quality assurance|test automation|software test)\b.*\bengineer\b|\bquality engineer\b/i.test(t)) return 'Quality engineering'
    if (/\b(site reliability|sre|devops|network|cloud) (?:engineer|developer)\b/i.test(t)) return 'Infra / Platform'
    if (/\b(solutions?|customer) engineer\b/i.test(t)) return 'Customer / Solutions engineering'
    if (/\bfull[ -]?stack\b/i.test(t)) return 'Full-stack'
    if (/\b(ai|a\.i\.|ml|machine learning|llm|genai|generative ai|applied scientist|research engineer|deep learning|nlp|computer vision)\b/i.test(t)) return 'AI / ML'
    if (/\bback[ -]?end\b|\bnode(?:\.js)? (?:engineer|developer)\b|\b(?:java|python|golang|go|ruby|rust|scala|kotlin|c\+\+|\.net|php) (?:engineer|developer)\b|\btypescript developer\b|\bdistributed systems\b/i.test(t)) return 'Backend'
    if (/\bfront[ -]?end\b|\breact(?:\.js)? (?:engineer|developer)\b|\bweb (?:engineer|developer)\b|\bui engineer\b/i.test(t)) return 'Frontend'
    if (/\b(mobile|android|ios|flutter|react native)\b/i.test(t)) return 'Mobile'
    if (/\bdata (?:engineer|platform|infrastructure)\b/i.test(t)) return 'Data'
    if (/\b(platform|infrastructure|cloud|systems?) (?:engineer|developer)\b/i.test(t)) return 'Infra / Platform'
    if (/\b(security|application security|appsec) (?:engineer|developer)\b/i.test(t)) return 'Security'
    if (/\bproduct engineer\b|\bfounding engineer\b/i.test(t)) return 'Product engineering'
    if (/\b(?:software|member of technical staff|mts)\b|\bsde\s*(?:[123]|i{1,3})?\b|\bswe\s*(?:[123]|i{1,3})?\b|\b(?:engineer|developer|programmer)\b/i.test(t)) return 'Software engineering'
    return null
  }
  function effectiveWhere(j) {
    if (INDIA_BLOCK.test(j.location || '')) return null
    if (j.where === 'in' || j.where === 'on') return j.where
    if (j.where === 'ww') return 'ww'
    // Older records without a where field are kept only with an explicit India signal.
    if (INDIA.test(j.location || '') && REMOTE.test(j.location || '')) return 'in'
    return null
  }
  function savedJobs() {
    try { const x=JSON.parse(localStorage.getItem(APP_KEY)); return x && typeof x==='object' && !Array.isArray(x) ? x : {} } catch { return {} }
  }
  function isSaved(j) { return Object.values(savedJobs()).some(x => x && x.url === j.url) }
  // The application fields a feed role brings with it, for ＋ Save and 🤝 Refer alike.
  function jobFields(j) {
    let posted=''
    try { if (j.posted) posted=new Date(j.posted).toISOString().slice(0,10) } catch {}
    return {company:j.company,role:j.title,url:j.url,where:effectiveWhere(j),found:'Tracker fresh feed',posted,matchReason:j.matchReason || ''}
  }
  function saveJob(j) {
    const all=savedJobs()
    if (Object.values(all).some(x => x && x.url === j.url)) return
    const id='j'+Date.now().toString(36)+Math.random().toString(36).slice(2,6)
    all[id]=Object.assign({added:new Date().toISOString(),savedOn:LocalDate.key(),applied:'',status:'🔖 Saved',checks:[]},jobFields(j))
    try { localStorage.setItem(APP_KEY,JSON.stringify(all)) } catch {}
  }
  function referralAsked(j) { return Object.values(savedJobs()).some(x => x && x.url === j.url && x.referralAsked) }
  function render() {
    const box=document.getElementById('feed'), f=state.feed
    if(!f || !f.updated){box.innerHTML='<p class="none">The first refresh has not run yet. It runs every 3 hours, or by hand from the repository Actions tab.</p>';return}
    const now=Date.now(), q=state.q.trim().toLowerCase()
    const list=f.jobs.filter(j=>{
      const where=effectiveWhere(j), category=j.roleFit || roleCategory(j.title), age=ageDays(j,now)
      return (where === 'ww' ? state.worldwide : !!where) &&
        (state.where==='all' || where===state.where) &&
        (state.role==='all'||category===state.role) &&
        (state.freshness==='all'||age===null||age<=Number(state.freshness)) &&
        (!q||(j.company+' '+j.title+' '+j.location).toLowerCase().includes(q))
    }).sort((a,b)=>(effectiveWhere(a)==='ww')-(effectiveWhere(b)==='ww'))  // India first, verify bucket after (stable)
    const fresh=j=>state.lastVisit && new Date(j.firstSeen)>new Date(state.lastVisit)
    const sources=f.sources||[], ok=sources.filter(s=>s.ok).length
    const checked = new Date(f.updated).toLocaleString('en-IN', { dateStyle: 'medium', timeStyle: 'short' })
    document.getElementById('feed-meta').textContent='Feed data updated · '+ok+'/'+sources.length+' sources last recorded OK · '+checked+' · '+list.length+' matching roles'
    const failed = sources.filter(s => !s.ok)
    document.getElementById('source-health').innerHTML = failed.length
      ? '<details><summary>Failing sources · '+failed.length+'</summary><ul>'+failed.map(s=>'<li>'+esc(s.company)+': '+esc(s.error||'request failed')+(s.staleJobs?' · '+s.staleJobs+' last-known listing(s) retained':'')+'</li>').join('')+'</ul></details>'
      : '<p class="note">All watched sources responded successfully on this check.</p>'
    const worldwideCount = f.jobs.filter(j => effectiveWhere(j) === 'ww').length
    document.getElementById('worldwide-count').textContent = worldwideCount
    const hiddenOlder = state.freshness === 'all' ? 0 : f.jobs.filter(j => {
      const age = ageDays(j, now)
      return (effectiveWhere(j)==='in'||effectiveWhere(j)==='on') && (j.roleFit || roleCategory(j.title)) && age !== null && age > Number(state.freshness)
    }).length
    // A failed source has no counts; skip it rather than hiding every count (1 timeout did that).
    const counted = sources.filter(s => s.ok)
    const hasHiddenCounts = counted.length > 0 && counted.every(s => Number.isFinite(s.notIndia) && Number.isFinite(s.notTarget))
    if (hasHiddenCounts) {
      const notIndia = counted.reduce((n,s) => n + s.notIndia, 0)
      const notTarget = counted.reduce((n,s) => n + s.notTarget, 0)
      const notLevel = counted.reduce((n,s) => n + (s.notLevel || 0), 0)
      document.getElementById('hidden-meta').textContent='Hidden: '+(notIndia+notTarget+notLevel+hiddenOlder)+' (not India · '+notIndia+'; not target role · '+notTarget+'; staff+ or new grad · '+notLevel+'; older than filter · '+hiddenOlder+')'
    } else {
      document.getElementById('hidden-meta').textContent='Hidden: counts for not India and not target role will appear after the next feed refresh · older than filter · '+hiddenOlder
    }
    document.querySelector('#worldwide-filter button').setAttribute('aria-pressed', String(state.worldwide))
    box.innerHTML=list.length?'<div class="tbl"><table><thead><tr><th>Posted</th><th>Company</th><th>Role</th><th>Match</th><th>Where</th><th>Location</th><th></th></tr></thead><tbody>'+
      list.map(j=>{
        const age=ageDays(j,now), where=effectiveWhere(j), cat=j.roleFit||roleCategory(j.title), saved=isSaved(j)
        const staleNote=j.sourceStale?'<div class="note">⚠ Last-known listing · source temporarily unavailable</div>':''
        return '<tr><td>'+(fresh(j)?'🆕 ':'')+esc(ago(j.posted||j.firstSeen)||'Date unknown')+'</td><td>'+esc(j.company)+staleNote+'</td>'+
          '<td><a href="'+esc(j.url)+'" target="_blank" rel="noopener noreferrer">'+esc(j.title)+' ↗</a></td>'+
          '<td><b>Why shown</b><br><small>'+esc(j.matchReason||'Title-based match; review stack and seniority.')+'</small><br><small>'+esc(j.locationEvidence||'Location evidence unavailable; verify the job post.')+'</small></td><td>'+(where==='ww'?'🌍 Verify: worldwide or unclear':(WHERE[where]||''))+(where==='ww'?'<div class="note">⚠ check India eligibility on the post</div>':'')+'</td><td class="loc">'+esc(j.location)+'</td>'+
          '<td class="row-actions"><button type="button" class="btn quiet save-job" data-url="'+esc(j.url)+'" '+(saved?'disabled':'')+'>'+(saved?'Saved':'＋ Save')+'</button>'+
          (referralAsked(j)?'<span class="note">🤝 Asked</span>':JobReferral.button('data-url="'+esc(j.url)+'"'))+'</td></tr>'
      }).join('')+'</tbody></table></div>':'<p class="none">No roles match these filters. Try 30 days or all active listings, or broaden the search.</p>'
    document.querySelectorAll('#where button.chip').forEach(b=>b.setAttribute('aria-pressed',String(b.dataset.v===state.where)))
  }
  document.getElementById('where').addEventListener('click',e=>{const b=e.target.closest('button.chip');if(b){state.where=b.dataset.v;render()}})
  document.getElementById('worldwide-filter').addEventListener('click', e => {
    const b = e.target.closest('button.chip')
    if (!b) return
    state.worldwide = !state.worldwide
    render()
  })
  document.getElementById('feed-q').addEventListener('input',e=>{state.q=e.target.value;render()})
  document.getElementById('feed-role').addEventListener('change',e=>{state.role=e.target.value;render()})
  document.getElementById('feed-freshness').addEventListener('change',e=>{state.freshness=e.target.value;render()})
  document.getElementById('feed').addEventListener('click',e=>{
    const r=e.target.closest('button.refer-job')
    if(r){const job=state.feed.jobs.find(j=>j.url===r.dataset.url);if(job){JobReferral.ask(jobFields(job));render()}return}
    const b=e.target.closest('button.save-job');if(!b||b.disabled)return
    const job=state.feed.jobs.find(j=>j.url===b.dataset.url);if(!job)return
    saveJob(job);render()
  })
  try{state.lastVisit=localStorage.getItem(SEEN_KEY)}catch{}
  window.fetch('feed.json',{cache:'no-cache'}).then(r=>r.json()).then(f=>{state.feed=f;render();try{localStorage.setItem(SEEN_KEY,new Date().toISOString())}catch{}}).catch(()=>{document.getElementById('feed').innerHTML='<p class="none">Could not load the feed. Check your connection and reload.</p>'})
  window.__feed={ago,ageDays,roleCategory,effectiveWhere,savedJobs,jobFields,state,render}
})()
