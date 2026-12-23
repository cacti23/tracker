// 📋 Application CRM: one object per job in 'jobs-applications-v1', synced by the hub backup.
(function () {
  'use strict'
  const KEY='jobs-applications-v1'
  const STATUSES=['🔖 Saved','🤝 Referral asked','📨 Applied','🗣 Interviewing','🎉 Offer','❌ Rejected','🚩 Skipped']
  const TERMINAL=['🎉 Offer','❌ Rejected','🚩 Skipped']
  const CHECKS=['On the company careers page','Posted in the last 30 days','Location really fits','Real recruiter','No ghost-job reviews','Pay checks out']
  const esc=s=>String(s==null?'':s).replace(/[&<>"]/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]))
  let filter='all'
  let editingId=null
  function load(){try{const v=JSON.parse(localStorage.getItem(KEY));return v&&typeof v==='object'&&!Array.isArray(v)?v:{}}catch{return {}}}
  function save(all){try{localStorage.setItem(KEY,JSON.stringify(all))}catch{/* browser storage may be blocked */}}
  function daysToApply(j){if(!j.posted||!j.applied)return null;return Math.round((new Date(j.applied+'T00:00')-new Date(j.posted+'T00:00'))/86400000)}
  function speed(j){const d=daysToApply(j);if(d===null)return '<span class="note">-</span>';return '<span class="note">'+(d<=0?'same day':d+(d===1?' day':' days'))+'</span>'}
  function dateLabel(value){if(!value)return '—';const d=new Date(value+'T00:00');return Number.isNaN(d.getTime())?esc(value):d.toLocaleDateString()}
  function detailRows(j){
    const fields=[['Referral asked',j.referralAsked],['Next action',j.nextAction],['Recruiter / contact',j.recruiter],['Salary range',j.salary],['Resume version',j.resume],['Interview rounds',j.rounds],['Notes',j.notes]]
    const content=fields.filter(([,v])=>String(v||'').trim()).map(([k,v])=>'<p><b>'+k+':</b> '+esc(v)+'</p>').join('')+(j.resumeLink&&/^https:\/\//i.test(j.resumeLink)?'<p><b>Resume file:</b> <a href="'+esc(j.resumeLink)+'" target="_blank" rel="noopener noreferrer">Open linked resume ↗</a></p>':'')
    const history=Array.isArray(j.history)?j.history:[]
    const timeline=history.length?'<p><b>Status timeline</b></p><ul>'+history.map(x=>'<li>'+esc(x.status)+' · '+esc(x.at?new Date(x.at).toLocaleString():'date unknown')+'</li>').join('')+'</ul>':'<p class="note">No status changes recorded yet.</p>'
    return (content||'<p class="note">No extra details yet.</p>')+timeline
  }
  function render(){
    const all=load(),list=Object.entries(all).sort((a,b)=>String(b[1].added).localeCompare(String(a[1].added)))
    const today=LocalDate.key()
    const active=j=>!TERMINAL.includes(j.status)
    const due=j=>!!j.followUp&&j.followUp<=today&&active(j)
    const week=new Date(today+'T00:00:00');week.setDate(week.getDate()-((week.getDay()+6)%7));
    const weekStart=week.getFullYear()+'-'+String(week.getMonth()+1).padStart(2,'0')+'-'+String(week.getDate()).padStart(2,'0');
    const savedNotApplied=j=>j.status==='🔖 Saved'&&!j.applied;
    const appliedThisWeek=j=>!!j.applied&&j.applied>=weekStart&&j.applied<=today;
    const todayCounts={followup:list.filter(([,j])=>due(j)).length,saved:list.filter(([,j])=>savedNotApplied(j)).length,applied:list.filter(([,j])=>appliedThisWeek(j)).length};
    document.getElementById('today-actions').innerHTML=
      '<button type="button" class="chip" data-s="today-followup" aria-pressed="'+(filter==='today-followup')+'">⏰ Follow-ups due <b>'+todayCounts.followup+'</b></button>'+
      '<button type="button" class="chip" data-s="today-saved" aria-pressed="'+(filter==='today-saved')+'">🔖 Saved, not applied <b>'+todayCounts.saved+'</b></button>'+
      '<button type="button" class="chip" data-s="today-applied-week" aria-pressed="'+(filter==='today-applied-week')+'">📨 Applied this week <b>'+todayCounts.applied+'</b></button>';
    const count=s=>s==='followup'?list.filter(([,j])=>due(j)).length:list.filter(([,j])=>j.status===s).length
    document.getElementById('summary').innerHTML=
      '<button type="button" class="chip" data-s="all" aria-pressed="'+(filter==='all')+'">All <b>'+list.length+'</b></button>'+
      '<button type="button" class="chip" data-s="followup" aria-pressed="'+(filter==='followup')+'">⏰ Follow-up due <b>'+count('followup')+'</b></button>'+
      STATUSES.map(s=>'<button type="button" class="chip" data-s="'+esc(s)+'" aria-pressed="'+(filter===s)+'">'+esc(s)+' <b>'+count(s)+'</b></button>').join('')
    const shown=list.filter(([,j])=>filter==='all'||(filter==='followup'||filter==='today-followup'?due(j):filter==='today-saved'?savedNotApplied(j):filter==='today-applied-week'?appliedThisWeek(j):j.status===filter))
    document.getElementById('rows').innerHTML=shown.length?shown.map(([id,j])=>{
      const follow=due(j)?'<span class="low">'+dateLabel(j.followUp)+' · due</span>':dateLabel(j.followUp)
      return '<tr><td>'+(j.url&&/^https?:\/\//i.test(j.url)?'<a href="'+esc(j.url)+'" target="_blank" rel="noopener noreferrer">'+esc(j.company)+' ↗</a>':esc(j.company))+'</td>'+
        '<td>'+esc(j.role)+'</td><td>'+(JOB_WHERE[j.where]||'')+'</td><td>'+esc(j.found)+'</td>'+
        '<td>'+speed(j)+'</td><td>'+(Array.isArray(j.checks)?j.checks.length:0)+'/6</td><td>'+follow+'</td>'+
        '<td><details class="app-details"><summary>Details</summary>'+detailRows(j)+'</details></td>'+
        '<td><select data-id="'+esc(id)+'" aria-label="Status of '+esc(j.company)+'">'+STATUSES.map(s=>'<option'+(s===j.status?' selected':'')+'>'+esc(s)+'</option>').join('')+'</select><button type="button" class="btn quiet" data-edit="'+esc(id)+'">Edit</button>'+(TERMINAL.includes(j.status)?'':JobReferral.button('data-id="'+esc(id)+'"'))+'</td>'+
        '<td><button type="button" class="btn quiet" data-del="'+esc(id)+'" aria-label="Delete '+esc(j.company)+'">✕</button></td></tr>'
    }).join(''):'<tr><td colspan="10" class="note">No matching applications. Save a role from the feed or add one above.</td></tr>'
  }
  function add(fields){
    const all=load(),id='j'+Date.now().toString(36)+Math.random().toString(36).slice(2,6),now=new Date().toISOString()
    all[id]=Object.assign({added:now,history:[{status:fields.status,at:now}]},fields)
    save(all);return id
  }
  function resetForm(){
    editingId=null
    document.getElementById('add').reset()
    document.getElementById('f-status').value=STATUSES[0]
    document.querySelectorAll('#f-checks input').forEach(c=>{c.checked=false})
    document.getElementById('add-submit').textContent='Add job'
    document.getElementById('cancel-edit').hidden=true
    document.querySelector('#add .more-fields').open=false
  }
  function edit(id){
    const job=load()[id];if(!job)return
    editingId=id
    const values={company:job.company,role:job.role,url:job.url,status:job.status,where:job.where,found:job.found,posted:job.posted,applied:job.applied,followUp:job.followUp,nextAction:job.nextAction,recruiter:job.recruiter,salary:job.salary,resume:job.resume,resumeLink:job.resumeLink,rounds:job.rounds,notes:job.notes}
    for(const [key,value] of Object.entries(values)){
      const field=document.getElementById('f-'+({followUp:'follow-up',nextAction:'next-action',resumeLink:'resume-link'}[key]||key))
      if(field)field.value=value||''
    }
    document.querySelectorAll('#f-checks input').forEach(c=>{c.checked=(job.checks||[]).includes(Number(c.value))})
    document.getElementById('add-submit').textContent='Save changes'
    document.getElementById('cancel-edit').hidden=false
    document.querySelector('#add .more-fields').open=true
    document.getElementById('add').scrollIntoView({behavior:'smooth',block:'start'})
  }
  document.getElementById('f-status').innerHTML=STATUSES.map(s=>'<option>'+esc(s)+'</option>').join('')
  document.getElementById('f-status').value=STATUSES[0]
  document.getElementById('f-checks').insertAdjacentHTML('beforeend',CHECKS.map((c,i)=>'<label><input type="checkbox" value="'+i+'"> '+esc(c)+'</label>').join(''))
  document.getElementById('sources').innerHTML=JOB_SOURCES.map(s=>'<option value="'+esc(s.n)+'"></option>').join('')
  document.getElementById('add').addEventListener('submit',e=>{
    e.preventDefault()
    const v=id=>document.getElementById(id).value.trim()
    const status=v('f-status'),applied=v('f-applied')||(status==='📨 Applied'?LocalDate.key():'');
    const fields={company:v('f-company'),role:v('f-role'),url:v('f-url'),where:v('f-where'),found:v('f-found'),posted:v('f-posted'),applied,status,followUp:v('f-follow-up'),nextAction:v('f-next-action'),recruiter:v('f-recruiter'),salary:v('f-salary'),resume:v('f-resume'),resumeLink:v('f-resume-link'),rounds:v('f-rounds'),notes:v('f-notes'),checks:[...document.querySelectorAll('#f-checks input:checked')].map(c=>Number(c.value))}
    const all=load()
    if(editingId&&all[editingId]){
      const existing=all[editingId],now=new Date().toISOString()
      const history=Array.isArray(existing.history)?existing.history.slice():[]
      if(existing.status!==fields.status){
        if(!history.length&&existing.status)history.push({status:existing.status,at:existing.added||now})
        history.push({status:fields.status,at:now})
      }
      all[editingId]=Object.assign({},existing,fields,{history,updated:now})
      save(all)
    }else add(fields)
    resetForm();render();document.getElementById('f-company').focus()
  })
  document.getElementById('rows').addEventListener('change',e=>{
    const sel=e.target.closest('select[data-id]');if(!sel)return
    const all=load(),job=all[sel.dataset.id]
    if(job&&job.status!==sel.value){
      const now=new Date().toISOString()
      const previousStatus=job.status
      job.status=sel.value
      if(!Array.isArray(job.history))job.history=[]
      if(!job.history.length&&previousStatus)job.history.push({status:previousStatus,at:job.added||now})
      job.history.push({status:sel.value,at:now})
      job.updated=now
      if(sel.value==='📨 Applied'&&!job.applied)job.applied=LocalDate.key()
      save(all)
    }
    render()
  })
  document.getElementById('rows').addEventListener('click',e=>{
    const refer=e.target.closest('button.refer-job')
    if(refer){const j=load()[refer.dataset.id];if(j){JobReferral.ask({company:j.company,role:j.role,url:j.url},refer.dataset.id);render()}return}
    const editButton=e.target.closest('button[data-edit]');if(editButton){edit(editButton.dataset.edit);return}
    const b=e.target.closest('button[data-del]');if(!b)return
    if(!b.dataset.armed){b.dataset.armed='1';b.textContent='Delete?';return}
    const all=load();delete all[b.dataset.del];save(all);render()
  })
  document.getElementById('cancel-edit').addEventListener('click',resetForm)
  document.getElementById('summary').addEventListener('click',e=>{const b=e.target.closest('button[data-s]');if(!b)return;filter=b.dataset.s;render()})
  document.getElementById('today-actions').addEventListener('click',e=>{const b=e.target.closest('button[data-s]');if(!b)return;filter=b.dataset.s;render()})
  window.addEventListener('storage',e=>{if(e.key===KEY)render()})
  render()
  window.__apps={KEY,STATUSES,load,add,edit,render,daysToApply}
})()
