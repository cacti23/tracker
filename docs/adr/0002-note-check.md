# 0002 — Note-check stage for built system design notes

Date: 2026-12-05

## Status

Accepted

## Context

The explanation page (`sysdesign/system-design.html`) is the canonical note surface, but
nothing checked a built card against the lesson it came from. The extraction was pasted
into the Build thread and thrown away, so a later check had to re-read the page from
memory. `factcheck/` checks quiz **answers** against primary sources; it does not check
**notes**.

Mistakes found in the v706 pass (missing callouts, a wrong number, a dropped table row)
were cheap to fix but only found by rereading the whole card. Adi reads the notes before
any of that happens, so the check has to run before the Build PR is handed over.

## Decision

Add a **Validate** stage between **Build notes** and **Drill / Quiz**:

- Store the extractor output in `cacti23/sd-quiz-private/extractions/<lesson>.md`; never
  re-extract from memory.
- Two modes: `build` (new card vs extraction + live lesson; fast) and `audit` (existing
  card vs primary sources; slow). New builds use `build`; `audit` is a backlog, not a gate.
- Reuse the `factcheck/` verdicts: ✅ Verified, ❌ Correction required, 🟡
  Context-dependent, ⚪ Not objectively verifiable, ❓ Insufficient evidence. Add severity
  **Blocking** / **Advisory**.
- Auto-fix only when the source gives one unambiguous answer. If two readings are
  possible, or the fix would change the lesson's meaning, write `❓` and ask.
- Split the roles: a Claude-in-Chrome **runner** reads the live page and reports; a
  **fixer** agent with both repos applies fixes, writes the report and updates the PR.
- Fixes land on the open Build branch. A card already on `main` gets its own PR.
- Reports and status live in `cacti23/sd-quiz-private/notecheck/`. The public repo gets
  only the pipeline map, the glossary terms and this ADR — never extraction or report text.
- A mechanical helper, `scripts/notecheck.py`, reports counts, missing numbers and
  provenance wording. Its output is evidence, not a verdict.

## Consequences

- Stage numbers after Build shift by one: **Save** is now 6 and **Review** is 7. ADR 0001
  keeps its original numbering as history; this ADR records the shift.
- Every Build session now has a private extraction file and a report, even when the card
  is clean.
- The check is only as good as the extraction. If the extraction and the live page
  disagree, fix the extraction first and say so in the report.
- A lesson is complete only when every row has a verdict and no `❓` remains.
