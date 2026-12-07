// 🎨 Colours the code blocks in the notes (Adi, 2026-12-01: plain code was hard to read).
// The 90-odd <pre> blocks carry no language, so each is named from its first line here, and
// Prism (self-hosted, its autoloader fetches the grammar) colours it. Pseudo-code, HTTP sketches
// and Redis commands have no good grammar, so they stay plain. A <pre class="language-x"> wins.
(function () {
  const RULES = [
    ['protobuf', t => /^\s*(message|service) \w+ \{/m.test(t) && /^(\/\/|message|service)/.test(t)],
    ['graphql', t => /^(query|mutation|type) ?\w* ?\{/.test(t)],
    ['sql', t => /^(--|BEGIN;|(CREATE|SELECT|INSERT|UPDATE|DELETE|EXPLAIN|WITH|ALTER|WHERE)\b)/.test(t)],
    ['lua', t => /^(local |if redis\.call)/.test(t)],
    ['python', t => /^input_url = /.test(t) || /\bdef \w+\(/.test(t)],
    ['shell-session', t => /^\$ /.test(t)],
    ['json', t => /^\{\s*"/.test(t)],
    ['javascript', t => /^(\/\/|const |await )/.test(t) && !/^(GET|POST|PUT|PATCH|DELETE) \//m.test(t)],
  ]
  for (const pre of document.querySelectorAll('.card pre')) {
    if (pre.querySelector('*') || pre.className) continue // marked-up or already named: leave it
    const text = pre.textContent.trim()
    const rule = RULES.find(([, test]) => test(text))
    if (!rule) continue
    const code = document.createElement('code')
    code.className = 'language-' + rule[0]
    code.textContent = pre.textContent
    pre.className = 'language-' + rule[0]
    pre.replaceChildren(code)
  }
})()
