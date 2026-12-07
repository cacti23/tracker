# 0001 — System design pipeline stages and vocabulary

Date: 2026-12-05

## Status

Accepted

## Context

The system design flow is spread across a Claude extraction thread, the "Build system
design notes" thread, two quiz modes in `sysdesign/system-design.html`, a private
question repo (`cacti23/sd-quiz-private`) and the 🔒 My questions dashboard. The same
words were used for different things ("practice" meant both drilling in a thread and
reviewing cards on the dashboard), and it was not written down which surface owns which
data.

## Decision

Use one vocabulary and one map:

- Stages: **Extract → Build notes → Drill (⚡) / Quiz (🧠) → Save → Review**.
- _(Update 2026-12-07: Quiz dropped; Drill is the only mode. See `docs/agents/sd-pipeline.md`.)_ **Drill** and **Quiz** are parallel modes; **Save** is the shared handoff.
- **Cards** are data in `drills/questions/*.md`; **Review** is the dashboard.
- **Bank rows** (concepts/facts in `sd-drill-bank.md`) and **Cards** keep separate
  schedules. The map states both.
- The map lives in `docs/agents/sd-pipeline.md`; vocabulary lives in `GLOSSARY.md`.

The map describes today's behaviour only. Changes go in its "Candidates (not built)"
section, not silently into the map.

## Consequences

- "Practice" is no longer used for the dashboard; **Drill** covers practising in a thread.
- Quiz currently writes `sd-question-bank.md`, not cards, so quiz questions do not reach
  the dashboard. This is documented as the top candidate, not hidden. _(Update,
  2026-12-05: quiz cards shipped; see `docs/agents/sd-pipeline.md`.)_
- Any change to a stage's input/output or storage must update the map and, if it changes
  meaning, the glossary.
