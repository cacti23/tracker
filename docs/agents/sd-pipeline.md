# System design pipeline

The path a HelloInterview lesson takes from a page to notes, drill questions, saved cards, and review.

This file maps **what exists today**. Proposed changes live under [Candidates](#candidates-not-built); nothing there is built. Vocabulary is in [`GLOSSARY.md`](../../GLOSSARY.md).

## The flow

```text
Extract → Build notes → Verify (optional) → Validate → Drill (⚡) → Save → Review
```

- **Verify** asks any AI what the notes miss, so Adi adds nothing by hand; it is optional and its items go back to Build.
- **Validate** checks a built card before it is read; it is not a gate on the later stages.
- **Drill** is the only AI mode. The normal 🧠 Quiz was dropped on 2026-12-07 (Adi): the drill carries the learning, and revision happens in **Review** (🔒 My questions → ▶ Start test).
- **Drill** saves **Cards**, so it reaches **Review**.

## Stages

| # | Stage | What happens | Input → output | Where it lives |
|---|---|---|---|---|
| 1 | **Extract** | Claude in Chrome reads the lesson (side nav collapsed) and rewrites it sentence by sentence in its own words, nothing dropped (every paragraph, number, table, code block, callout, hover definition, diagram; top 20 comments), plus a marked ➕ Extra section for gaps. | Lesson page → extraction markdown | `extractions/<lesson>.md` (private) |
| 2 | **Build notes** | The "Build system design notes" thread turns the extraction into a card on the explanation page, in one PR per reading session. | Extraction → `system-design.html` card | `sysdesign/system-design.html` (public repo) |
| 2b | **Verify** | Any AI (Claude Code, ChatGPT, Gemini) compares the notes' plain text with the extraction and lists what is missing, wrong or weak, each with ready-to-paste wording. | Notes text + extraction → short gap list | `docs/agents/sd-verify-prompt.md` |
| 3 | **Validate** | Check the built card against the extraction and the live lesson; fix unambiguous issues and ask about the rest. | Card + extraction → verdict report | `cacti23/sd-quiz-private/notecheck/` |
| 4 | **Drill** | ⚡ mode: 40 Rapid facts + Recall / Connect / Chains; many small questions, learning mode. | Card/section → questions in the thread | Claude thread; prompt is `drillPrompt` |
| 5 | **Save** | The thread writes each question into a card: a new question adds one, a repeat updates the same one. | Questions → `drills/questions/<section>.md` | `cacti23/sd-quiz-private` |
| 6 | **Review** | Open 🔒 My questions, filter, press ▶ Practise, self-grade. Grades write back to the cards. | Cards → grades | `sysdesign/my-questions.html` + `my-questions.js` |

### Extract

- Prompt: [`sd-extract-prompt.md`](sd-extract-prompt.md) in this folder (v9, the one source; ask Claude to "give me the extract prompt" and it pastes from there). There is no 🔒 My prompts box any more.
- Single route: one Claude in Chrome pass on the live lesson page with that prompt (Opus, or Sonnet on medium or high effort; low effort skims). It collapses the side nav, takes one page-text read as a coverage baseline, then reads the comments, marks anything unreadable or locked honestly, and ends with a gaps report, a source-issues report and a COMPLETE/PARTIAL checklist. The PDF route and the separate comments prompt were retired on 2026-12-07.
- The output is pasted into the Build notes thread and stored in `cacti23/sd-quiz-private/extractions/<lesson>.md` for the note check.

### Build notes

- Prompt: `~/sd-pipeline-inputs/build-notes.md` (v6.2).
- One PR per reading session; share the preview link + a phone screenshot; merge only when you say so.
- **Feedback before merge**: once the card is drafted, run a feedback round — Adi names changes to the just-created note (cut / add / reword / move / drop); they go back into the same PR branch and the note goes live only when Adi says "merge" again after feedback is in. Feedback is collected before merge, never after. Checklist item added at the top of the pre-PR list.
- Checks: the prompt's pre-PR checklist, `node --test --test-concurrency=6 test/*.test.js`, `node scripts/csp-hashes.js` if an inline script changed, and the footer `vNNN` bump.
- Output: a card in `sysdesign/system-design.html`.

### Verify

- Prompt: [`sd-verify-prompt.md`](sd-verify-prompt.md) (v1; ask Claude to "give me the verify prompt" and it pastes from there).
- Run it in a fresh chat of any AI: paste the prompt, then the notes as plain text (`📄 NOTES` block from the ⚡ button) under `=== NOTES ===` and the extraction under `=== SOURCE ===`. Public lesson text only; never private repo content or personal data.
- Output is a capped list (about 25) of `MISSING` / `WRONG` / `WEAK` / `GAP` findings, each with the section it belongs to and wording in the notes' style. Facts from outside the source are marked `OUTSIDE [verify]`.
- Accepted items go into a fresh Build thread, which adds them to the card in the right section. It does not edit anything itself and is not a gate.
- Difference from Validate: Verify hunts for things to **add** and weak explanations; Validate checks the card is **faithful** and fact-checks claims.

### Validate

The notes counterpart to `factcheck/`. It answers "did the card faithfully carry the lesson?" and, for old notes, "is the lesson's claim true?"

- Two modes: **build** (new card vs stored extraction + the live lesson; fast) and **audit** (existing card vs primary sources such as RFCs and official docs; slow).
- Workflow, runner and report template: `cacti23/sd-quiz-private/notecheck/` (`WORKFLOW.md`, `RUNNER.md`, `report-template.md`).
- The runner is a Claude-in-Chrome prompt: it can open the lesson but does not edit the tracker repo. A fixer agent with both repos applies the report.
- Verdicts: ✅ Verified · ❌ Correction required · 🟡 Context-dependent · ⚪ Not objectively verifiable · ❓ Insufficient evidence. Severity is **Blocking** or **Advisory**.
- Auto-fix only when the source gives one unambiguous answer. If two readings are possible, or the fix would change the lesson's meaning, write `❓` and ask.
- Extractions: `cacti23/sd-quiz-private/extractions/<lesson>.md`. Reports: `notecheck/reports/<lesson>.md`. Status: `notecheck/STATUS.md`.
- Mechanical helper: `python3 scripts/notecheck.py --card <card-id> --extraction extractions/<lesson>.md` reports counts, missing numbers and provenance wording. Its output is evidence, not a verdict.
- A `build` fix lands on the open Build PR branch; an `audit` fix opens its own PR. The public repo gets only this map and the glossary terms, never extraction or report text.

### Drill

- Click ⚡ on a card or section; the page copies `drillPrompt` with the section name and link, plus the notes themselves as plain text (`📄 NOTES … 📄 END OF NOTES`). The thread reads that block, never the 1 MB page.
- The thread reads `sd-drill-bank.md` first: due rows, scoreboard, ledger.
- Saves: cards, `sd-drill-bank.md`, `drills/ledger.md`, `drills/learned.md`, the drill log, the scoreboard.
- Saves once per round (Rapid, Recall, Connect, each Chain) or on "stop"/"save", then runs `python3 scripts/tracker.py`, commits and pushes. Between saves the grades stay in the chat.

### Save

- 💾 The thread writes ONE results block (new questions + answers + grades + pile results) and runs `python3 scripts/save.py <block> --git` in `cacti23/sd-quiz-private`. The script validates the block, writes cards, Rapid rows, ledger, bank rows (streak/due maths), learned moves, scoreboard, drill log and index, runs `tracker.py`, then commits and pushes to `main`. Format: `scripts/SAVE-FORMAT.md` (private repo).
- One card per question. A new question adds a card; a repeat updates the same card; a reworded question is a new scenario and gets its own card.
- Card ID: `<SECTION>-Q###` (or `-R###` for Rapid rows).
- Card shape: metadata (date, `Drill N` (older cards may say `Quiz N`), round, concept ID, grade, times asked, last practised, redo/core), the question word for word, its options, and a hidden answer in `<details>`.
- Source of truth for questions: `drills/questions/*.md`.

### Review

- `sysdesign/my-questions.html` reads every card in `drills/questions/*.md` through the GitHub API.
- Shows all cards (668 at the time of writing), including unseen ready-made ones. "Already asked" is a filter, not the whole set.
- ▶ Practise picks due cards: misses first, then new.
- Grades: ✅ / ⚠️ / ❌. Writes grades back to the cards (one commit per file) and keeps `sd-quiz-practice-v1` locally.

## Sources of truth

| Thing | Source | Notes |
|---|---|---|
| Explanation page | `sysdesign/system-design.html` | Canonical notes; validate before reading (see **Validate**) |
| Lesson extraction | `cacti23/sd-quiz-private/extractions/<lesson>.md` | Stored extractor output; the note check's baseline |
| Note-check report | `cacti23/sd-quiz-private/notecheck/reports/<lesson>.md` | Verdicts, fixes and open questions |
| Question cards | `cacti23/sd-quiz-private/drills/questions/*.md` | One card per question; the dashboard reads these |
| Personal data | `cacti23/sd-quiz-private` | Questions, answers, grades, banks, ledger, learned; never public (see ADR 0003) |
| Drill schedule | `sd-drill-bank.md` + `drills/learned.md` | Concept/fact/keep-warm rows with Due dates |
| Old quiz notes | `sd-question-bank.md` | History only; no new rows (quiz dropped) |
| Generated index | `TRACKER.md` | `python3 scripts/tracker.py`; do not edit |
| Ledger | `drills/ledger.md` | One line per question asked |
| Practice grades | `sd-quiz-practice-v1` (localStorage) | IDs and grades only; synced by the hub |
| Prompts | `docs/agents/sd-extract-prompt.md` (extract), `docs/agents/sd-verify-prompt.md` (verify) + `~/sd-pipeline-inputs/` (local) | Private; not in the public repo |

## The two schedules

Two objects, two schedules. They can disagree; that is why the map names both.

| Object | Where | Miss | Right | Later |
|---|---|---|---|---|
| **Bank row** (concept/fact) | `sd-drill-bank.md` | Due today, streak 0/3 | 1st +3 days, 2nd +7 days, 3rd → learned | Learned checks at 16, 30, 90 days |
| **Keep-warm row** | `sd-drill-bank.md` | Back to a concept row | Right the first time → +14 days | — |
| **Card** (question) | `drills/questions/*.md` | +1 day (❌ / 🔧 / ⏭️) | ⚠️ +3 days; ✅ +7 days; ✅ 3+ times +14 days | — |

- The **Drill** thread schedules **Bank rows** (concepts and facts).
- The **dashboard** schedules **Cards** (questions).
- A card belongs to a concept (its `concept` field), but the two schedules are not linked today.

## Old quiz cards

Cards from the dropped quiz say `Quiz N · Quick N` or `Quiz N · Deep N` in their metadata. They stay as history and still show on the dashboard; the old `sd-question-bank.md` rows are kept, not migrated.

## Future direction

- Existing notes still need **audit** passes, weakest first. That is a backlog in `notecheck/STATUS.md`, not a gate on new builds.

## Candidates (not built)

Ordered by likely value, not committed work:

1. **Extract automation** — automate the HelloInterview extraction so the markdown lands in a file instead of being pasted.
2. **Schedule unification** — one scheduler, or an explicit link between a card's concept and its bank row.
3. **Swipe review** — a literal swipe mode on the dashboard (today it is a test mode).
4. **Prompt single source** — keep the gist and `~/sd-pipeline-inputs/` in sync from one versioned source.

## Jump to a stage

| I want to… | Go to |
|---|---|
| Read the notes | `/sysdesign/system-design.html` |
| Review saved questions | `/sysdesign/my-questions.html` |
| See every question's grade | `cacti23/sd-quiz-private/TRACKER.md` |
| Edit a card | `cacti23/sd-quiz-private/drills/questions/<section>.md` |
| See the drill schedule | `cacti23/sd-quiz-private/sd-drill-bank.md` |
| Find what the notes miss | `docs/agents/sd-verify-prompt.md` |
| Validate a new note | `cacti23/sd-quiz-private/notecheck/WORKFLOW.md` (build mode) |
| Audit an existing note | `cacti23/sd-quiz-private/notecheck/WORKFLOW.md` (audit mode) |
| See what still needs a check | `cacti23/sd-quiz-private/notecheck/STATUS.md` |
| Copy the drill prompt | the ⚡ button on a card, or `drillPrompt` in `system-design.html` |
| Read the prompt text | `docs/agents/sd-extract-prompt.md` (extract) or `~/sd-pipeline-inputs/` (local) |

## What this map is not

- It is not a spec for new behavior. Changes are in **Candidates**.
- It does not cover DSA/notebook practice (`js/notebook/*`).
- It does not copy private prompt text or question text into the public repo.
