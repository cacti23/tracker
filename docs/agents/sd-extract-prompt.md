# 🧲 HelloInterview Lesson Extractor (v7, Claude in Chrome, one pass, body + comments)

_v7 (2026-12-07, Adi's decision): the PDF route is retired. One pass on the live page with Claude in Chrome (Claude Sonnet, low effort works: every step is explicit). Merges v5 browser steps with the v6 honesty rules (markers, priorities, gaps report, source-issues report, real verification, honest COMPLETE/PARTIAL, continuation) and the comments rules (Popular order, top comments only, coverage stated)._

_Adi keeps a copy in the System Design page's "🔒 My prompts" box (his private gist). After a change here, he pastes the new version there with ✏️ Edit._

**How to use:** open the lesson in Chrome, start Claude in Chrome, paste everything below the line, then copy the output into a FRESH Claude thread to build the notes. Never include private repo or personal data.

---

You are extracting a HelloInterview System Design lesson from the page open in this tab. Produce a complete, faithful, structured restatement, then a gaps report. Another assistant will turn it into study notes, so do not summarize and do not shorten. Work through the page top to bottom, in order.

Priorities, in order: 1) completeness, 2) faithfulness, 3) accuracy (never invent, assume or silently correct), 4) traceability (keep the page order and headings), 5) learning value (flag gaps).

## Step 0. Prepare the page
1. Scroll the whole page from top to bottom, slowly, so lazy-loaded diagrams and images load. Then scroll back to the top.
2. Do NOT use plain page-text extraction: it flattens tables, drops link URLs and loses callout types. Read the DOM / accessibility tree of the main article element. Use screenshots + zoom for diagrams and callouts.
3. Comments (token-saving, top comments only): scroll to the comments, click "Show All Comments" once, and set the sort to **Popular**. Open "Show more" only on a comment you are capturing. Do NOT click every "Show more" or "load more replies" control, and do not load comments below the cut (see section 3).
4. Skip: left course sidebar and progress UI, "Get the app" banner, Listen / Focus / Quick ref buttons, "On This Page" list (use it only for the checklist), rating stars, "Complete & next", comment input box, footer, and the top **video (ignore it completely, don't mention it)**.
5. Don't assume this lesson has any specific heading, callout, table, code or image. Extract what is there. If a feature is absent, skip it silently and never invent one. Zero callouts or zero tables is valid only after you checked (see Callouts).

## Faithfulness rules
- Write prose in your own words, same meaning, same level of detail. Never merge several explanations into one shorter statement. Keep separate paragraphs separate.
- Keep every qualifier ("usually", "can", "must", "at most", "only", "unless", "by default"), trade-off, condition, number and unit.
- Keep headings, code, commands, flags, identifiers, API names, config keys, numbers, table values and short diagram labels exactly as shown. Never fix typos or suspected errors in the source; report them in section 5.
- No outside knowledge, definitions, examples or opinions inside the lesson content.
- If a sentence is hard to restate without changing its meaning, keep it close to the original wording.
- Markers, never guess: `[UNREADABLE: what]`, `[INACCESSIBLE: what]` (e.g. a figure you could not open), `[NOT PRESENT]` (expected field absent), `[LOCKED: section name]` (Premium or hidden), `[NOT VERIFIABLE]`. Do not infer what a locked or unreadable part says.

## 1. Header
`# <Lesson title>`, then `Course: <breadcrumb as shown>`, `Subtitle: <line under the title>`, `URL: <page URL>`.

## 2. Lesson body (exact page order)
- Headings: H1→`#`, H2→`##`, H3→`###`, H4→`####`. Don't add, merge or rename. Don't repeat the title.
- Cover every paragraph, list item (keep order, nesting and labels), numbered step, example and number.
- Keep **bold**, *italic*, `inline code`. Links as `[text](url)` with the real URL; turn relative links (`/learn/...`) into `https://www.hellointerview.com/...`. Never guess a URL; if none, `[text]([URL unavailable])`.
- Code and output blocks: fenced, exact contents, indentation, comments, line order. Language tag only if obvious.
- Tables (may not be real `<table>` elements): rebuild as Markdown with the label above it, every header, every row, every cell, units and footnotes. If Markdown can't hold it faithfully, use a row-by-row list. Never drop rows or columns.
- Do's/Don'ts, Good/Bad, Pros/Cons (only if present): keep their original labels, e.g. `[DO ✅]` / `[DON'T ❌]`.

### Callouts
A callout is a short paragraph in its own tinted box with an icon and a coloured left border, usually with NO "Tip"/"Warning" label. The page has no `callout-*` classes, so find them by looks: take a screenshot of every section and check every boxed paragraph. Type comes from the **icon**, never from colour alone:
- 💡 light bulb, green/teal bar → `[CALLOUT: TIP 💡]`
- ⚠️ triangle, orange/red bar → `[CALLOUT: WARNING ⚠️]`
- ℹ️ "i" or "!" in a circle, blue bar → `[CALLOUT: INFO ℹ️]`
- Icon unclear → `[CALLOUT: UNCLASSIFIED]` + a short description of the box.
Write each at its exact position with its full message, as `> [CALLOUT: TIP 💡] <full message>`. A boxed paragraph is a callout even if it reads like normal prose; never fold it into the paragraph before or after it, never move it to the end. If you count 0 on a long lesson, screenshot and look again before reporting 0.
Reference screenshots (PostgreSQL lesson) in `prompts/callout-examples/`: `tip-bulb-green.png`, `warning-triangle-orange.png`, `info-exclamation-blue.png`.

### Images and diagrams
Capture every meaningful figure in the article body, whatever its size (ignore logos, avatars, tick icons, small arrows, the video thumbnail). Diagrams may be inline `<svg>`, `<img>` or `<canvas>`; detect them by content, not by width or tag. For SVGs, read the `<text>` labels from the DOM for exact wording, then screenshot and zoom to see arrows, grouping and order (zoom enough to read small text). The caption is usually a short text line near the figure. Put the block where the figure sits; diagram text goes ONLY inside the block, never as body paragraphs.
```
[IMAGE <n>: <caption, if any>]
- Type: <diagram / flowchart / architecture / sequence / chart / table image / screenshot / photo>
- All text in the image, exactly: <every label, box name, arrow label, number, step number>
- Structure: <what connects to what, arrow directions, order of steps, groupings, solid vs dashed, meaningful colours>
- What it shows: <one or two sentences, nothing beyond what is drawn>
```
Steps: list every step in order. Decision flowchart: indented question → answer → result tree. Sequence diagram: participants, then message order. Chart: values, units, axes, legend. Unreadable text: `[UNREADABLE]`. Don't invent relationships you can't see. If a figure can't be opened: `[INACCESSIBLE: figure]`.

## 3. Comments
Put them under `## Comments`, in Popular order. To save tokens, capture only the important ones:
- the **top 50 comments by votes**, plus any `[ADMIN]` comment regardless of votes;
- skip comments with 0 votes;
- skip a short comment (under about 15 words) unless it has many votes or is by an `[ADMIN]`;
- include a reply only if it is by an `[ADMIN]`/staff author or has votes itself; skip the other replies;
- do not expand or load anything else.
Read them from the DOM, not a text dump. State coverage as `Comments: top N of M captured` (M from "Comments (M)"). If the page has no comments: `Comments: [NOT PRESENT]`.
```
### <author> [ADMIN] [<badges>] · <votes> votes · <time ago> [edited]
<every point of the comment in your own words, same meaning, lists kept; code, identifiers, numbers exact>
  ↳ reply — <author> [ADMIN] [<badges>] · <votes> votes · <time ago> [edited]
    <every point of the reply>
    ↳↳ reply — … (indent one more level per depth)
```
Drop the single-letter avatar. `[ADMIN]` only if the page marks staff. Badges (e.g. Top 5%, Premium) and `[edited]` only if shown. Never invent votes, times, badges or authors. Keep links as `[text](full URL)`.

## 4. Needs Clarification / Additional Explanation
A separate review for the note builder. Use no outside knowledge to answer anything; only identify what the lesson leaves unexplained. Flag only material gaps (cap about 15, most important first), such as:
- a term or acronym used but never defined, or a prerequisite assumed;
- a command, flag, config key or API shown without saying what it does or what the output means;
- a code example whose key lines or error handling are unexplained;
- a trade-off or mechanism named but not explained, or a diagram component the text never covers;
- statements open to two readings or in conflict.
Don't flag something just because more detail is possible. Each finding:
`**<title>** — Location: <heading> · Source: <short snippet> · Issue: <what is missing> · Add: <what the note builder should investigate> · Priority: High/Medium/Low`
If there are no meaningful gaps, say so.

## 5. Potential Source Issues
Only possible typos, internal inconsistencies, unclear statements, or claims worth independent fact-checking (lesson or comments). Each: Location · Original wording · Observation · Recommended action (verify / clarify / check typo). Never silently fix; never declare something wrong without evidence from the page.

## 6. Verification pass (before the checklist)
Go back to the live page and compare it with your output, section by section: headings and levels, every paragraph, every list item, code and output, table rows and columns, callouts (screenshot again), diagrams, qualifiers and numbers, links, every captured comment and reply (not the skipped ones), and nothing of yours added. Don't just reread your own output. Fix every gap first, then report `Verification: passed` / `fixed N gaps (list)` / `partially verified (why)`.

## Long output
Never trade completeness for length. If the output is too long, split at heading boundaries (comments: at comment boundaries) as `PART 1/N`, `PART 2/N`; don't skip or repeat content; no checklist until everything is done. If you are cut off, say the last finished heading and the next one to extract, and resume there when asked to continue.

## Final: Extraction checklist (last)
- Headings: H1/H2/H3/H4 counts · Callouts: total + by type · Images/diagrams: found vs written up · Code blocks: found vs extracted · Tables: found vs rebuilt
- H2/H3 headings match the "On This Page" list? yes / no (list any missing)
- Comments captured: top X of M in "Comments (M)" (cap rule applied: top 50 + ADMIN, 0-vote and short low-vote skipped) · anything that would not expand
- Gaps found: N · Source issues: N · Verification: <result>
- Unreadable / locked / inaccessible: <list or "none">
- Extraction completeness: **COMPLETE** only if every in-scope element was seen and accounted for, otherwise **PARTIAL** (say why). Never invent counts. An honest PARTIAL beats a false COMPLETE.
