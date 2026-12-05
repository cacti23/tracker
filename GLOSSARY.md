# Tracker

A static study hub for system design, DSA and interview prep. This glossary covers the
system design pipeline vocabulary; the pipeline itself is mapped in
[`docs/agents/sd-pipeline.md`](docs/agents/sd-pipeline.md).

## Language

**Extract**:
Stage 1: Claude in Chrome restates a HelloInterview lesson completely in markdown.
_Avoid_: scrape, copy, ingest

**Build notes**:
Stage 2: the "Build system design notes" thread turns an **Extract** into a card on the
explanation page, in one PR per reading session.
_Avoid_: write notes, make notes

**Drill**:
⚡ mode: many small questions on facts and mechanics, in learning mode. Saves **Cards**.
_Avoid_: fast quiz, quick quiz

**Quiz**:
🧠 mode: fewer, deeper interview-style questions on trade-offs and follow-ups.
_Avoid_: normal quiz, deep quiz

**Save**:
Stage 5: the handoff that writes the questions asked in a **Drill** or **Quiz** into
**Cards**.
_Avoid_: sync, store

**Card**:
One saved question with its hidden answer, metadata and grade, stored in
`drills/questions/<section>.md`. The dashboard reads **Cards**.
_Avoid_: question card, flashcard

**Bank row**:
One concept, fact or keep-warm item in `sd-drill-bank.md`, with a stable ID and a Due date.
**Drill** schedules **Bank rows**; the dashboard schedules **Cards**.
_Avoid_: drill card, item

**Schedule**:
The spaced-repetition rule that decides when an object is due. There are two: **Bank rows**
for concepts/facts, **Cards** for questions.
_Avoid_: revision, spacing

**Review**:
Stage 6: the 🔒 My questions dashboard, where saved **Cards** are filtered, practised and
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
