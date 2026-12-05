# Funding-to-Hiring Discovery Pipeline

Research and repository audit: 5 December 2026

## Goal

Turn reliable startup funding announcements into useful engineering job leads, without treating a funding headline as proof that a company is hiring or that a role is open to candidates in India.

The pipeline has two separate signals:

1. **Funding signal:** a credible publisher reports a recent startup funding event.
2. **Hiring signal:** the company's official careers page or public ATS board confirms a live role.

Only the second signal may enter the automated Jobs feed.

## Automation note (5 December 2026)

The `verify-candidate-boards` workflow now also runs on a six-hour schedule, and its PR step no longer fails the run when GitHub refuses Actions-originated pull request creation (the repository-level "Allow GitHub Actions to create and approve pull requests" gate). The verification report is still committed to a fresh branch and pushed; if PR creation is refused, the branch just needs a manual PR. A `GH_PAT` repository secret (classic PAT with repo scope) makes the `GITHUB_TOKEN` substitution `${{ secrets.GH_PAT || github.token }}` open PRs automatically.

Same-day watchlist and feed fixes: ten AI-company boards pointed at dead ATS tokens (all HTTP 404) were corrected to their live boards — OpenAI and Cohere/Perplexity/Fireworks/Modal/Pinecone/Runway on Ashby, Scale AI and Inflection AI on Greenhouse — and DeepMind, Hugging Face and Replicate were retired from the watchlist until a supported ATS board is re-verified (they have no public Greenhouse/Lever/Ashby board). Thirty-nine further candidate boards that returned HTTP 200 with India-target roles (Backblaze, Samsara, ClickHouse, DoorDash India, …) were added the same way `verify-boards` adds them, taking the watchlist from 93 to 129 companies, all responding at the last check. The feed cap now reserves 100 of its 500 slots for worldwide leads so India roles alone cannot empty the verify bucket, and the YourStory funding feed is read at `https://yourstory.com/feed` (the trailing-slash URL returns a 403 bot wall).

## Phase 1 — Source research and validation

The selected five publishers balance global coverage with India-specific depth. This is a practical shortlist for the Tracker's India-first job search, not a claim that these are the only reputable publishers.

| Publisher | Coverage | Feed / discovery page | Why it is included |
| --- | --- | --- | --- |
| TechCrunch | Global technology startups | https://techcrunch.com/feed/ | Dedicated funding coverage across technology sectors; RSS use requires attribution and a link to the original article. |
| Crunchbase News | Global private markets and startups | https://news.crunchbase.com/feed/ | Data-driven private-market and startup reporting; public RSS feed is actively monitored. |
| Inc42 | India | https://inc42.com/feed/ | Indian startup ecosystem coverage and recurring Funding Galore weekly funding roundups. |
| YourStory | India | https://yourstory.com/feed/ | Dedicated Funding category with individual round announcements and weekly funding roundups. |
| Entrackr | India | https://entrackr.com/rss | Indian startup funding reporting, including weekly, monthly and quarterly funding reports. |

Validation references:
- TechCrunch describes its funding section: https://techcrunch.com/tag/funding/
- TechCrunch RSS terms: https://techcrunch.com/rss-terms-of-use/
- Crunchbase News RSS monitoring: https://feeder.co/discover/96ac091651/news-crunchbase-com
- Inc42 Funding Galore: https://inc42.com/tag/funding-galore/
- Inc42 RSS monitoring: https://feeder.co/discover/4ba8bfd1b2/inc42-com
- YourStory Funding category: https://yourstory.com/category/funding
- YourStory RSS monitoring: https://feeder.co/discover/73ac1b4697/yourstory-com
- Entrackr funding tag: https://entrackr.com/tags/funding
- Entrackr RSS endpoint check: https://checkrss.com/entrackr-rss-feed/

The feeds are publisher-wide feeds rather than funding-only feeds. Tracker therefore applies a funding-keyword filter and keeps the original article URL and publisher attribution. A feed match is a candidate, not a verified funding round.

Useful reference products (not primary publishers): https://signedandwired.com/ and https://workinsiders.com/funding/. Both illustrate the value of combining recent funding with a live check of the company's own job board.

## Phase 2 — Existing Tracker pipeline audit

### Funding discovery before this change

- `scripts/fetch-funding-leads.js` read only TechCrunch's general RSS feed.
- It filtered title and description text, retained the last 60 days and capped output at 100 headlines.
- `.github/workflows/funding-discovery.yml` ran weekly.
- `jobs/funding-leads.json` was empty at the time of the audit (`leads: []`).
- The UI displayed article headlines and summaries, but did not show publisher health.
- The stored record did not identify a company, funding amount, round type, investors, location or official careers page. Those details must not be guessed from a headline.

### Existing hiring pipeline

- `jobs/watchlist.json` contained 93 employer/ATS entries at audit time: 55 Greenhouse, 13 Lever and 25 Ashby.
- `scripts/fetch-jobs.js` reads jobs from those employers' public ATS endpoints and applies the existing engineering-role and location filters.
- `.github/workflows/jobs-feed.yml` refreshes the job feed every three hours.
- The Jobs feed is separate from funding discovery. A funding article does not currently add a company to the ATS watchlist or create a job listing.
- The company directory merges the curated company directory with the ATS watchlist, but funding headlines are still a separate discovery-only section.

### Main gaps

1. Funding coverage was limited to one publisher and one broad feed.
2. The scheduled refresh was weekly, so new signals could wait several days.
3. A single source failure failed the whole funding job.
4. The UI did not tell users which publishers responded successfully.
5. The funding and hiring pipelines were not connected by an explicit verification workflow.
6. There was no safe basis to auto-add a company: a news article alone does not establish the company's official domain, careers page, ATS provider, ATS board ID, open roles or India eligibility.

## Phase 3 — Improvements and operating model

Implemented in this change:

- Expand discovery to the five publishers above.
- Run funding discovery daily.
- Filter recent funding signals against each publisher's own article domain.
- Deduplicate URLs, including common tracking parameters.
- Retain recent last-known signals from a failed publisher for one refresh only, clearly marked stale.
- Keep the funding pipeline resilient when one publisher is unavailable; fail only when every publisher is unavailable.
- Display per-publisher health, match counts, last refresh time and stale-signal labels in the company directory.
- Add regression tests for all five sources, source-domain validation, date filtering, URL deduplication and one-cycle stale retention.

### Required verification before a funded company enters the Jobs feed

1. Read the article and confirm the company actually raised a funding round (not a VC fundraise, acquisition, debt headline or speculation).
2. Identify the company's official website from reliable evidence.
3. Find the official careers page from that website.
4. Confirm the actual public ATS provider and board identifier; test its endpoint.
5. Confirm at least one currently open target engineering role.
6. Check each role's location and eligible countries. Do not infer India eligibility from a global/remote label.
7. Only then add the verified company to `jobs/watchlist.json`. The normal ATS feed will pick up its open roles on the next refresh.

### Guardrails

- Never auto-create a job from a funding article.
- Never guess company names, career URLs, ATS tenants or India eligibility.
- Keep the existing role filters and India-first ordering unchanged.
- A funded company with no public engineering vacancies remains a funding signal, not a job lead.
- Keep source attribution and link to the publisher's original article.
- Review and merge all repository changes through a feature-branch PR; never commit directly to `main`.

## Success criteria

- Five publishers are polled daily and their health is visible.
- A temporary source outage does not erase every other publisher's results.
- Funding headlines remain clearly separated from confirmed vacancies.
- A company only becomes a feed-connected employer after its official careers page and ATS board have been verified.
- The regular Jobs feed continues to contain only live postings from employer ATS endpoints and preserves its India-first eligibility rules.
