# Tracker

A static study hub for system design, DSA and interview prep. This glossary covers the
system design pipeline vocabulary; the pipeline itself is mapped in
[`docs/agents/sd-pipeline.md`](docs/agents/sd-pipeline.md).

## Language

**Extract**:
Stage 1: Claude in Chrome restates a HelloInterview lesson completely in markdown.
_Avoid_: scrape, copy, ingest

**Extraction**:
The stored extractor output for one lesson, in
`cacti23/sd-quiz-private/extractions/<lesson>.md`. It is the baseline for a **Note check**.
_Avoid_: notes, summary, scrape

**Build notes**:
Stage 2: the "Build system design notes" thread turns an **Extract** into a card on the
explanation page, in one PR per reading session.
_Avoid_: write notes, make notes

**Validate**:
Stage 3: check a built card against its **Extraction** and the live lesson before it is
read. Fix what is unambiguous; ask about the rest.
_Avoid_: proofread, review notes, sanity check

**Note check**:
The **Validate** pass. Two modes: `build` (new card vs extraction + live lesson) and
`audit` (existing card vs primary sources).
_Avoid_: fact check (that checks quiz answers), spell check

**Verdict**:
One of ✅ Verified, ❌ Correction required, 🟡 Context-dependent, ⚪ Not objectively
verifiable, ❓ Insufficient evidence. Each is also **Blocking** or **Advisory**.
_Avoid_: status, result, score

**Drill**:
⚡ mode: many small questions on facts and mechanics, in learning mode. Saves **Cards**.
_Avoid_: fast quiz, quick quiz

**Quiz**:
🧠 mode: fewer, deeper interview-style questions on trade-offs and follow-ups.
_Avoid_: normal quiz, deep quiz

**Save**:
Stage 6: the handoff that writes the questions asked in a **Drill** or **Quiz** into
**Cards**.
_Avoid_: sync, store

**Card**:
One saved question with its hidden answer, metadata and grade, stored in the private repo
at `cacti23/sd-quiz-private/drills/questions/<section>.md`. The dashboard reads **Cards**.
_Avoid_: question card, flashcard

**Private data**:
The personal question/answer/grade data: the **Cards**, the banks, the ledger, the learned
rows, the practice records (`sd-quiz-practice-v1`: IDs + grades only) and the note-check
reports. It lives in the private repo or in the signed-in user's gist; never in this repo.
_Avoid_: public data, synced data

**Bank row**:
One concept, fact or keep-warm item in `sd-drill-bank.md`, with a stable ID and a Due date.
**Drill** schedules **Bank rows**; the dashboard schedules **Cards**.
_Avoid_: drill card, item

**Schedule**:
The spaced-repetition rule that decides when an object is due. There are two: **Bank rows**
for concepts/facts, **Cards** for questions.
_Avoid_: revision, spacing

**Review**:
Stage 7: the 🔒 My questions dashboard, where saved **Cards** are filtered, practised and
self-graded.
_Avoid_: practice (that word means **Drill** here), revision

**Keep-warm**:
A **Bank row** that was right the first time; it returns after a long gap instead of entering
the learned archive.
_Avoid_: maintenance, refresher

**Redo**:
A **Card** or **Bank row** marked wrong (❌, ⚠️, 🔧 or ⏭️) and therefore due for another
attempt.
_Avoid_: retry, repeat

**Core**:
A **Card** marked as essential, so it stays in rotation for interview review.
_Avoid_: important, must-know
