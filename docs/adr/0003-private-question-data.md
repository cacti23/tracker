# 0003 — Private question data stays out of the public repo

Date: 2026-12-05

## Status

Accepted

## Context

The tracker repo is public: GitHub visibility is per repo. Personal data exists: the saved
questions (text, options, answers), their grades (Grade, Times asked, Last practised,
redo/core marks), the drill/quiz banks, the ledger, the learned rows, the practice records
(`sd-quiz-practice-v1`: IDs + grades only) and the note-check extractions and reports.
Git keeps deleted files, so one accidental commit to the public repo is effectively
permanent.

## Decision

- The public repo (`cacti23/tracker`) holds code, lesson notes, prompts that contain no
  personal data, docs and tests.
- The private repo (`cacti23/sd-quiz-private`) holds the question cards
  (`drills/questions/*.md`), the banks, the ledger, the learned rows, the extractions and
  the note-check reports.
- The practice records stay in the signed-in user's gist (synced by the hub). They hold
  IDs + grades only, never question text.
- A leak test (`test/repo-boundary.test.js`) fails if a public file contains a real card
  ID, a real grade line or a real "First asked"/"Last practised" date.

## Considered Options

- Merge the repos: rejected. The public repo would leak personal data, and it would
  lose the public site.
- Keep everything in the private repo only: rejected. The site and lesson notes are
  public and must stay.
- Store the practice records in the private repo: rejected. They are IDs + grades only
  and already reach every device through the hub's secret gist; the private repo would
  need the GitHub App installed there too.

## Consequences

- Every question, answer and grade edit goes to the private repo; the 🔒 My questions
  page reads and writes it through the GitHub App.
- The public repo gains the leak test, the ADR and the boundary terms in `GLOSSARY.md`.
- The boundary is stated in the private repo's README too: that repo holds the personal
  data, the public repo holds code and lesson notes only.
