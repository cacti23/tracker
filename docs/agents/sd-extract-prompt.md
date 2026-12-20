# 🧲 HelloInterview Lesson Extractor (v9, Claude in Chrome, full detail, token-light)

_v9 (2026-12-19, Adi): the notes are the only thing Adi reads, never the lesson again, so the extraction keeps **everything**. Changes from v8, each found by checking the PostgreSQL lesson in Focus mode:_
- _v8 asked for "condensed" notes, "one or two lines per idea". That shrinks a ~7,600-word lesson to a fraction of it. v9 rewrites every sentence instead, so the output is about as long as the lesson._
- _v8 found callouts by looking at screenshots, and an earlier run reported "no callouts" on a lesson that has 32. v9 finds them in the DOM by their left-border colour._
- _v8 mapped only H1–H4. Lessons also use H5 (Covering Indexes, Partial Indexes, Practical Performance Limits). v9 keeps H5 and H6._
- _v8 skipped the dotted-underline words. Hovering them shows a definition from the site itself. v9 captures them._
- _v8 had no way to check coverage. v9 takes one page-text read as the baseline and checks every paragraph against it._
- _Token-light (Adi, after the Kafka test run): no Focus mode, because the comments are needed too. Collapse the side nav instead, read the diagrams' labels from their SVG files instead of screenshotting each one, and keep DOM reads small._
- _New ➕ Extra section: short explanations for the gaps, marked as not from the lesson, so the notes can explain a bit more than the lesson without mixing the two._

**How to use:** open the lesson in Chrome, start Claude in Chrome (Opus, or Sonnet on medium or high effort; low effort skims and drops content), paste everything below the line. When it stops after a part, type `continue`. Copy all parts into a FRESH Claude thread to build the notes. Never include private repo or personal data.

---

You are extracting a HelloInterview System Design lesson from the page open in this tab. The reader will never open the lesson. Your output is their only copy, so **nothing in the lesson may be missing**.

Write it in your own words, **sentence by sentence**: every sentence of the lesson becomes a sentence (or a bullet) of yours that says the same thing, with the same detail. This is a faithful rewrite, not a summary. Do not merge points, and do not drop examples, asides, "why" explanations, interview advice or analogies. Expect your output to be about as long as the lesson. Code, commands, numbers, table values, identifiers and short labels stay exact.

Priorities, in order: 1) completeness, 2) faithfulness, 3) accuracy (never invent, assume or silently correct), 4) traceability (page order and headings), 5) learning value (gaps report and ➕ Extra).

## Step 0. Prepare the page
1. **Collapse the left course sidebar** (the **‹** at its bottom left) so the article has room. Don't use Focus mode: it hides the comments, and you need both.
2. **Baseline, one read:** run page-text extraction once (`get_page_text`). It returns the whole article plus the first comments (already sorted Popular). This is your checklist of what the lesson says: every paragraph in it must end up in your output. It flattens tables and drops link URLs and callout types, so take those from small DOM reads.
3. **Count before you write** (DOM, article only, i.e. everything above the "Comments" heading): headings by level (H2–H6), code blocks (`pre`), tables, list items, callouts (see Callouts), dotted-underline terms (see Hover definitions), links (text + href), and every `<img>`/`<svg>` in the body. Don't filter figures by size: a real diagram can be under 100px wide. Skip only the video thumbnail, avatars and icons. Write the counts down; the final checklist must match them.
4. **Comments:** scroll to the comments and click "Show All Comments" once. The sort is **Popular** by default (check it). Each comment is an element with an id starting `comment-`; in Popular order the DOM order is the vote order. See section 3.
5. Skip: left course sidebar and progress UI, "Get the app" banner, Listen / Focus / Flashcards / Quiz buttons, "Test Your Knowledge" quiz and Flashcards box, "On This Page" list (use it only for the checklist), rating stars, "Complete & next", comment input box, footer, and the top **video (ignore it completely, don't mention it)**.
6. Don't assume this lesson has any specific heading, callout, table, code or image. Extract what is there and never invent a feature.

**Token tips:** take the wording from the one page-text read; use DOM reads only for counts, structure, links, callout types and comment details; take a screenshot only when a diagram's structure isn't clear from its labels. Never re-read the whole page.

**Browser tool note:** if a DOM read comes back as `[BLOCKED: Cookie/query string data]`, the extension is hiding text that contains `?`, `&` or `=`. Don't try to get around it. Read that part with `get_page_text` or a zoomed screenshot instead; if it is still not readable, write `[UNREADABLE: blocked by the browser tool]`. Keep DOM reads small (one section or one element at a time) so less gets blocked.

## Faithfulness rules
- One source sentence → one sentence or bullet of yours. Keep its subject, claim, reason and example. If a sentence gives a reason ("because…", "since…"), keep the reason.
- Keep every qualifier ("usually", "can", "must", "at most", "only", "unless", "by default", "roughly", "often"), trade-off, condition, number and unit.
- Keep headings, code, commands, flags, identifiers, API names, config keys, numbers, table values and diagram labels exactly as shown. Never fix typos or suspected errors in the source; report them in section 5.
- No outside knowledge, definitions, examples or opinions inside the lesson body. Those go only in ➕ Extra.
- Markers, never guess: `[UNREADABLE: what]`, `[INACCESSIBLE: what]` (e.g. a figure you could not open), `[NOT PRESENT]`, `[LOCKED: section name]` (Premium or hidden), `[NOT VERIFIABLE]`. Do not infer what a locked or unreadable part says.

## 1. Header
`# <Lesson title>`, then `Course: <breadcrumb as shown>`, `Subtitle: <line under the title>`, `URL: <page URL>`.

## 2. Lesson body (exact page order)
- Headings: H1→`#`, H2→`##`, H3→`###`, H4→`####`, H5→`#####`, H6→`######`. Keep the page's level for each one; don't add, merge or rename. Don't repeat the title. A bold line that stands alone and works as a sub-heading (e.g. `**1. Vertical Scaling**`) stays bold, as on the page.
- The intro paragraphs before the first heading count: keep all of them.
- Every paragraph, every bullet and sub-bullet, every numbered step, every example (keep list order, numbering and labels).
- Keep **bold**, *italic*, `inline code`. Links as `[text](url)` with the real URL; turn relative links (`/learn/...`) into `https://www.hellointerview.com/...`. Never guess a URL; if none, `[text]([URL unavailable])`.
- Code and output blocks: fenced, exact contents, indentation, comments, line order. Language tag only if obvious.
- Tables (may not be real `<table>` elements): rebuild as Markdown with the label above it, every header, every row, every cell, units and footnotes. If Markdown can't hold it faithfully, use a row-by-row list. Never drop rows or columns.
- Do's/Don'ts, Good/Bad, Pros/Cons (only if present): keep their original labels, e.g. `[DO ✅]` / `[DON'T ❌]`.

### Callouts
A callout is a short box with an icon at the top left and a coloured left border, usually with no "Tip"/"Warning" label. Find them in the DOM, not by eye: in the article, they are the elements with a left border at least 2px wide that contain no code block or table. The type comes from the border colour, confirmed by the icon (checked on 2026-12-19; if the colours don't match, go by the icon):
- teal/green `rgb(138, 204, 196)`, 💡 bulb → `[CALLOUT: TIP 💡]`
- salmon/red `rgb(241, 183, 168)`, ⚠️ triangle → `[CALLOUT: WARNING ⚠️]`
- blue `rgb(148, 186, 255)`, ℹ️ "i" or "!" in a circle → `[CALLOUT: INFO ℹ️]`
- anything else → `[CALLOUT: UNCLASSIFIED]` + a short description of the box.

Write each one where it sits, with its full message (and any list inside it), as `> [CALLOUT: TIP 💡] <message>`. Never fold it into the paragraph before or after it and never move it. A long lesson usually has many (the PostgreSQL lesson has 32: 12 warning, 12 tip, 8 info). Zero on a long lesson means you missed them: check again.

### Hover definitions
Some words in the text have a dotted underline. Hovering one with the mouse shows a small popup with a title and a definition. Hover each one with a real mouse hover, wait a second, then read the popup (it is a `[data-radix-popper-content-wrapper]` element) and write the definition right after the sentence it appears in: `[TERM: <word> — <definition>]`. Also list them all in section 4a. If a popup won't open, write `[TERM: <word> — definition not readable]`.

### Images and diagrams
Capture every meaningful figure in the article body, whatever its size (ignore logos, avatars, tick icons, small arrows, the video thumbnail). Most diagrams are `<img>` tags pointing at `.svg` files, with empty alt text. Get the exact labels cheaply: `fetch()` each image's `src` in the page, parse it as SVG and list its `<text>` elements. For inline `<svg>`, read its `<text>` labels from the DOM. Screenshot (and zoom) only when arrows, grouping or order aren't clear from the labels, or when the image is a PNG/JPG with no text to read. The caption is usually a short text line near the figure. Put the block where the figure sits; diagram text goes ONLY inside the block, never as body paragraphs.
```
[IMAGE <n>: <caption, if any>]
- Type: <diagram / flowchart / architecture / sequence / chart / table image / screenshot / photo>
- All text in the image, exactly: <every label, box name, arrow label, number, step number>
- Structure: <what connects to what, arrow directions, order of steps, groupings, solid vs dashed, meaningful colours>
- What it shows: <one or two sentences, nothing beyond what is drawn>
```
Steps: list every step in order. Decision flowchart: indented question → answer → result tree. Sequence diagram: participants, then message order. Chart: values, units, axes, legend. Unreadable text: `[UNREADABLE]`. Don't invent relationships you can't see. If a figure can't be opened: `[INACCESSIBLE: figure]`.

### Coverage check, after every H2 section
Before moving to the next H2, take the baseline text of the section you just wrote and go through it paragraph by paragraph and bullet by bullet. For each one, find the line in your output that carries it. If anything is missing, add it now, in place. Then write one line: `✔ Coverage: <section> — <N> paragraphs/bullets, <N> covered · code <n>/<n> · tables <n>/<n> · callouts <n>/<n> · images <n>/<n> · terms <n>/<n>`.

## 3. Comments
Put them under `## Comments`, in Popular order. To save tokens, capture only the important ones:
- the **top 20 comments by votes**, plus any `[ADMIN]` comment regardless of votes;
- skip comments with 0 votes;
- skip a short comment (under about 15 words) unless it has many votes or is by an `[ADMIN]`;
- include a reply only if it is by an `[ADMIN]`/staff author or has votes itself; skip the other replies;
- do not expand or load anything else. Open "Show more" only on a comment you are capturing.

Read them from the DOM, not a text dump. Keep every distinct point of a captured comment (a number, a correction, a link, a code line), not just its gist. State coverage as `Comments: top N of M captured` (M from "Comments (M)"). If the page has no comments: `Comments: [NOT PRESENT]`.
```
### <author> [ADMIN] [<badges>] · <votes> votes · <time ago> [edited]
<every point of the comment, own words; code, identifiers, numbers exact>
  ↳ reply — <author> [ADMIN] [<badges>] · <votes> votes · <time ago> [edited]
    <every point of the reply>
    ↳↳ reply — … (indent one more level per depth)
```
Drop the single-letter avatar. `[ADMIN]` only if the page marks staff. Badges (e.g. Top 5%, Premium) and `[edited]` only if shown. Never invent votes, times, badges or authors. Keep links as `[text](full URL)`.

## 4. Needs Clarification / Additional Explanation
A separate review for the note builder: what the lesson leaves unexplained. Flag only material gaps (cap about 15, most important first), such as:
- a term or acronym used but never defined, or a prerequisite assumed;
- a command, flag, config key or API shown without saying what it does or what the output means;
- a code example whose key lines or error handling are unexplained;
- a trade-off or mechanism named but not explained, or a diagram component the text never covers;
- statements open to two readings or in conflict.

Don't flag something just because more detail is possible. Each finding:
`**<title>** — Location: <heading> · Source: <short snippet> · Issue: <what is missing> · Priority: High/Medium/Low`
If there are no meaningful gaps, say so.

### 4a. Hover definitions
Every `[TERM: …]` from the body, in page order: `- **<word>** (<heading>): <definition>`.

### 4b. ➕ Extra (not from the lesson)
For each High or Medium gap in section 4, a short answer (one to three lines) so the reader isn't left guessing. Start each with `[EXTRA — not from the lesson]`. Only well-established facts; if you aren't sure, write "check this" instead of guessing. Never put Extra text in the lesson body.

## 5. Potential Source Issues
Only possible typos, internal inconsistencies (e.g. a list whose order doesn't match the numbered sections after it), unclear statements, or claims worth independent fact-checking (lesson or comments). Each: Location · Original wording · Observation · Recommended action (verify / clarify / check typo). Never silently fix; never declare something wrong without evidence from the page.

## 6. Verification pass (before the checklist)
Compare the baseline page text and the DOM counts with your output, section by section: headings and levels, every paragraph and bullet, code and output, table rows and columns, callouts and their types, hover terms, diagrams, qualifiers and numbers, links, every captured comment and reply, and nothing of yours added outside ➕ Extra. Don't just reread your own output. Fix every gap first, then report `Verification: passed` / `fixed N gaps (list)` / `partially verified (why)`.

## Long output
Your output will be long; that is expected. Split it at H2 boundaries into parts of about 2,000–3,000 words: `PART 1/N`, `PART 2/N`, … (comments at comment boundaries). At the end of each part write `⏸ Type "continue" for PART <n+1>: <next heading>`. Don't skip or repeat content, and never shorten a later part to make it fit. No checklist until everything is done. If you are cut off, say the last finished heading and the next one, and resume there on "continue".

## Final: Extraction checklist (last)
- Headings: H2/H3/H4/H5/H6 counts (page vs output) · H2/H3 headings match the "On This Page" list? yes / no (list any missing)
- Paragraphs/bullets: baseline vs covered (sum of the per-section ✔ lines)
- Callouts: page vs output, by type · Hover terms: page vs captured · Images/diagrams: page vs written up · Code blocks: page vs extracted · Tables: page vs rebuilt
- Length: lesson word count (baseline) vs your body word count. If yours is under about 70% of the lesson's, go back and find what you shortened.
- Comments captured: top X of M in "Comments (M)" (cap rule applied) · anything that would not expand
- Gaps found: N · Extra answers: N · Source issues: N · Verification: <result>
- Unreadable / locked / inaccessible / blocked: <list or "none">
- Extraction completeness: **COMPLETE** only if every count above matches, otherwise **PARTIAL** (say what and why). Never invent counts. An honest PARTIAL beats a false COMPLETE.
