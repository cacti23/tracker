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

const NOT_TARGET = /\b(manager|director|principal|staff|architect|sales|recruit(er|ing)|marketing|legal|counsel|finance|accountant|support|customer success|technical services|solutions engineer|developer relations|devrel|network engineer|site reliability|sre|devops|reliability engineer|program manager|project manager|qa|quality assurance|test engineer|junior|entry[- ]level|new grad|graduate|intern(ship)?)\b/i
function roleFit(title) {
  const t = String(title || '')
  if (NOT_TARGET.test(t)) return null
  if (/\b(full[ -]?stack)\b/i.test(t)) return { category: 'Full-stack', reason: 'Title explicitly matches full-stack engineering.' }
  if (/\b(back[ -]?end|backend)\b|\bnode(?:\.js)? (?:engineer|developer)\b|\btypescript developer\b/i.test(t)) return { category: 'Backend', reason: 'Title explicitly matches backend or Node.js/TypeScript engineering.' }
  if (/\b(front[ -]?end|frontend|react engineer)\b/i.test(t)) return { category: 'Frontend', reason: 'Title explicitly matches frontend/React engineering.' }
  if (/\b(product engineer)\b/i.test(t)) return { category: 'Product engineering', reason: 'Product engineering is adjacent to full-stack work; review the stack.' }
  if (/\b(platform engineer)\b/i.test(t)) return { category: 'Platform (adjacent)', reason: 'Platform engineering may fit backend experience; review infrastructure requirements.' }
  if (/\b(software development engineer|software engineer|software developer|sde\s*(?:[123]|i{1,3})?|swe\s*(?:[123]|i{1,3})?)\b/i.test(t)) return { category: 'Software engineering', reason: 'General software-engineering title; inspect the role description and level for fit.' }
  return null
}
const REMOTE_LEAD = /\b(remote|work from home|wfh|distributed|worldwide|world-wide|anywhere|apac|asia(?:-pacific)?)\b/i
const MAX_JOBS = 500

const API = {
  greenhouse: t => 'https://boards-api.greenhouse.io/v1/boards/' + encodeURIComponent(t) + '/jobs',
  lever: t => 'https://api.lever.co/v0/postings/' + encodeURIComponent(t) + '?mode=json',
  ashby: t => 'https://api.ashbyhq.com/posting-api/job-board/' + encodeURIComponent(t)
}

// Each system's job → { title, location, url, posted (ISO or '') }.
function normalize(ats, data) {
  // Some companies (Cloudflare) put only "Hybrid" in location.name and the city in a metadata field.
  if (ats === 'greenhouse') return (data && data.jobs || []).map(j => {
    const meta = (j.metadata || []).filter(m => /location/i.test(m.name || '') && m.value).map(m => [].concat(m.value).join(' · '))
    return { title: j.title, location: [(j.location && j.location.name) || ''].concat(meta).filter(Boolean).join(' · '), url: j.absolute_url, posted: j.first_published || j.updated_at || '' }
  })
  if (ats === 'lever') return (Array.isArray(data) ? data : []).map(j => {
    const c = j.categories || {}
    const locs = [c.location].concat(c.allLocations || []).filter(Boolean)
    return { title: j.text, location: [...new Set(locs)].join(' · ') + (j.workplaceType === 'remote' ? ' · Remote' : ''), url: j.hostedUrl, posted: j.createdAt ? new Date(j.createdAt).toISOString() : '' }
  })
  if (ats === 'ashby') return (data && data.jobs || []).filter(j => j.isListed !== false).map(j => {
    const locs = [j.location].concat((j.secondaryLocations || []).map(s => s.location)).filter(Boolean)
    return { title: j.title, location: locs.join(' · ') + (j.isRemote || j.workplaceType === 'Remote' ? ' · Remote' : ''), url: j.jobUrl, posted: j.publishedAt || '' }
  })
  throw new Error('unknown hiring system: ' + ats)
}

// Keep India-eligible roles in the main feed and ambiguous remote leads in a separate opt-in group.
function keep(job) {
  if (!job.title || !/^https:\/\//.test(job.url || '')) return null
  const fit = roleFit(job.title)
  if (!fit) return null
  const loc = readLocation(job.location)
  if (!loc || loc.verdict === 'no') return null
  if (loc.verdict === 'unclear' && !REMOTE_LEAD.test(job.location || '')) return null
  const where = loc.verdict === 'unclear' ? 'ww' : loc.verdict
  return Object.assign({}, job, { where, roleFit: fit.category, matchReason: fit.reason, locationEvidence: loc.why })
}

// firstSeen survives from the last feed, so "new" means new to us even when a system has no post date.
function build(companies, results, previous, now) {
  const seen = new Map(((previous && previous.jobs) || []).map(j => [j.url, j.firstSeen]))
  const jobs = []
  const jobUrls = new Set()
  const status = []
  companies.forEach((c, i) => {
    const r = results[i]
    if (r.error) { status.push({ company: c.name, ok: false, error: r.error }); return }
    const normalized = normalize(c.ats, r.data)
    const target = normalized.filter(j => roleFit(j.title))
    const notTarget = normalized.length - target.length
    const notIndia = target.filter(j => {
      const loc = readLocation(j.location)
      return !loc || loc.verdict === 'no' || (loc.verdict === 'unclear' && !REMOTE_LEAD.test(j.location || ''))
    }).length
    const kept = normalized.map(keep).filter(Boolean)
    const worldwide = kept.filter(j => j.where === 'ww').length
    status.push({ company: c.name, ok: true, total: normalized.length, kept: kept.length, notIndia, notTarget, worldwide })
    for (const j of kept) { if (jobUrls.has(j.url)) continue; jobUrls.add(j.url); jobs.push(Object.assign({ company: c.name }, j, { firstSeen: seen.get(j.url) || now })) }
  })
  const when = j => j.posted || j.firstSeen
  jobs.sort((a, b) => String(when(b)).localeCompare(String(when(a))))
  return { updated: now, jobs: jobs.slice(0, MAX_JOBS), sources: status }
}

function rss(feed, site) {
  const x = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&apos;' }[c]))
  const where = { ww: '🌍 Remote worldwide', in: '🇮🇳 Remote India', on: '🏢 India on-site' }
  return '<?xml version="1.0" encoding="UTF-8"?>\n<rss version="2.0"><channel>' +
    '<title>Interview Prep Hub: India-eligible jobs and worldwide leads to verify</title><link>' + x(site) + '</link>' +
    '<description>Engineering roles from company hiring systems: India-eligible openings plus worldwide remote leads that need country-eligibility checks.</description>' +
    '<lastBuildDate>' + new Date(feed.updated).toUTCString() + '</lastBuildDate>' +
    feed.jobs.slice(0, 100).map(j => '<item><title>' + x(j.company + ': ' + j.title + ' (' + where[j.where] + ')') + '</title>' +
      '<link>' + x(j.url) + '</link><guid isPermaLink="true">' + x(j.url) + '</guid>' +
      '<pubDate>' + new Date(j.posted || j.firstSeen).toUTCString() + '</pubDate><description>' + x(j.location) + '</description></item>').join('') +
    '</channel></rss>\n'
}

async function main() {
  const companies = JSON.parse(fs.readFileSync(path.join(ROOT, 'jobs', 'watchlist.json'), 'utf8'))
  const prevPath = path.join(ROOT, 'jobs', 'feed.json')
  let previous = null
  try { previous = JSON.parse(fs.readFileSync(prevPath, 'utf8')) } catch {}
  const results = await Promise.all(companies.map(async c => {
    try {
      const res = await fetch(API[c.ats](c.token), { headers: { 'User-Agent': 'interview-prep-hub-jobs-feed' }, signal: AbortSignal.timeout(20000) })
      if (!res.ok) return { error: 'HTTP ' + res.status }
      return { data: await res.json() }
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
  console.log(feed.jobs.length + ' jobs from ' + feed.sources.filter(s => s.ok).length + '/' + companies.length + ' companies; feed changed')
}

module.exports = { normalize, roleFit, keep, build, rss }
if (require.main === module) main().catch(e => { console.error(e); process.exit(1) })
