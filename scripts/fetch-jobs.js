#!/usr/bin/env node
// 📡 Jobs feed (Phase 3, Adi 2026-11-29): reads the open roles of the companies in
// jobs/watchlist.json straight from their hiring systems' public job APIs (Greenhouse, Lever,
// Ashby), keeps India-eligible target roles and separately marks remote worldwide leads for manual country verification (same rules as the
// 📍 Location reader), and writes jobs/feed.json plus jobs/feed.xml (RSS, for instant alerts in
// any feed reader). Run by .github/workflows/jobs-feed.yml every 3 hours; locally: node scripts/fetch-jobs.js
// The source is the employer's ATS; this removes board reposts. A job remains only while the ATS
// lists it. A saved location label is not a substitute for the role's actual country eligibility.
'use strict'
const fs = require('fs')
const path = require('path')

const ROOT = path.join(__dirname, '..')
global.window = global.window || {}
require(path.join(ROOT, 'jobs', 'tools.js'))
const { readLocation } = global.window.JobTools

// Two kinds of "not a target role" words (2026-12-16 audit):
// NOT_TARGET_ROLE names the job itself (a manager, a designer...): always out.
const NOT_TARGET_ROLE = /\b(manager|director|recruit(er|ing)|counsel|accountant|sales engineer|developer relations|devrel|advocate|program manager|project manager|pm|designer|analyst|strategist|specialist|technician|intern(ship)?)\b/i
// NOT_TARGET_AREA names a field of work. Out, unless the title is clearly a software engineer's
// ("Software Engineer, Finance Platform" is a SWE role on the finance team).
const NOT_TARGET_AREA = /\b(sales|marketing|legal|finance|support|customer success|technical services|hardware|mechanical|electrical|civil|manufacturing|facilities|data cent(?:er|re))\b/i
const SWE_TITLE = /\b(software|back[ -]?end|front[ -]?end|full[ -]?stack|sde|swe)\b/i
// AI and mobile words alone can name a designer or analyst; those branches also need an engineering word.
const ENGINEERING_WORD = /\b(engineer(ing)?|developer|scientist|researcher|programmer|sde|swe|mts)\b/i
function roleFit(title) {
  // "Member of Technical Staff" is an engineering title: hide the word "staff" before the exclusions run.
  const t = String(title || '').replace(/technical staff/ig, 'mts')
  // Keep adjacent engineering paths the user is open to, even when older filters
  // treated them as non-core roles. These remain visible for manual fit review.
  const adjacentEngineering = /\b(?:solutions?|customer|quality)(?: assurance)? engineer\b|\bqa engineer\b/i.test(t)
  if (NOT_TARGET_ROLE.test(t) && !adjacentEngineering) return null
  if (NOT_TARGET_AREA.test(t) && !adjacentEngineering && !SWE_TITLE.test(t)) return null
  if (/\bforward[ -]deployed\b/i.test(t)) return { category: 'Forward-deployed', reason: 'Forward-deployed engineering: customer-facing software role; review the scope.' }
  if (/\b(solutions?|customer) engineer\b/i.test(t)) return { category: 'Customer / Solutions engineering', reason: 'Customer-facing technical engineering role; review the software and implementation scope.' }
  if (/\b(?:qa|quality assurance|test automation|software test)\b.*\bengineer\b|\bquality engineer\b|\bsdet\b/i.test(t)) return { category: 'Quality engineering', reason: 'Quality or test engineering role; review the software automation scope.' }
  if (/\b(site reliability|sre|devops|network|cloud) (?:engineer|developer)\b/i.test(t)) return { category: 'Infra / Platform', reason: 'Infrastructure, SRE, DevOps or network engineering role.' }
  if (/\bfull[ -]?stack\b/i.test(t)) return { category: 'Full-stack', reason: 'Title explicitly matches full-stack engineering.' }
  if (/\b(ai|a\.i\.|ml|machine learning|llm|genai|generative ai|applied scientist|research engineer|deep learning|nlp|computer vision)\b/i.test(t) && ENGINEERING_WORD.test(t)) return { category: 'AI / ML', reason: 'AI/ML engineering title; check how much is research vs product code.' }
  if (/\bback[ -]?end\b|\bnode(?:\.js)? (?:engineer|developer)\b|\b(?:java|python|golang|go|ruby|rust|scala|kotlin|c\+\+|\.net|php) (?:engineer|developer)\b|\btypescript developer\b|\bdistributed systems\b/i.test(t)) return { category: 'Backend', reason: 'Title matches backend or language-specific server-side engineering.' }
  if (/\bfront[ -]?end\b|\breact(?:\.js)? (?:engineer|developer)\b|\bweb (?:engineer|developer)\b|\bui engineer\b/i.test(t)) return { category: 'Frontend', reason: 'Title matches frontend or web engineering.' }
  if (/\b(mobile|android|ios|flutter|react native)\b/i.test(t) && ENGINEERING_WORD.test(t)) return { category: 'Mobile', reason: 'Title matches mobile engineering.' }
  if (/\bdata (?:engineer|platform|infrastructure)\b/i.test(t)) return { category: 'Data', reason: 'Data engineering title; check the stack.' }
  if (/\b(platform|infrastructure|cloud|systems?) (?:engineer|developer)\b/i.test(t)) return { category: 'Infra / Platform', reason: 'Platform or infrastructure engineering; may fit backend experience.' }
  if (/\b(security|application security|appsec) (?:engineer|developer)\b/i.test(t)) return { category: 'Security', reason: 'Security engineering title; check the scope.' }
  if (/\bproduct engineer\b|\bfounding engineer\b/i.test(t)) return { category: 'Product engineering', reason: 'Product or founding engineering; review the stack.' }
  if (/\b(?:software|member of technical staff|mts)\b|\bsde\s*(?:[123]|i{1,3})?\b|\bswe\s*(?:[123]|i{1,3})?\b|\b(?:engineer|developer|programmer)\b|\btech(?:nical)? lead\b/i.test(t)) return { category: 'Software engineering', reason: 'General engineering title; inspect the role description and stack.' }
  return null
}
const REMOTE_LEAD = /\b(remote|work from home|wfh|distributed|worldwide|world-wide|anywhere|apac|asia(?:-pacific)?)\b/i
// A worldwide lead must name no place at all, only global words. "San Francisco · Remote",
// "Remote - Colombia" or "Spain (Remote)" are tied to that country, which Adi never wants
// (2026-12-06 audit: 1,213 of 1,213 kept worldwide leads, almost all US/EU-locked).
const GLOBAL_WORDS = /\b(?:remote|global(?:ly)?|worldwide|world-wide|anywhere|distributed|apac|asia(?:[- ]pacific)?|work from home|wfh|fully|first|only|in|the|world|location|flexible|hq)\b/gi
function globalOnly(location) {
  return !String(location || '').replace(GLOBAL_WORDS, ' ').replace(/[^a-z]+/gi, '')
}
// Target is SDE2/SDE3 (Google L3/L4). Staff and above, and intern/new-grad roles, are out of reach
// or below the bar, so they never reach the feed. "Lead" and "Senior" stay: in India they are often SDE3.
const OFF_LEVEL = /\b(staff|principal|distinguished|fellow|architect|head of|vice president|vp|new grad(?:uate)?|graduate|apprentice|trainee)\b/i
function levelFit(title) {
  return !OFF_LEVEL.test(String(title || '').replace(/technical staff/ig, 'mts'))
}
// 500 was too small: on 2026-12-17 626 roles passed every filter, so the 126 oldest India roles
// (Meesho, Zeta, Sarvam AI, PubMatic, Tekion and 42 more companies) never reached the feed, and a
// role that came back later lost its firstSeen and showed as new. 1,000 keeps them all with room to grow.
const MAX_JOBS = 1000
// Slots always held for worldwide leads, so the verify bucket is never starved by India roles.
const WW_SLOTS = 100

const API = {
  greenhouse: t => 'https://boards-api.greenhouse.io/v1/boards/' + encodeURIComponent(t) + '/jobs',
  lever: t => 'https://api.lever.co/v0/postings/' + encodeURIComponent(t) + '?mode=json',
  ashby: t => 'https://api.ashbyhq.com/posting-api/job-board/' + encodeURIComponent(t),
  // SmartRecruiters (Freshworks, Zomato) gives 100 postings a page; fetchBoard walks the pages.
  smartrecruiters: t => 'https://api.smartrecruiters.com/v1/companies/' + encodeURIComponent(t) + '/postings?limit=100'
}
const SR_MAX_PAGES = 10

// 🚀 YC startups (Adi, 2026-12-23: "add Y Combinator careers page ... till last 2 months").
// YC's public job pages (robots.txt allows /jobs and /companies/<slug>/jobs) carry their jobs as JSON in
// a data-page attribute. Signed-out pages show about 30 roles each, so the fetcher reads the India and
// remote engineering lists, then each company on them for its other roles. Work at a Startup needs a
// login and is never read. a16z, Peak XV and Lightspeed boards run on Consider, whose terms rule out a
// second public board, and Getro's API (Accel) disallows bots in robots.txt, so they stay links only.
const YC_ROOT = 'https://www.ycombinator.com'
const YC_LISTS = ['/jobs/location/india', '/jobs/role/software-engineer/india', '/jobs/role/software-engineer/remote']
const YC_MAX_COMPANIES = 40
const MAX_AGE_DAYS = 60
// Not a hiring system in watchlist.json: a board that lists many companies, read on every run.
const STARTUP_BOARDS = [{ name: 'Y Combinator', ats: 'yc', token: 'jobs' }]

// Every data-page JSON blob on a YC page that holds job postings.
function ycPostings(html) {
  const out = []
  for (const m of String(html || '').matchAll(/data-page="([^"]*)"/g)) {
    const text = m[1].replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&amp;/g, '&')
    try {
      const page = JSON.parse(text)
      if (page && page.props && Array.isArray(page.props.jobPostings)) out.push(...page.props.jobPostings)
    } catch {}
  }
  return out
}

// YC says "7 days", "about 2 months", "less than a minute". Day-rounded so the feed doesn't change every run.
const UNIT_DAYS = { minute: 0, hour: 0, day: 1, week: 7, month: 30, year: 365 }
function ycPosted(createdAt, now) {
  const m = /(\d+|an?|less than a)?\s*(minute|hour|day|week|month|year)s?/i.exec(String(createdAt || ''))
  if (!m) return ''
  const n = /^\d+$/.test(m[1] || '') ? Number(m[1]) : 1
  const day = new Date(now)
  day.setUTCHours(0, 0, 0, 0)
  return new Date(day.getTime() - n * UNIT_DAYS[m[2].toLowerCase()] * 86400000).toISOString()
}

// "India / Remote (US)" means an India office or a US remote seat: the India part is the one for Adi,
// so a Remote (other country) part is dropped once India is named. YC writes India as "IN".
function ycLocation(location) {
  const parts = String(location || '').split(/\s+\/\s+/).map(p => p.trim()).filter(Boolean)
    .map(p => p.replace(/^IN$/, 'India').replace(/^Remote \(IN\)$/, 'Remote India').replace(/, IN$/, ', India'))
  const india = parts.some(p => /\bIndia\b/.test(p))
  return parts.filter(p => !(india && /^Remote \((?!IN\))[A-Z]{2}\)$/.test(p))).join(' · ')
}

async function fetchYC(fetchImpl, init) {
  const get = async path => {
    // A fresh timeout per page: the shared one would run out partway through about 40 pages.
    const res = await fetchImpl(YC_ROOT + path, Object.assign({}, init, { signal: AbortSignal.timeout(20000) }))
    if (!res.ok) throw new Error('HTTP ' + res.status)
    return ycPostings(await res.text())
  }
  const postings = []
  for (const path of YC_LISTS) postings.push(...await get(path))
  if (!postings.length) return { error: 'no jobs on page' }
  const companies = [...new Set(postings.map(p => p.companyUrl).filter(u => /^\/companies\/[\w-]+$/.test(u || '')))]
  // One company page at a time: a polite crawl of about 40 pages per run.
  for (const url of companies.slice(0, YC_MAX_COMPANIES)) {
    try { postings.push(...await get(url + '/jobs')) } catch {}
  }
  return { data: { jobPostings: postings } }
}

// One company's raw board data. Greenhouse, Lever and Ashby send every job in one answer;
// SmartRecruiters pages, so its pages are joined into one { content: [...] }.
// country (SmartRecruiters only, from the watchlist): read only that country's postings. Global
// boards such as Bosch post thousands of roles, more than SR_MAX_PAGES pages, so India roles past
// the first 1,000 would be lost; with country "in" they all fit.
async function fetchBoard(fetchImpl, ats, token, init, country) {
  if (ats === 'yc') {
    try { return await fetchYC(fetchImpl, init) } catch (e) { if (/^HTTP /.test(e.message)) return { error: e.message }; throw e }
  }
  if (ats !== 'smartrecruiters') {
    const res = await fetchImpl(API[ats](token), init)
    if (!res.ok) return { error: 'HTTP ' + res.status }
    return { data: await res.json() }
  }
  const content = []
  for (let page = 0; page < SR_MAX_PAGES; page++) {
    const res = await fetchImpl(API.smartrecruiters(token) + (country ? '&country=' + encodeURIComponent(country) : '') + '&offset=' + page * 100, init)
    if (!res.ok) return { error: 'HTTP ' + res.status }
    const body = await res.json()
    const batch = (body && body.content) || []
    content.push(...batch)
    if (batch.length < 100 || content.length >= (body.totalFound || 0)) break
  }
  return { data: { content } }
}

// Each system's job → { title, location, url, posted (ISO or '') }. A board of many companies (YC) also
// gives each job its company, and `via` names the board so a failed run can keep its jobs.
function normalize(ats, data, now = new Date().toISOString()) {
  if (ats === 'yc') {
    const byUrl = new Map()
    const today = new Date(now)
    today.setUTCHours(0, 0, 0, 0)
    for (const p of (data && data.jobPostings) || []) {
      if (!p || !p.url || byUrl.has(p.url)) continue
      const posted = ycPosted(p.createdAt, now)
      // Adi asked for about the last 2 months; older YC posts are often filled but still listed.
      if (posted && today.getTime() - Date.parse(posted) > MAX_AGE_DAYS * 86400000) continue
      byUrl.set(p.url, {
        company: String(p.companyName || 'YC startup').trim() + (p.companyBatchName ? ' (YC ' + p.companyBatchName + ')' : ' (YC)'),
        via: 'Y Combinator',
        title: String(p.title || '').trim(),
        location: ycLocation(p.location),
        url: YC_ROOT + p.url,
        posted
      })
    }
    return [...byUrl.values()]
  }
  // Some companies (Cloudflare) put only "Hybrid" in location.name and the city in a metadata field.
  if (ats === 'greenhouse') return (data && data.jobs || []).map(j => {
    const meta = (j.metadata || []).filter(m => /location/i.test(m.name || '') && m.value).map(m => [].concat(m.value).join(' · '))
    return { title: j.title, location: [(j.location && j.location.name) || ''].concat(meta).filter(Boolean).join(' · '), url: j.absolute_url, posted: j.first_published || j.updated_at || '' }
  })
  if (ats === 'lever') return (Array.isArray(data) ? data : []).map(j => {
    const c = j.categories || {}
    const locs = [c.location].concat(c.allLocations || []).filter(Boolean)
    // A "Remote" role can name India only in Lever's country code ("IN"). Only India is added:
    // another code could turn a real worldwide lead into a country-locked one.
    if (/^in$/i.test(j.country || '')) locs.push('India')
    return { title: j.text, location: [...new Set(locs)].join(' · ') + (j.workplaceType === 'remote' ? ' · Remote' : ''), url: j.hostedUrl, posted: j.createdAt ? new Date(j.createdAt).toISOString() : '' }
  })
  if (ats === 'ashby') return (data && data.jobs || []).filter(j => j.isListed !== false).map(j => {
    const locs = [j.location].concat((j.secondaryLocations || []).map(s => s.location)).filter(Boolean)
    // Same for Ashby: "Remote" in location, India only in the structured address. India only, as above.
    const countries = [j.address].concat((j.secondaryLocations || []).map(s => s.address))
      .map(a => a && a.postalAddress && a.postalAddress.addressCountry)
    if (countries.some(c => /^(india|in|ind)$/i.test(String(c || '').trim()))) locs.push('India')
    return { title: j.title, location: locs.join(' · ') + (j.isRemote || j.workplaceType === 'Remote' ? ' · Remote' : ''), url: j.jobUrl, posted: j.publishedAt || '' }
  })
  if (ats === 'smartrecruiters') return (data && data.content || []).map(j => {
    const l = j.location || {}
    const country = String(l.country || '').toLowerCase() === 'in' ? 'India' : String(l.country || '').toUpperCase()
    const place = l.fullLocation || [l.city, l.region, country].filter(Boolean).join(', ')
    const company = j.company && j.company.identifier
    return {
      title: j.name,
      location: place + (l.remote ? ' · Remote' : ''),
      // The public job page; without the company id there is no safe link, so keep() drops the job.
      url: company && j.id ? 'https://jobs.smartrecruiters.com/' + encodeURIComponent(company) + '/' + encodeURIComponent(j.id) : '',
      posted: j.releasedDate || ''
    }
  })
  throw new Error('unknown hiring system: ' + ats)
}

// Some boards post one job per city and put the city in the title, with only "Remote" as the
// location ("Software Engineer, AI Data - Bangalore, India"). A last " - " part with a comma in it
// reads as "City, Country", so it joins the location. A suffix like "- Payments" has no comma.
function placeInTitle(title) {
  const parts = String(title || '').split(/\s+[-–—]\s+/)
  const last = parts.length > 1 ? parts[parts.length - 1] : ''
  return last.includes(',') ? last.trim() : ''
}
function placeOf(job) {
  const fromTitle = placeInTitle(job.title)
  return fromTitle ? fromTitle + ' · ' + (job.location || '') : (job.location || '')
}
// The location reader's verdict, or null when the role is not open to India.
function openToIndia(location) {
  const loc = readLocation(location)
  if (!loc || loc.verdict === 'no') return null
  if (loc.verdict === 'unclear' && (!REMOTE_LEAD.test(location || '') || !globalOnly(location))) return null
  return loc
}

// Keep India-eligible roles in the main feed and ambiguous remote leads in a separate opt-in group.
function keep(job) {
  if (!job.title || !/^https:\/\//.test(job.url || '')) return null
  const fit = roleFit(job.title)
  if (!fit || !levelFit(job.title)) return null
  const location = placeOf(job)
  const loc = openToIndia(location)
  if (!loc) return null
  const where = loc.verdict === 'unclear' ? 'ww' : loc.verdict
  return Object.assign({}, job, { location, where, roleFit: fit.category, matchReason: fit.reason, locationEvidence: loc.why })
}

// firstSeen survives from the last feed, so "new" means new to us even when a system has no post date.
function build(companies, results, previous, now) {
  const seen = new Map(((previous && previous.jobs) || []).map(j => [j.url, j.firstSeen]))
  const jobs = []
  const jobUrls = new Set()
  const status = []
  companies.forEach((c, i) => {
    const r = results[i]
    if (r.error) {
      // Keep last-known-good jobs for one cycle only when the ATS is temporarily unavailable.
      // A 404/410 or an already-stale record must not linger as an apparently open role.
      const transient = /^(timeout|network|HTTP (?:429|5\d\d))$/.test(r.error)
      let staleJobs = 0
      if (transient) {
        for (const old of ((previous && previous.jobs) || [])) {
          if ((old.via || old.company) !== c.name || !old.url || old.sourceStale || jobUrls.has(old.url)) continue
          jobUrls.add(old.url)
          jobs.push(Object.assign({}, old, { sourceStale: true, sourceError: r.error }))
          staleJobs++
        }
      }
      status.push({ company: c.name, ok: false, error: r.error, staleJobs })
      return
    }
    const normalized = normalize(c.ats, r.data, now)
    const roles = normalized.filter(j => roleFit(j.title))
    const target = roles.filter(j => levelFit(j.title))
    const notTarget = normalized.length - roles.length
    const notLevel = roles.length - target.length
    const notIndia = target.filter(j => !openToIndia(placeOf(j))).length
    const kept = normalized.map(keep).filter(Boolean)
    const worldwide = kept.filter(j => j.where === 'ww').length
    status.push({ company: c.name, ok: true, total: normalized.length, kept: kept.length, notIndia, notTarget, notLevel, worldwide })
    for (const j of kept) { if (jobUrls.has(j.url)) continue; jobUrls.add(j.url); jobs.push(Object.assign({ company: c.name }, j, { firstSeen: seen.get(j.url) || now })) }
  })
  const when = j => j.posted || j.firstSeen
  // Apply the capacity limit only after India-eligible roles have been ranked ahead of
  // worldwide leads. Otherwise newer worldwide jobs can crowd out relevant India openings.
  const priority = j => {
    // India-eligible remote first, then India office roles. Truly remote global
    // leads follow; region-only or vague locations stay last for manual review.
    if (j.where === 'in') return 0
    if (j.where === 'on') return 1
    if (j.where === 'ww' && /\b(remote|work from home|wfh|distributed|worldwide|world-wide|anywhere)\b/i.test(j.location || '')) return 2
    if (j.where === 'ww') return 3
    return 4
  }
  jobs.sort((a, b) =>
    priority(a) - priority(b) ||
    String(when(b)).localeCompare(String(when(a)))
  )
  // Reserve the last slots for worldwide leads: India roles alone can fill the cap,
  // which would silently empty the feed page's verify bucket.
  const india = jobs.filter(j => j.where !== 'ww')
  const worldwide = jobs.filter(j => j.where === 'ww')
  const keptIndia = india.slice(0, MAX_JOBS - Math.min(WW_SLOTS, worldwide.length))
  const keptWorldwide = worldwide.slice(0, MAX_JOBS - keptIndia.length)
  return { updated: now, jobs: keptIndia.concat(keptWorldwide), sources: status }
}

function rss(feed, site) {
  const x = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&apos;' }[c]))
  const where = { ww: '🌍 Remote worldwide', in: '🇮🇳 Remote India', on: '🏢 India on-site' }
  return `<?xml version="1.0" encoding="UTF-8"?>
<rss version="2.0"><channel>
<title>Interview Prep Hub: India-eligible jobs and worldwide leads to verify</title><link>${x(site)}</link>
<description>Engineering roles from company hiring systems: India-eligible openings plus worldwide remote leads that need country-eligibility checks.</description>
<lastBuildDate>${new Date(feed.updated).toUTCString()}</lastBuildDate>
${feed.jobs.slice(0, 100).map(j => '<item><title>' + x(j.company + ': ' + j.title + ' (' + where[j.where] + ')') + '</title>' +
  '<link>' + x(j.url) + '</link><guid isPermaLink="true">' + x(j.url) + '</guid>' +
  '<pubDate>' + new Date(j.posted || j.firstSeen).toUTCString() + '</pubDate><description>' + x(j.location) + '</description></item>').join('')}
</channel></rss>`
}

async function main() {
  const companies = JSON.parse(fs.readFileSync(path.join(ROOT, 'jobs', 'watchlist.json'), 'utf8')).concat(STARTUP_BOARDS)
  const prevPath = path.join(ROOT, 'jobs', 'feed.json')
  let previous = null
  try { previous = JSON.parse(fs.readFileSync(prevPath, 'utf8')) } catch {}
  const results = await Promise.all(companies.map(async c => {
    try {
      return await fetchBoard(fetch, c.ats, c.token, { headers: { 'User-Agent': 'interview-prep-hub-jobs-feed' }, signal: AbortSignal.timeout(20000) }, c.country)
    } catch (e) { return { error: e.name === 'TimeoutError' ? 'timeout' : 'network' } }
  }))
  const feed = build(companies, results, previous, new Date().toISOString())
  const changed = !previous || JSON.stringify(feed.jobs) !== JSON.stringify(previous.jobs || []) ||
    JSON.stringify(feed.sources) !== JSON.stringify(previous.sources || [])
  if (!changed) {
    console.log('No job or source-health changes; skipping feed.json/feed.xml writes.')
    return
  }
  // Refresh the check timestamp only when meaningful job or source-health data is written.
  fs.writeFileSync(prevPath, JSON.stringify(feed, null, 1) + '\n')
  fs.writeFileSync(path.join(ROOT, 'jobs', 'feed.xml'), rss(feed, 'https://tracker-roan-nine.vercel.app/'))
  const yc = feed.sources.find(s => s.company === 'Y Combinator')
  console.log(feed.jobs.length + ' jobs from ' + feed.sources.filter(s => s.ok).length + '/' + companies.length + ' sources; feed changed' +
    (yc ? '; Y Combinator ' + (yc.ok ? yc.kept + ' kept of ' + yc.total + ' recent' : yc.error) : ''))
}

module.exports = { MAX_JOBS, WW_SLOTS, MAX_AGE_DAYS, STARTUP_BOARDS, API, fetchBoard, normalize, ycPostings, ycPosted, ycLocation, roleFit, levelFit, globalOnly, keep, build, rss }
if (require.main === module) main().catch(e => { console.error(e); process.exit(1) })
