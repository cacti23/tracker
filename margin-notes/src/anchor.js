// Anchoring: save WHERE a highlight is in a way that survives page reloads.
//
// We save the highlighted text itself plus ~32 characters before and after it
// (the W3C "text quote" idea), and its rough position as a tie-breaker.
// To find it again we search the page text, so it works even if the site
// rebuilt its HTML, changed whitespace, or added content above it.
(function () {
  const CONTEXT = 32;
  const SKIP_TAGS = new Set(["SCRIPT", "STYLE", "NOSCRIPT", "TEXTAREA", "TEMPLATE"]);

  // Flatten the page into one string. Every char remembers which text node
  // and offset it came from, so we can turn a match back into a DOM Range.
  // Runs of whitespace become a single space, so layout-only changes don't matter.
  function buildIndex(root) {
    const chars = [];
    const nodes = [];
    const offsets = [];
    const spans = new Map(); // text node -> { first, last } char index
    let lastWasSpace = true; // true = drop leading whitespace

    const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT, {
      acceptNode: (n) =>
        n.parentNode && SKIP_TAGS.has(n.parentNode.nodeName) ? NodeFilter.FILTER_REJECT : NodeFilter.FILTER_ACCEPT,
    });

    for (let node = walker.nextNode(); node; node = walker.nextNode()) {
      const data = node.data;
      const first = chars.length;
      for (let i = 0; i < data.length; i++) {
        const isSpace = /\s/.test(data[i]);
        if (isSpace && lastWasSpace) continue;
        lastWasSpace = isSpace;
        chars.push(isSpace ? " " : data[i]);
        nodes.push(node);
        offsets.push(i);
      }
      if (chars.length > first) spans.set(node, { first, last: chars.length - 1 });
    }
    return { text: chars.join(""), nodes, offsets, spans };
  }

  // Next node in document order (children first).
  function nextNode(node, skipChildren) {
    if (!skipChildren && node.firstChild) return node.firstChild;
    while (node) {
      if (node.nextSibling) return node.nextSibling;
      node = node.parentNode;
    }
    return null;
  }

  // DOM point (node, offset) -> index of the first indexed char at or after it.
  function indexOfPoint(index, node, offset) {
    let start;
    if (node.nodeType === Node.TEXT_NODE) {
      const span = index.spans.get(node);
      if (span) {
        for (let i = span.first; i <= span.last; i++) {
          if (index.offsets[i] >= offset) return i;
        }
        return span.last + 1;
      }
      start = nextNode(node, true);
    } else {
      start = offset < node.childNodes.length ? node.childNodes[offset] : nextNode(node, true);
    }
    for (let n = start; n; n = nextNode(n)) {
      const span = index.spans.get(n);
      if (span) return span.first;
    }
    return index.text.length;
  }

  // Selection Range -> what we save: { exact, prefix, suffix, start }.
  function describe(range, index) {
    const text = index.text;
    let start = indexOfPoint(index, range.startContainer, range.startOffset);
    let end = indexOfPoint(index, range.endContainer, range.endOffset);
    while (start < end && text[start] === " ") start++;
    while (end > start && text[end - 1] === " ") end--;
    if (end <= start) return null;
    return {
      exact: text.slice(start, end),
      prefix: text.slice(Math.max(0, start - CONTEXT), start),
      suffix: text.slice(end, end + CONTEXT),
      start,
    };
  }

  function findAll(hay, needle, from = 0, limit = 500) {
    const hits = [];
    for (let i = hay.indexOf(needle, from); i !== -1 && hits.length < limit; i = hay.indexOf(needle, i + 1)) {
      hits.push(i);
    }
    return hits;
  }

  // How many chars match, counting backwards from the end of both strings.
  function sameEnding(a, b) {
    let n = 0;
    while (n < a.length && n < b.length && a[a.length - 1 - n] === b[b.length - 1 - n]) n++;
    return n;
  }
  function sameStart(a, b) {
    let n = 0;
    while (n < a.length && n < b.length && a[n] === b[n]) n++;
    return n;
  }

  // Score a candidate [start, end): how well the text around it matches,
  // plus a small bonus for being near the old position.
  function score(hay, start, end, saved) {
    const before = hay.slice(Math.max(0, start - saved.prefix.length), start);
    const after = hay.slice(end, end + saved.suffix.length);
    const distance = Math.abs(start - saved.start) / Math.max(1, hay.length);
    return sameEnding(before, saved.prefix) + sameStart(after, saved.suffix) - distance;
  }

  function bestOf(hay, candidates, saved) {
    let best = null;
    for (const c of candidates) {
      const s = score(hay, c.start, c.end, saved);
      if (!best || s > best.score) best = { ...c, score: s };
    }
    return best;
  }

  // Saved highlight -> { start, end } in index.text, or null if not on the page.
  function locate(saved, index) {
    const len = saved.exact.length;

    // 1. Exact text.
    let hits = findAll(index.text, saved.exact).map((i) => ({ start: i, end: i + len }));
    if (hits.length) return bestOf(index.text, hits, saved);

    // 2. Same text, different letter case (e.g. a heading restyled).
    const lower = index.text.toLowerCase();
    const lowerSaved = { ...saved, exact: saved.exact.toLowerCase(), prefix: saved.prefix.toLowerCase(), suffix: saved.suffix.toLowerCase() };
    if (lower.length === index.text.length && lowerSaved.exact.length === len) {
      hits = findAll(lower, lowerSaved.exact).map((i) => ({ start: i, end: i + len }));
      if (hits.length) return bestOf(lower, hits, lowerSaved);
    }

    // 3. Text was edited a little in the middle: match its first and last 16 chars.
    if (len >= 40) {
      const head = saved.exact.slice(0, 16);
      const tail = saved.exact.slice(-16);
      const candidates = [];
      for (const i of findAll(index.text, head, 0, 100)) {
        const j = index.text.indexOf(tail, i + 16);
        const end = j + 16;
        if (j !== -1 && end - i >= len * 0.7 && end - i <= len * 1.3) candidates.push({ start: i, end });
      }
      if (candidates.length) return bestOf(index.text, candidates, saved);
    }
    return null;
  }

  // { start, end } in index.text -> live DOM Range.
  function toRange(index, start, end) {
    const range = document.createRange();
    range.setStart(index.nodes[start], index.offsets[start]);
    range.setEnd(index.nodes[end - 1], index.offsets[end - 1] + 1);
    return range;
  }

  // Same whitespace rule as buildIndex, used to check a Range still covers its text.
  const normalize = (s) => s.replace(/\s+/g, " ").trim();

  Margin.Anchor = { buildIndex, describe, locate, toRange, normalize };
})();
