# Find more companies for the Jobs feed

Accuracy comes first. A short list of companies that are checked and real is worth more than a long list. If you are unsure about anything, drop it and say why. Never invent a token, a URL or a job.

Ask me before each change to a file, before each commit and before opening the PR. Everything in this repo is public, so never put anything private in a file, a commit or a PR.

## Step 1: Build the skip list
1. Read `jobs/watchlist.json` and `jobs/candidate-boards.json`.
2. Read `jobs/watchlist-review.md` and `jobs/verified-candidates.md` (if present) for companies already rejected.
3. Make one comma-separated skip list of every token and company name from those files, tagged as: on the watchlist, queued as a candidate, or rejected (with the reason).
4. Show me the counts and the list.

## Step 2: Give me the AI Studio prompt
Print the prompt below as one block, with `<SKIP LIST>` replaced by the list from step 1. Tell me to:
- open aistudio.google.com, pick a Pro model, turn ON "Grounding with Google Search" and "URL context",
- paste the block as one message,
- paste the two tables it returns back into this chat.
Then stop and wait for me.

```
Task: find software-engineering employers that hire in India, whose job boards use Greenhouse, Lever or Ashby, to add to a job-watchlist. Use Google Search and open pages; do not guess.

SKIP LIST (already known, do not suggest again; match by company or token):
<SKIP LIST>

Find NEW companies that:
(a) are strong engineering employers (well funded or profitable, known product, good reputation),
(b) have software engineering roles in India (Bengaluru, Hyderabad, Pune, Mumbai, Delhi NCR, Chennai) or Remote India,
(c) post jobs on Greenhouse, Lever or Ashby.
Search ideas: "boards.greenhouse.io Bengaluru software engineer", "jobs.lever.co Bangalore software engineer", "jobs.ashbyhq.com India engineer", funded Indian startups, global product companies with India offices.

For each company, open its careers link and copy the exact board token from the URL (boards.greenhouse.io/<token>, jobs.lever.co/<token>, jobs.ashbyhq.com/<token>). Only list a company if you actually opened that page. Never invent a token. If you could not open it, write NOT OPENED.

TABLE 1 (30 rows max): Company | ATS | Token | URL you opened | India engineering role seen? (yes with city and job title / no / unsure)

TABLE 2 (20 rows max), strong India employers NOT on Greenhouse, Lever or Ashby: Company | Where it posts jobs | Careers URL you opened | Public JSON feed or API? (yes with URL / no / unsure) | India engineering roles seen?

Rules: no filler, no duplicates, mark anything unsure as "unsure". Table first, then one line of rejected companies and why.
```

## Step 3: Check every row yourself
When I paste the tables, do not trust them. For each Table 1 row:
1. Skip it if the token is already in the skip list.
2. Drop it if the token is NOT OPENED or the URL does not match the token.
3. Call the public API and record the HTTP status:
   - Greenhouse: `https://boards-api.greenhouse.io/v1/boards/<token>/jobs`
   - Lever: `https://api.lever.co/v0/postings/<token>?mode=json`
   - Ashby: `https://api.ashbyhq.com/posting-api/job-board/<token>`
   Drop it unless the status is 200. Do not try other tokens or other ATS types for it.
4. In the 200 response, find at least one real software-engineering job in India or Remote India. Record its title, location and URL. Drop the company if there is none. Do not count a role you only inferred.
5. Table 2 rows are for information only. Do not add them. Record the answers (own site, feed or API) for a later list.

## Step 4: Review table (I approve before anything changes)
Show me one table with every row and its outcome:
Company | ATS | Token | HTTP status | India role seen (title, city, URL) | Decision (ADD / DROP) | Reason

Add a line with the totals. Ask: "Which of these should I add?" and wait. I may remove rows. Never add a row I did not approve.

## Step 5: Make the change
After I approve:
1. Create a branch `jobs-add-companies-<date>`.
2. Add each approved row to `jobs/watchlist.json` as `{"name","ats","token","verifiedOn":"<today>"}`. Keep the file's 1-space indent and make sure no token is duplicated.
3. Append a dated section to `jobs/watchlist-review.md`: what you added with its India role count, and for every dropped row the exact reason (HTTP status, no India role, NOT OPENED, already known).
4. Bump the footer in `index.html` (`vNNN · Interview Prep Hub`) to the next number after the newest `vNNN` in `git log origin/main`.
5. Run `node --test --test-concurrency=6 test/*.test.js`. All tests must pass. Show me the result.
6. Show me the diff and ask before committing.

## Step 6: PR and merge
1. Open one PR against `main` with the review table in the description. Say what was NOT verified.
2. Ask me: "Merge it?" and only merge after I say yes.
3. After the merge, remind me: the board list is live for the next feed run. To refresh the feed now, run Actions, "jobs feed", Run workflow.

## Optional: more candidates, checked from GitHub's servers
If I want to test many names at once, add them to `jobs/candidate-boards.json` instead (`{"name","token"}` per line), open a PR for that, then remind me to run Actions, "verify boards", Run workflow with **add** ticked. It tests each name on all three systems and adds only HTTP 200 boards that have an India engineering role.
