# Jobs watchlist verification — 2026-12-02

The existing 39 watchlist endpoints returned HTTP 200 in the feed snapshot dated 2026-12-02. Their verifiedOn dates record successful public ATS checks, not a guarantee that each employer has an India opening. Only current target engineering roles explicitly classified as India on-site/hybrid or Remote India enter the main feed.

## Candidate companies not added
Rule: add only when a supported Greenhouse, Lever or Ashby API returns HTTP 200 and contains a current target engineering role explicitly located in India or Remote India. Careers pages, unsupported ATS systems, ambiguous worldwide roles and stale snapshots do not qualify.

- Postman — listings surfaced through Workday, not a verified supported ATS API.
- Razorpay — supported ATS response and current India engineering role not confirmed.
- Juspay — supported ATS response and current India engineering role not confirmed.
- PhonePe — current listings visible, but supported ATS API response not confirmed.
- Groww — supported ATS response and current India engineering role not confirmed.
- Swiggy — supported ATS response and current India engineering role not confirmed.
- Zepto — supported ATS response and current India engineering role not confirmed.
- Freshworks — supported ATS response and current India engineering role not confirmed.
- BrowserStack — supported ATS response and current India engineering role not confirmed.
- Rippling — supported ATS response and current India engineering role not confirmed.
- Notion — Ashby returned data, but the available snapshot was stale; current opening not established.
- Figma — supported ATS response and current India engineering role not confirmed.
- Ramp — supported ATS response and current India engineering role not confirmed.
- Vercel — current public openings reviewed did not show an India-eligible engineering role.
- Elastic — supported ATS response and current India engineering role not confirmed.
- Confluent — supported ATS response and current India engineering role not confirmed.
- Snowflake — supported ATS response and current India engineering role not confirmed.
- Airtable — supported ATS response and current India engineering role not confirmed.
- Canonical — supported ATS response and current India engineering role not confirmed.
- Navi — supported ATS response and current India engineering role not confirmed.
- Slice — supported ATS response and current India engineering role not confirmed.
- Atlassian — supported ATS response and current India engineering role not confirmed.
- Uber — supported ATS response and current India engineering role not confirmed.

## Job boards
Instahyre, Cutshort, Hirist, Wellfound, Naukri, Foundit, TopStartups, YC Work at a Startup (India view), and Hacker News Who's Hiring were already listed in jobs/sources.js. No duplicate entries were added.


## Additional India-focused company check — 2026-12-02

No new companies were added to `jobs/watchlist.json`. The rule remains strict: a company is eligible only after its own careers page identifies a supported ATS board, that board's public API returns HTTP 200, and the response contains a current target engineering role in India or Remote India.

### API check completed

- Razorpay — Greenhouse board token `razorpaysoftwareprivatelimited`; public API returned HTTP 200. The response contained India-based openings, but no current target software-engineering role matching this feed's role rules. **Not added: no India target engineering role.**

### Not added — ATS API status not established

The available network lookup could not establish the official supported ATS board token and a successful API response for each of the following. No company is being inferred from third-party job boards, and none was added:

- Zomato — ATS API HTTP status not established.
- Nykaa — ATS API HTTP status not established.
- Ola — ATS API HTTP status not established.
- Lenskart — ATS API HTTP status not established.
- Paytm — ATS API HTTP status not established for an engineering board; the discovered Lever board was Paytm Payments Services and its surfaced openings were sales roles.
- Cars24 — ATS API HTTP status not established.
- ShareChat — ATS API HTTP status not established.
- InMobi — ATS API HTTP status not established.
- Sprinklr — ATS API HTTP status not established.
- Chargebee — ATS API HTTP status not established.
- Zoho — skipped as requested unless its careers page exposes one of the supported ATS systems; supported ATS API status not established.
- Gupshup — ATS API HTTP status not established.
- Postman — ATS API HTTP status not established; previously surfaced careers listings used Workday, which is unsupported.
- Hasura — ATS API HTTP status not established.
- Atlan — ATS API HTTP status not established.
- Setu — ATS API HTTP status not established.
- Cashfree — ATS API HTTP status not established.
- Rapido — ATS API HTTP status not established.
- Dunzo — ATS API HTTP status not established.
- Licious — ATS API HTTP status not established.

### Earlier review candidates retained as not added

The earlier candidates remain unverified under the same API-plus-current-India-engineering-role rule: Razorpay (see completed check above), Juspay, PhonePe, Groww, Swiggy, Zepto, Freshworks, BrowserStack, Rippling, Notion, Figma, Ramp, Vercel, Elastic, Confluent, Snowflake, Airtable, Canonical, Navi, Slice, Atlassian, Uber, and the previously listed Postman. No unsupported or stale ATS token was added.

**Verification limitation:** this pass could not reliably retrieve and validate every candidate's official ATS API endpoint. The watchlist is intentionally unchanged rather than adding companies based on unverified assumptions. Re-run the candidate checks when direct endpoint access is available.

## Added 2026-12-02 (14 boards)
Each board's public ATS API returned HTTP 200. India engineering roles seen on the day: Glean (4), Definitive Healthcare India (3), Zimperium (1), Supa (1); the other boards were only partly read, so their India counts are unconfirmed. Boards with no India role simply add 0 jobs: the feed keeps only jobs that name India.
Greenhouse: Glean, Toast, Dialpad, OneTrust, Definitive Healthcare India. Lever: JumpCloud, Hevo Data, Acceldata, Zimperium. Ashby: Ema, Supa, AiPrise, Broccoli AI, Parspec.

## Additional company discovery — 2026-12-02

No entries were added to `jobs/watchlist.json`. Direct public ATS API requests could not be completed in this environment: the lookup service returned an inaccessible-endpoint error rather than an HTTP response. That is **not** evidence of HTTP 200, 404, or any other status, so no token can be marked verified. The watchlist remains unchanged rather than risking failing sources.

### New India-engineering leads not added

Search results surfaced India-based engineering openings for the following companies. Their public API HTTP status could not be established because direct endpoint requests were inaccessible; tokens inferred from job-listing URLs are not treated as verified career-site tokens:

- Doxel — Lever board candidate; India engineering roles surfaced. API HTTP status unavailable (endpoint inaccessible).
- Skillz — Greenhouse board candidate; Bengaluru engineering roles surfaced. API HTTP status unavailable (endpoint inaccessible).
- project44 — Greenhouse board candidate; Bengaluru engineering role surfaced. API HTTP status unavailable (endpoint inaccessible).
- Forward Networks — Greenhouse board candidate; Bengaluru engineering role surfaced. API HTTP status unavailable (endpoint inaccessible).
- Talkdesk — Greenhouse board candidate; Bengaluru engineering role surfaced. API HTTP status unavailable (endpoint inaccessible).
- Commure — Ashby board candidate; Bengaluru software engineering role surfaced. API HTTP status unavailable (endpoint inaccessible).
- Gainsight — Ashby board candidate; Bengaluru staff engineering role surfaced. API HTTP status unavailable (endpoint inaccessible).
- Altimate AI — Ashby board candidate; Bengaluru staff engineering role surfaced. API HTTP status unavailable (endpoint inaccessible).
- Saviynt — Lever board candidate; Bengaluru software engineering role surfaced. API HTTP status not checked because API access was unavailable after the initial endpoint probes.
- Kobie — Lever board candidate; Bengaluru senior software engineering role surfaced. API HTTP status not checked because API access was unavailable after the initial endpoint probes.
- Metropolis — Greenhouse board candidate; Bengaluru senior software engineering role surfaced. API HTTP status not checked because API access was unavailable after the initial endpoint probes.
- Ethos Life — Greenhouse listing candidate; Bengaluru senior software engineering role surfaced. Official board token and API HTTP status not established.

These are leads, not verified watchlist sources. The existing candidates and their prior reasons remain documented above. Re-run against each company's official careers link and supported public API when direct network access is available.

**Outcome:** 0 companies added; `jobs/watchlist.json` unchanged. Verification remains untested for these candidates; no HTTP status or India-role count is claimed.

## Added 2026-12-02 from the seed-list verify run (v689)

The manual "verify boards" run (GitHub Actions run 46858498656) tested 504 candidates on Greenhouse, Lever and Ashby. These 14 returned HTTP 200 and had at least one India target job: Axicorp (5), ChargePoint (6), Cowbell (1), DISCO (1), Graphcore (17), Gruve (3), iCapital (6), Mediabrands (2), Picarro (1), StarTree (2), Syndigo (3), Veeam (8), Xometry (3), Zocdoc (3). Full table: `jobs/verified-candidates.md` on branch verify-boards-46858498656. Counts are one run on 2026-12-02. Mediabrands is an advertising group, so its 2 roles may be marketing technology; the feed's role filter decides.

## AI Studio company list, checked 2026-12-03 (v695)

Google AI Studio proposed 30 Greenhouse/Lever/Ashby names. It could not open this site, so nothing was deduplicated and no token or India role was checked. Triage:
- Already in the watchlist (14, skipped): Databricks, GitLab, Okta, Twilio, Sumo Logic, Toast, Grafana Labs, Airbnb, Stripe, CRED, Meesho, Paytm, Hevo Data, Supabase.
- Already tested by the 2 Dec verify run and not added: Razorpay and Postman (HTTP 404 on all three ATS types), Groww, Figma and Canonical (HTTP 200 but 0 India target jobs).
- New and added to jobs/candidate-boards.json for the manual "verify boards" run (11): Samsara, Together AI (togetherai, together), DoorDash India (doordashindia, doordash), 6sense, Conviva, Palantir, Outreach, FloQast, Netomi, ClickHouse, Zapier. They are not on the watchlist yet. A token enters the watchlist only if the run returns HTTP 200 and at least 1 India target job. Wrong guesses such as doordashindia fail harmlessly.

Second AI Studio list (2026-12-03): 14 more names (Couchbase, Gen Digital, Hinge Health, Cyberhaven, Sauce Labs, Redwood Software, Plane, Wikimedia Foundation, Truveta, Speechify, Sardine, Diagrid, Granica, Commure) added to jobs/candidate-boards.json for the same verify run. The coordinator then supplied 16 more rows as text (Ethos Life to Outmarket AI), also added. Tokens come from AI Studio's board URLs and are unchecked until the run.

## Added 2026-12-17 from the pipeline review verify run

187 new names that hire engineers in India were added to jobs/candidate-boards.json, and the manual "verify boards" run (GitHub Actions run 50092103948, report only, on branch jobs-pipeline-review with its new location rules) checked all 861 unwatched candidates. These 20 returned HTTP 200 and at least 1 India target job, counted on the first page: Unacademy (1), Grab (3), Uber Freight (1), Instahyre (1), ixigo (4), Gainsight (1), Bloomreach (1), Zinier (7), IMC Trading (8), Squarepoint Capital (7), FamPay (2), Lendingkart (1), NielsenIQ (2), Bosch (3), TrueFoundry (1), Coupang (2), HighRadius (6), Truecaller (3), Smallest AI (2), CloudSEK (1). Unacademy, Grab, Uber Freight, Instahyre and ixigo had been checked before; they pass now with the SmartRecruiters reader and the wider city list. Grab, NielsenIQ and Bosch post far more than 1,000 roles worldwide, so their watchlist rows carry `"country": "in"` and the fetcher reads only their India postings. SmartRecruiters answers 200 for any name, so the boards with 1 role (Gainsight, Lendingkart, Instahyre, Unacademy) are worth a look on the next review.

**Outcome:** 20 companies added; watchlist 157 → 177.
