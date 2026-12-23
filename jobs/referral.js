// 🤝 Referral (Adi, 2026-12-23): one button per role. It opens a LinkedIn people search for engineers
// at that company in India and copies a short note with the job link. Adi picks who to message and
// sends it himself on LinkedIn; nothing here reads LinkedIn, it only builds a link. The click also
// records the ask in 'jobs-applications-v1', so Today can remind him to follow up after FOLLOW_DAYS.
// Shared by feed.js, today.js and applications.js (load it before them).
(function () {
  'use strict'
  const KEY = 'jobs-applications-v1'
  const STATUS = '🤝 Referral asked'
  const FOLLOW_DAYS = 3
  // LinkedIn's own id for India in its people search location filter.
  const INDIA_GEO = '102713980'

  function searchUrl(company) {
    const q = String(company || '').trim() + ' software engineer'
    return 'https://www.linkedin.com/search/results/people/?keywords=' + encodeURIComponent(q) +
      '&geoUrn=' + encodeURIComponent(JSON.stringify([INDIA_GEO])) + '&origin=FACETED_SEARCH'
  }
  // Short enough for a LinkedIn connection note (300 characters) with a normal job link.
  function note(job) {
    const role = String(job.role || job.title || 'open').trim()
    return 'Hi! I\'m applying for the ' + role + ' role at ' + String(job.company || '').trim() + ': ' + (job.url || '') +
      '\nWould you be open to referring me? I can send my resume and a short summary. Thank you!'
  }
  function addDays(day, n) { return LocalDate.key(LocalDate.addDays(new Date(day + 'T00:00:00'), n)) }
  // Marks one application as "referral asked" and returns its id. id: a known record (Applications
  // page); otherwise the record with the same job link, or a new one built from fields (feed, Today).
  // Only a 🔖 Saved role changes status: one already applied to keeps its status and just gets the
  // date. A follow-up already set within the next FOLLOW_DAYS days stays; anything else moves to
  // FOLLOW_DAYS from today.
  function record(all, id, fields, today, now) {
    if (!id || !all[id]) id = Object.keys(all).find(k => all[k] && fields.url && all[k].url === fields.url) || null
    const due = addDays(today, FOLLOW_DAYS)
    if (!id) {
      id = 'j' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6)
      all[id] = Object.assign({ added: now, savedOn: today, applied: '', checks: [] }, fields,
        { status: STATUS, referralAsked: today, followUp: due, history: [{ status: STATUS, at: now }] })
      return id
    }
    const job = all[id]
    if (job.status === '🔖 Saved' || !job.status) {
      if (!Array.isArray(job.history)) job.history = []
      if (!job.history.length && job.status) job.history.push({ status: job.status, at: job.added || now })
      job.status = STATUS
      job.history.push({ status: STATUS, at: now })
    }
    job.referralAsked = today
    if (!(job.followUp && job.followUp >= today && job.followUp <= due)) job.followUp = due
    job.updated = now
    return id
  }
  function load() { try { const x = JSON.parse(localStorage.getItem(KEY)); return x && typeof x === 'object' && !Array.isArray(x) ? x : {} } catch { return {} } }
  function store(all) { try { localStorage.setItem(KEY, JSON.stringify(all)) } catch { /* storage blocked */ } }

  // Shows the note in a small box at the bottom: "copied" when the clipboard took it, otherwise the
  // note itself, selected, so it can be copied by hand.
  function toast(text, copied) {
    let box = document.getElementById('referral-toast')
    if (!box) {
      box = document.createElement('div')
      box.id = 'referral-toast'
      box.className = 'referral-toast'
      box.setAttribute('role', 'status')
      document.body.appendChild(box)
    }
    box.textContent = ''
    const msg = document.createElement('p')
    msg.textContent = copied
      ? '🤝 LinkedIn opened in a new tab and the note is copied. Pick 2 or 3 people, paste it and send. Follow-up set for ' + FOLLOW_DAYS + ' days from today.'
      : '🤝 LinkedIn opened in a new tab. Copy this note, pick 2 or 3 people, paste it and send. Follow-up set for ' + FOLLOW_DAYS + ' days from today.'
    box.appendChild(msg)
    if (!copied) {
      const area = document.createElement('textarea')
      area.readOnly = true
      area.rows = 4
      area.value = text
      box.appendChild(area)
      area.focus()
      area.select()
    }
    const close = document.createElement('button')
    close.type = 'button'
    close.className = 'btn quiet'
    close.textContent = 'Close'
    close.addEventListener('click', () => box.remove())
    box.appendChild(close)
  }
  // The whole click: open the search (first, while the click still counts as the user's, so the
  // browser allows the new tab), copy the note, record the ask. Returns the record's id.
  function ask(fields, id) {
    window.open(searchUrl(fields.company), '_blank', 'noopener')
    const text = note(fields)
    const all = load()
    const saved = record(all, id, fields, LocalDate.key(), new Date().toISOString())
    store(all)
    const clip = navigator.clipboard && navigator.clipboard.writeText ? navigator.clipboard.writeText(text) : Promise.reject(new Error('no clipboard'))
    clip.then(() => toast(text, true), () => toast(text, false))
    return saved
  }
  function button(attrs) {
    return '<button type="button" class="btn quiet refer-job" ' + attrs + ' title="Open LinkedIn people search for this company and copy a referral note">🤝 Refer</button>'
  }

  window.JobReferral = { KEY, STATUS, FOLLOW_DAYS, searchUrl, note, record, ask, button, addDays }
})()
