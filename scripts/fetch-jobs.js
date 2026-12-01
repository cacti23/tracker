#!/usr/bin/env node
// 📡 Jobs feed (Phase 3, Adi 2026-11-29): reads the open roles of the companies in
// jobs/watchlist.json straight from their hiring systems' public job APIs (Greenhouse, Lever,
// Ashby and SmartRecruiters), keeps engineering roles you can take from India (🌍 / 🇮🇳 / 🏢, same rules as the
// 📍 Location reader), and writes jobs/feed.json plus jobs/feed.xml (RSS, for instant alerts in
// any feed reader). Run by .github/workflows/jobs-feed.yml every 3 hours; locally: node scripts/fetch-jobs.js
// Every job comes from the company's own system. Duplicate URLs are collapsed; reposts with a new
// requisition URL can remain visible. Closed jobs drop out on the next run.
'use strict'
const fs = require('fs')
const path = require('path')

const ROOT = path.join(__dirname, '..')
global.window = global.window || {}
require(path.join(ROOT, 'jobs', 'tools.js'))
const { readLocation } = global.window.JobTools

const ENGINEERING = /\b(software|engineer(ing)?|developer|sde|swe|backend|back-end|frontend|front-end|full[- ]?stack|platform|infrastructure|sre|devops|reliability|mobile|android|ios)\b/i
const NOT_ENGINEERING = /\b(sales|account (executive|manager)|recruit(er|ing)|marketing|legal|counsel|finance|accountant|support specialist|customer success|intern(ship)?)\b/i
const MAX_JOBS = 500

const API = {
  greenhouse: t => 'https://boards-api.greenhouse.io/v1/boards/' + encodeURIComponent(t) + '/jobs',
  lever: t => 'https://api.lever.co/v0/postings/' + encodeURIComponent(t) + '?mode=json',
  ashby: t => 'https://api.ashbyhq.com/posting-api/job-board/' + encodeURIComponent(t),
  smartrecruiters: t => 'https://api.smartrecruiters.com/v1/companies/' + encodeURIComponent(t) + '/postings?limit=100&offset=0'
}

// Each system's job → { title, location, url, posted (ISO or '') }.
function normalize(ats, data, company) {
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
  if (ats === 'smartrecruiters') return (data && data.content || []).map(j => {
    const l = j.location || {}
    const country = l.country || (String(l.countryCode || '').toLowerCase() === 'in' ? 'India' : '')
    const location = [l.city, l.region, country].filter(Boolean).join(', ') + (l.remote ? ' · Remote' : '')
    const slug = String(j.name || '').toLowerCase().normalize('NFKD').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '')
    const url = j.applyUrl || j.postingUrl || j.jobAdUrl || ('https://jobs.smartrecruiters.com/' + encodeURIComponent(company || 'Freshworks') + '/' + encodeURIComponent(j.id) + '-' + slug)
    return { title: j.name, location, url, posted: j.releasedDate || j.postedDate || '' }
  })
  throw new Error('unknown hiring system: ' + ats)
}

// Keeps a job only when it is engineering and the location reader says you can take it from India.
function keep(job, company) {
  if (!job.title || !/^https:\/\//.test(job.url || '')) return null
  if (!ENGINEERING.test(job.title) || NOT_ENGINEERING.test(job.title)) return null
  let loc = readLocation(job.location)
  // Supabase's official careers policy explicitly allows work from anywhere in the world.
  // A bare Global/APAC label from any other employer is not enough to infer India eligibility.
  if (loc && loc.verdict === 'unclear' && company && company.remoteEligibility === 'worldwide' &&
      /\bremote\b/i.test(job.location || '') && /\bglobal(ly)?\b/i.test(job.location || '')) {
    loc = { verdict: 'ww' }
  }
  if (loc && loc.verdict === 'ww' && (!company || company.remoteEligibility !== 'worldwide')) return null
  if (!loc || !['ww', 'in', 'on'].includes(loc.verdict)) return null
  return Object.assign({}, job, { where: loc.verdict })
}

// firstSeen survives from the last feed, so "new" means new to us even when a system has no post date.
function build(companies, results, previous, now) {
  const seen = new Map(((previous && previous.jobs) || []).map(j => [j.url, j.firstSeen]))
  const byUrl = new Map()
  const status = []
  companies.forEach((c, i) => {
    const r = results[i]
    if (r.error) {
      const lastKnown = ((previous && previous.jobs) || []).filter(j => j.company === c.name)
      status.push({ company: c.name, ok: false, error: r.error, kept: lastKnown.length, stale: true })
      for (const j of lastKnown) byUrl.set(j.url, Object.assign({}, j, { stale: true }))
      return
    }
    const normalized = normalize(c.ats, r.data, c.token)
    const kept = normalized.map(j => keep(j, c)).filter(Boolean)
    status.push({ company: c.name, ok: true, total: normalized.length, kept: kept.length })
    for (const j of kept) {
      const firstSeen = seen.get(j.url) || now
      const old = byUrl.get(j.url)
      if (!old) byUrl.set(j.url, Object.assign({ company: c.name }, j, { firstSeen }))
      else if (String(j.posted || '') > String(old.posted || '')) {
        byUrl.set(j.url, Object.assign({ company: c.name }, j, { firstSeen: old.firstSeen }))
      }
    }
  })
  const jobs = [...byUrl.values()]
  const when = j => j.posted || j.firstSeen
  jobs.sort((a, b) => String(when(b)).localeCompare(String(when(a))))
  return { updated: now, jobs: jobs.slice(0, MAX_JOBS), sources: status }
}

function rss(feed, site) {
  const x = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&apos;' }[c]))
  const where = { ww: '🌍 Remote worldwide', in: '🇮🇳 Remote India', on: '🏢 India on-site' }
  return '<?xml version="1.0" encoding="UTF-8"?>\n<rss version="2.0"><channel>' +
    '<title>Interview Prep Hub: fresh jobs you can take from India</title><link>' + x(site) + '</link>' +
    '<description>Engineering roles straight from company hiring systems: remote worldwide, remote India, India on-site.</description>' +
    '<lastBuildDate>' + new Date(feed.updated).toUTCString() + '</lastBuildDate>' +
    feed.jobs.slice(0, 100).map(j => '<item><title>' + x((j.stale ? j.company + ' [last known] ' : j.company + ': ') + j.title + ' (' + where[j.where] + ')') + '</title>' +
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
  // Nothing changed but the clock: keep the old file, so the Action makes no empty commit.
  if (previous && JSON.stringify(previous.jobs) === JSON.stringify(feed.jobs)) { console.log('no change'); return }
  fs.writeFileSync(prevPath, JSON.stringify(feed, null, 1) + '\n')
  fs.writeFileSync(path.join(ROOT, 'jobs', 'feed.xml'), rss(feed, 'https://tracker-roan-nine.vercel.app/'))
  console.log(feed.jobs.length + ' jobs from ' + feed.sources.filter(s => s.ok).length + '/' + companies.length + ' companies')
}

module.exports = { normalize, keep, build, rss }
if (require.main === module) main().catch(e => { console.error(e); process.exit(1) })
