# 🛠 Tracker repo rules (cacti23/tracker)

App: **Interview Prep Hub** (PWA). Live: https://tracker-roan-nine.vercel.app/ . Vercel auto-deploys `main`.
Modes: DSA | System Design | Interviews, plus Jobs, Habits, Gym, Focus timer, Paper Club.

## ⚠ Code quality stance
The current code is a fast-built prototype, NOT a reference. Do not copy its patterns as "the way".
1. Hold every change to principal-engineer standards (see global rule 04-engineering-bar.md).
2. When touching messy code, point out what a principal would change and propose a small refactor PR.
3. The rules below are repo plumbing (they keep CI green), not design guidance.

## ✅ Every change (plumbing)
1. New branch, small PR. Adi reviews and merges himself. Never push to main.
2. Bump sidebar footer `vNNN · Interview Prep Hub` in index.html (next free number: check `git log origin/main`). test/footer-version.test.js checks it.
3. Commit/PR title uses the version, e.g. `v695: ...`.
4. After editing ANY inline <script>: run `node scripts/csp-hashes.js`.
5. Run the FULL test suite locally before every push.
6. In HTML, never write a literal `fetch(` — use `fetch&#40;` (same for `new EventSource(`, `new WebSocket(`); test/security.test.js flags it.
7. Never @import or blocking-link Google Fonts.
8. Screenshots in PRs: desktop, not phone.
9. System Design notes: always follow prompts/system-design-notes-prompt.md (ai-kit).
10. Read memory-bank/ at the start of every task; update it at the end.

## 🔒 Never
- Paste private data (daily logs, private quiz repo cacti23/sd-quiz-private, salary, health) into free models; free providers may train on prompts.
