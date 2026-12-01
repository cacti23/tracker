(function () {
  'use strict'
  const $ = id => document.getElementById(id)
  const esc = s => String(s).replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]))
  const ats = ['boards.greenhouse.io','job-boards.greenhouse.io','jobs.lever.co','jobs.eu.lever.co','jobs.ashbyhq.com','careers.smartrecruiters.com','apply.workable.com','recruiterflow.com','workforcenow.adp.com','informatica.gr8people.com','yellow-ai.sensehq.com','capillarytech.skillate.com','groww.skillate.com','contractbook.teamtailor.com','q2ebanking.wd5.myworkdayjobs.com','browserstack.wd3.myworkdayjobs.com','livenation.wd503.myworkdayjobs.com','impetus.cluster3.openings.co','tas-creditsuisse.taleo.net','cgi.njoyn.com','app.eightfold.ai','confiz.simplicant.com']
  const boards = ['linkedin.com','wellfound.com','angel.co','web3.career','instahyre.com','adecco.co.in','jobs.techstars.com','jobs.accel.com','github.com','opensourcepledge.com','jobs.workable.com','g2i.co','talent.bairesdev.com']
  const aliases = {'sentry.io':'Sentry','careers.swiggy.com':'Swiggy','cred.club':'CRED','uber.com':'Uber','slack.com':'Slack','airbnb.com':'Airbnb','careers.airbnb.com':'Airbnb','datadoghq.com':'Datadog','careers.datadoghq.com':'Datadog','myjar.app':'Jar','www.myjar.app':'Jar','ycombinator.com':'Y Combinator','jobs.accel.com':'Accel portfolio','careers.godaddy':'GoDaddy','careers.cloud.com':'Cloud Software Group','careers.tracxn.com':'Tracxn','jobs.console.dev':'Console','careers.optimizely.com':'Optimizely','careers.semrush.com':'Semrush','careers.insify.nl':'Insify','careers.mountblue.io':'MountBlue','jobs.tjx.com':'TJX','careers.confluent.io':'Confluent','jobs.veralto.com':'Veralto','careers.tripadvisor.com':'Tripadvisor','careers.equinix.com':'Equinix','jobs.medallia.com':'Medallia','careers.wix.com':'Wix','informatica.gr8people.com':'Informatica','yellow-ai.sensehq.com':'Yellow.ai','browserstack.wd3.myworkdayjobs.com':'BrowserStack','livenation.wd503.myworkdayjobs.com':'Live Nation','impetus.cluster3.openings.co':'Impetus','tas-creditsuisse.taleo.net':'Credit Suisse','cgi.njoyn.com':'CGI client (unconfirmed)','app.eightfold.ai':'Eightfold-hosted employer','workforcenow.adp.com':'ADP-hosted employer (tenant unclear)','jobs.workable.com':'Workable job search'}
  const excludeHosts = ['netflix.com','youtube.com','leetcode.com']
  function hostOf(url) { return new URL(url).hostname.toLowerCase().replace(/^www\./,'') }
  function titleCase(s) { return decodeURIComponent(s).replace(/[-_]+/g,' ').trim().split(/\s+/).map(x => x.length <= 3 ? x.toUpperCase() : x[0].toUpperCase()+x.slice(1)).join(' ') }
  function companyOf(url) {
    const u = new URL(url), h = u.hostname.toLowerCase().replace(/^www\./,'')
    if (h === 'apply.workable.com' && u.pathname.replace(/\\/$/,'') === '/careers') return 'Workable job board'
    if (h === 'linkedin.com') {
      const m = u.searchParams.get('f_C')
      const c = u.pathname.match(/\/company\/([^/]+)/)
      return m ? 'LinkedIn company ID '+m : c ? titleCase(c[1]) : 'LinkedIn'
    }
    if (h === 'angel.co') { const m=u.pathname.match(/\/company\/([^/]+)/); return m?titleCase(m[1]):'AngelList' }
    if (h === 'wellfound.com' && u.pathname.includes('/company/')) return titleCase(u.pathname.split('/')[2])
    if (aliases[h]) return aliases[h]
    const atsHost = ats.includes(h)
    if (atsHost) {
      const seg = u.pathname.split('/').filter(Boolean)[0]
      if (h === 'careers.smartrecruiters.com' || h === 'jobs.ashbyhq.com' || h.includes('greenhouse') || h.includes('lever.co') || h === 'apply.workable.com' || h === 'recruiterflow.com') return seg ? titleCase(seg) : 'Unassigned ATS source'
      if (h === 'jobs.workable.com') return 'Workable job search'
      if (h === 'jobs.accel.com') return 'Accel portfolio'
      if (h === 'yellow-ai.sensehq.com') return 'Yellow.ai'
      if (h === 'capillarytech.skillate.com') return 'Capillary Technologies'
      if (h === 'groww.skillate.com') return 'Groww'
      if (h === 'confiz.simplicant.com') return 'Confiz'
      return seg ? titleCase(seg) : titleCase(h.split('.')[0])
    }
    let labels = h.split('.')
    while (['www','careers','jobs','join','about','in','apply','hr','talent'].includes(labels[0]) && labels.length>2) labels.shift()
    if (labels.length >= 3 && ['co','com','org','net'].includes(labels[labels.length-2])) labels = labels.slice(-3)
    const name = labels[0] || h
    return titleCase(name)
  }
  function classify(url) {
    const h = hostOf(url)
    if (excludeHosts.some(x => h===x || h.endsWith('.'+x)) || (h==='zapier.com' && new URL(url).pathname.includes('/blog/'))) return 'Excluded / unrelated'
    if (h === 'apply.workable.com' && new URL(url).pathname.replace(/\\/$/,'') === '/careers') return 'Job board / marketplace'
    if (ats.includes(h)) return 'ATS-hosted employer'
    if (boards.some(x => h===x || h.endsWith('.'+x))) return h==='jobs.accel.com' || h==='jobs.techstars.com' ? 'Investor portfolio board' : 'Job board / marketplace'
    if (['app.eraser.io','fig.io','buildjet.com','console.dev','ashbyhq.com'].includes(h)) return 'Tool / resource'
    if (h==='opencollective.com' || h==='opensourcepledge.com') return 'Community / job directory'
    return 'Employer careers page (unverified)'
  }
  const indiaRe = /india|\bin\b|bengaluru|bangalore|hyderabad|pune|mumbai|chennai|gurugram/i
  function priority(url, type) { return type.startsWith('Employer') || type==='ATS-hosted employer' ? (indiaRe.test(url) ? 'A-review' : 'B-review') : 'C' }
  function render(rows) {
    const q=$('inventory-q').value.trim().toLowerCase(), p=$('inventory-priority').value, t=$('inventory-type').value
    const groups = new Map()
    rows.forEach(url => {
      const type=classify(url), name=companyOf(url), pr=priority(url,type)
      if (type.startsWith('Excluded')) return
      const key=name.toLowerCase()
      if (!groups.has(key)) groups.set(key,{name,urls:[],types:new Set(),priority:'C',india:false})
      const g=groups.get(key); g.urls.push({url,type,priority:pr}); g.types.add(type)
      if (pr==='A-review') g.priority='A-review'; else if (pr==='B-review' && g.priority==='C') g.priority='B-review'
      if (pr==='A-review') g.india=true
    })
    const all=[...groups.values()].sort((a,b)=>a.name.localeCompare(b.name))
    const filtered=all.filter(g => {
      const hay=(g.name+' '+g.urls.map(x=>x.url).join(' ')).toLowerCase()
      return (!q || hay.includes(q)) && (p==='all' || g.priority===p) && (t==='all' || [...g.types].includes(t))
    })
    $('inventory-count').textContent=filtered.length+' of '+all.length+' normalized entries'
    $('inventory-list').innerHTML=filtered.map(g => {
      const badge=g.priority==='A-review'?'A · India hint in URL':g.priority==='B-review'?'B · Direct careers / ATS':'C · Discovery source'
      const links=g.urls.map(x=>'<li><a href="'+esc(x.url)+'" target="_blank" rel="noopener noreferrer">'+esc(x.type)+' ↗</a></li>').join('')
      return '<article class="src inventory-card"><h3>'+esc(g.name)+'</h3><p>'+esc(badge)+' · '+g.urls.length+' saved link'+(g.urls.length===1?'':'s')+'</p><div class="tags">'+[...g.types].map(x=>'<span class="tag">'+esc(x)+'</span>').join('')+'</div><details><summary>Show saved links</summary><ul>'+links+'</ul></details></article>'
    }).join('') || '<p class="none">No entries match these filters.</p>'
  }
  fetch('saved-company-urls.txt',{cache:'no-store'}).then(r=>{if(!r.ok)throw new Error('Could not load the saved URL inventory');return r.text()}).then(text=>{
    const urls=text.split(/\r?\n/).map(x=>x.trim()).filter(Boolean)
    const unique=[...new Set(urls)]
    const relevant=unique.filter(u=>!classify(u).startsWith('Excluded /'))
    const entities=new Set(relevant.map(companyOf))
    const excluded=unique.length-relevant.length
    $('inventory-summary').innerHTML='<span class="chip"><b>'+urls.length+'</b> saved URLs</span><span class="chip"><b>'+unique.length+'</b> unique URLs</span><span class="chip"><b>'+entities.size+'</b> normalized entries</span><span class="chip"><b>'+unique.filter(u=>classify(u)==='ATS-hosted employer').length+'</b> ATS links</span><span class="chip"><b>'+excluded+'</b> unrelated links</span>
    const types=[...new Set(unique.map(classify).filter(x=>!x.startsWith('Excluded')))].sort()
    $('inventory-type').innerHTML='<option value="all">All source types</option>'+types.map(x=>'<option value="'+esc(x)+'">'+esc(x)+'</option>').join('')
    ;['inventory-q','inventory-priority','inventory-type'].forEach(id=>$(id).addEventListener(id==='inventory-q'?'input':'change',()=>render(unique)))
    render(unique)
  }).catch(()=>{$('inventory-list').innerHTML='<p class="none">Could not load the saved inventory. Please reload.</p>'})
})()