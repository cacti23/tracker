# Jobs pipeline

The path a job opening takes from a company's hiring system to an application in 📋 My applications.

This file maps **what exists today** (audited 2026-12-06). Proposed changes live under [Gaps](#gaps-and-candidates); open items there are not built.

🎯 **Target, never changes:** SDE2/SDE3 software roles (Google L3/L4 level) that are 🇮🇳 Remote India, 🏢 India on-site/hybrid, or 🌍 truly remote worldwide. Never US/EU/other-country-locked.

## The flow

```text
Discover companies → Verify board → Watchlist → Fetch (~every 2.5-3 h) → Feed → Today → Save → Apply → Follow up
   (Cline + AI Studio)   (API 200 +      (177)      (GitHub Action)    (≤1,000)  (daily 15 min)  (localStorage + gist)
                          India role)
```

Analogy 🎣: the **watchlist** is the list of ponds, the **fetcher** is the net you throw every 3 hours, the **filters** are the mesh size (only SDE2/SDE3 fish from Indian or global waters), and **Today** is the bucket you actually cook from each morning.

## Stages

| # | Stage | What happens | Input → output | Where it lives |
|---|---|---|---|---|
| 1 | **Discover** | Find new companies that hire engineers in India on Greenhouse, Lever, Ashby or SmartRecruiters. | AI Studio search → candidate rows | `.clinerules/workflows/find-companies.md` (Cline), `jobs/candidate-boards.json` |
| 2 | **Verify board** | Call the ATS public API; keep only HTTP 200 boards with at least one India target role. | Candidate → ADD/DROP | Cline step 3, or Actions → `verify-candidate-boards` (manual) → `jobs/verified-candidates.md` |
| 3 | **Watchlist** | Approved boards, one line each. | Verified rows → `{name, ats, token, verifiedOn}`, plus `country` for a big SmartRecruiters board read for one country only | `jobs/watchlist.json`, review log `jobs/watchlist-review.md` |
| 4 | **Fetch** | Read every watched board, normalise, filter by role, level and location, rank, cap. | Watchlist → `feed.json` + `feed.xml` (RSS) | `scripts/fetch-jobs.js`, `.github/workflows/jobs-feed.yml` |
| 5 | **Feed** | Browse all kept roles with where/role/freshness filters; 🆕 marks roles new since the last visit. | `feed.json` → table | `jobs/feed.html` + `feed.js` |
| 6 | **Today** | Daily start: new India roles (last 3 days), follow-ups due, saved-not-applied. | Feed + applications → 3 lists | `jobs/today.html` + `today.js` |
| 7 | **Save / Apply / Follow up** | ＋ Save copies a role into the tracker; status moves 🔖 Saved → applied → interview → offer/rejected. | Role → application record | `jobs/applications.html` + `applications.js`, key `jobs-applications-v1` (synced) |

Side pages (reference, not part of the daily loop): `jobs/jobs.html` (job sites by tier), `jobs/tools.html` (search builder, link checker, 📍 location reader), `jobs/companies.html` (company directory + 💰 funding signals), `jobs/apply.html` / `toolkit.html`, `jobs/inventory.html` (saved company URLs).

### Fetch filters (stage 4)

1. **Role** (`roleFit`): engineering titles only (Tech Lead and SDET count since 2026-12-17). Job words (manager, designer, analyst, PM, advocate, recruiter, intern...) are always dropped; area words (sales, marketing, finance, support...) only when the title isn't clearly a software engineer's ("Software Engineer, Finance Platform" stays). AI and mobile titles also need an engineering word.
2. **Level** (`levelFit`): Staff, Principal, Distinguished, Fellow, Architect, Head of, VP, new grad, graduate, apprentice, trainee are dropped. Senior, Lead, MTS and plain titles stay.
3. **Location** (`readLocation` in `jobs/tools.js`, about 40 Indian cities and states): India + remote → `in`; India place → `on`; another country/region named → dropped. Lever's country code `IN` and Ashby's address country India count as India too (only India is added, so a worldwide lead never turns country-locked). A title ending in " - City, Country" counts as the place (`placeInTitle`: one Speechify role per city, all "Remote"). A worldwide lead (`ww`) must name **no place at all**, only global words (Remote, Global, Worldwide, Anywhere, APAC) — `globalOnly`.
4. **Rank + cap**: India remote, then India office, then worldwide; newest first inside each; 1,000 max with up to 100 slots kept for worldwide leads (500 until 2026-12-17, when it cut 126 India roles).
5. **🚀 Y Combinator** (since 2026-12-23): besides the watchlist, each run reads YC's public job pages (India list, India and remote engineering lists, then up to 40 company pages from them; `fetchYC`). Only roles posted in the last 60 days are kept (`MAX_AGE_DAYS`), each under its own company, as "Acme (YC W24)". YC writes India as `IN`, and in "India / Remote (US)" the US remote part is dropped (`ycLocation`). Work at a Startup needs a login and is never read. a16z, Peak XV and Lightspeed (Consider boards: their terms rule out a second public board) and Accel (Getro API: robots.txt disallows bots) stay links on the Job sites page.
6. A transient ATS failure (timeout, 429, 5xx) keeps that company's last-known jobs for one cycle, marked ⚠.

### Schedules (GitHub free tier)

| Workflow | Trigger | Writes | Notes |
|---|---|---|---|
| `jobs-feed` | cron at :17 and :47 every hour, skipped while the feed is under 150 min old; also on a push that changes `jobs/watchlist.json` | commits `feed.json`/`feed.xml` to `main` (rebasing first) → Vercel redeploys; writes a board-health report to the run page (`scripts/feed-summary.js`) | With the old 3-hourly cron GitHub ran only ~1 refresh a day (11-16 Dec 2026), so it now knocks often and the freshness check keeps commits to ~1 per 2.5 h. |
| `verify-candidate-boards` | manual only | with **add** ticked, commits new verified boards + report to `main`; without it, log only | Was every 6 h until 2026-12-06; it opened a new PR each run with only timestamp changes. |
| `funding-discovery` | daily 05:23 UTC | commits `funding-leads.json` to `main` | Until 2026-12-06 it opened a review PR that was never merged, so the Companies page went stale. |

## Is it worth it? (2026-12-06 audit)

- ✅ **Fresh and alive:** 129 boards, ~1 failing; runs every 3-5 h; 112 of 500 roles posted in the last 7 days.
- ✅ **Real source:** roles come straight from employers' ATS, so no reposts or fake listings.
- ❌ **Worldwide bucket was noise:** all 100 shown 🌍 leads were country-locked ("San Francisco · Remote", "Remote - Colombia", "Spain (Remote)"). Fixed: `globalOnly`; 100 → 4 real global roles on the same data.
- ❌ **Level mismatch:** 142 of 500 roles were Staff/Principal/Architect-level, above the SDE2/SDE3 target. Fixed: `levelFit`. It also frees cap room: 733 India roles passed the old filters but only 400 fit under the cap.
- ❌ **Discovery has run dry:** the 537 candidate names produce 310 live boards and **0** new India-hiring boards not already watched. More guessing of tokens will not help; new companies need a new source (see Gaps).
- ⚠ **Unknown usage:** whether roles are saved and applied lives only in the browser, so the pipeline cannot see its own outcome.

## Gaps and candidates

| Gap | Status |
|---|---|
| 🌍 bucket full of US/EU-locked roles | ✅ fixed 2026-12-06 (`globalOnly`) |
| Staff+/new-grad roles in the feed | ✅ fixed 2026-12-06 (`levelFit`) |
| verify-boards PR every 6 h | ✅ fixed 2026-12-06 (manual only) |
| Funding signals stale unless the daily PR is merged | ✅ fixed 2026-12-06 (commits to main) |
| Discovery ran dry on the old 537 names | ✅ 2026-12-16: 217 new names checked, 26 boards with India target roles added (watchlist 129 → 155). 2026-12-17: 187 more names, 20 boards added (157 → 177) |
| Many big India employers use Workday/own sites (Razorpay, Swiggy, PhonePe, Flipkart…) and can't be watched | 🟡 2026-12-16: SmartRecruiters reader added (pages 100 at a time, up to 1,000 roles). Freshworks and Swiggy added. Zomato and the rest answered with no postings there. Workday still a candidate |
| 500-role cap cut the 126 oldest India roles (47 companies) on 2026-12-17; a cut role lost its firstSeen and came back as 🆕 | ✅ fixed 2026-12-17 (cap 1,000) |
| India given only in Lever's `country` or Ashby's address was read as a bare "Remote" | ✅ fixed 2026-12-17 |
| Cities like Coimbatore, Indore, Chandigarh, Trivandrum and state-only places ("Remote - Karnataka") were not read as India | ✅ fixed 2026-12-17 |
| No weekly outcome number (saved / applied / replies) | candidate: a small counter on Today from `jobs-applications-v1` |
| Startup boards (YC, a16z, Indian VCs) were links only | 🟡 2026-12-23: YC read into the feed (last 60 days). a16z, Peak XV, Lightspeed (Consider terms) and Accel (Getro robots.txt) left out; Blume and Nexus boards didn't answer |
| 9 jobs pages; the daily loop uses 3 (Today, Feed, Applications) | candidate: fold side pages behind one "Reference" link |

SmartRecruiters note: its API answers HTTP 200 even for a company that doesn't exist, with zero postings, so the verify step only adds a board when it shows an India target role. Run verify for one system with the `ats` input (for example `smartrecruiters`).
