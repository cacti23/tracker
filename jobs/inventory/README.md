# Company source inventory

This is the normalized working inventory from the user-provided list. Each row is `source-id<TAB>original URL`; source IDs are stable across all three files.

## Summary

- 329 URLs supplied; 329 exact unique URLs.
- 299 provisional entity groups inferred from URL host/path. This is **not** a verified count of unique employers: alias resolution and some ATS/LinkedIn records still need review.
- Provisional URL classification:
  - 208 employer-careers-looking pages
  - 57 ATS-hosted employer sources
  - 32 job boards / marketplaces
  - 7 VC / startup portfolio sources
  - 6 tools or resources
  - 15 needing manual classification
  - 4 unrelated links
- Repeated employer/source groupings include StackBlitz, Uber, Notion, Udemy, Airbnb, Slack, Sentry, Twilio, Patreon, Okta, Callstack, Datadog, MyJar, Wiz, Optimizely, LinkedIn Jobs, and others. Multiple URLs are retained rather than discarded.
- The four unrelated links are source IDs 005 (Netflix watch page), 253 (Zapier blog), 296 (LeetCode contest), and 326 (YouTube video). They are retained for auditability, not job discovery.

## Important confidence rules

- These are **URL-level classifications**, not proof that each page is currently live, official, or hiring.
- ATS host (Greenhouse, Lever, Ashby, Workable, Workday, etc.) identifies the recruiting platform, not necessarily the employer.
- LinkedIn and aggregator pages are secondary discovery sources; verify each vacancy on the employer's own career site.
- APAC, Global, Remote, or Worldwide does not automatically prove India eligibility. A role is eligible only when its official posting/country list explicitly includes India, or it has an India office location.
- Do not add all 329 links to the automated feed. Only add sources with a stable public jobs endpoint and useful role/location data.

## Phase 2 feed connection

The live feed watchlist now contains 19 employers and supports Greenhouse, Lever, Ashby and SmartRecruiters. Three India-relevant sources were added from this inventory: Mindtickle (Lever), Zscaler (Greenhouse) and Freshworks (SmartRecruiters). Freshworks' public postings API is documented at https://developers.smartrecruiters.com/docs/endpoints.

The feed defaults to jobs posted in the last 7 days, with 30-day and all-active views. The all-active view is deliberately separate from freshness: an older posting may still be open, but it is not necessarily new.

A generic `Global` or `APAC` location label is not treated as proof of India eligibility. Worldwide/anywhere wording alone is not enough: the feed includes such a role only when a verified employer-wide policy says it hires anywhere. India and India-city locations remain eligible.

## Phase 3 candidate matching

The live feed now keeps only target SWE role families: full-stack, backend, frontend and general software engineering. Staff, Principal, Lead, management, support, QA/testing, developer-relations, network/SRE/DevOps and other clearly non-target titles are excluded by default.

- Seniority is classified separately as SWE II, SWE III, Senior or Unspecified.
- The feed detects TypeScript, JavaScript, Node.js, React, REST APIs, microservices and MongoDB only when the published job description mentions them. Fit labels: Strong = 2+ skills mentioned; Good = 1; Good title match = target role family; Possible = generic SWE title.
- “Not mentioned” means absent from the available job text; it does **not** mean the employer requires the skill or that the candidate lacks it.
- If an ATS source does not provide a job description, skill fit is explicitly “not assessed”.
- Current committed snapshot (2026-12-01): 44 title-matched roles from 11 companies; 1 was posted in the last 7 days and 13 in the last 30 days. Three newly added sources are awaiting their first scheduled refresh.

## Candidate matching profile

Approximately 4.5 years; TypeScript / JavaScript, Node.js, React, REST APIs and microservices. Target roles: SWE II / SWE III / Senior Software Engineer, Full-stack, Backend, and relevant Frontend. Locations: India on-site/hybrid, remote India, and worldwide remote only when India eligibility is explicit.

## Priority review

See [priority-review.md](priority-review.md) for the first evidence-backed A/B/C employer shortlist. Only a small subset is ranked so far; the rest remains unranked until verified.

## Files

- `company-sources-01.tsv`: sources 001–110
- `company-sources-02.tsv`: sources 111–220
- `company-sources-03.tsv`: sources 221–329

Next, resolve provisional entities to canonical employers, verify official career URLs and India eligibility, then assign A/B/C employer priority. No A/B/C priority has been assigned yet because that requires role and location verification.
