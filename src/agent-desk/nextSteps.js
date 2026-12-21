// The rows of "Your next step" (feed `waiting`, owner feed only; see
// docs/agent-desk-feed.md). `title` and `meta` may quote strangers' text, so
// the page draws them as text only, never as HTML.

const KINDS = ['merge', 'open', 'answer', 'install', 'drag']

// The GitHub owners a button may lead to, in lower case: the org (its repos
// and its board under /orgs/), and Sebastiaan's own account, whose watched
// repos (such as his HobbyHub) give `answer` rows that link to a comment.
const LINK_OWNERS = ['vanoorschot-dev', 'sebastiaanvanoorschot']

// Only a link to GitHub itself, under one of those owners, becomes a button:
// the feed sends `null` when it has no link, and anything else (another host,
// a look-alike host, user info, a port, javascript:, a relative path) is
// never followed. Checked on the parsed address, as the browser reads it; the
// link itself is kept as written (a compare link's query must stay as is).
export function safeLink(url) {
  if (typeof url !== 'string') return null
  let parsed
  try {
    parsed = new URL(url)
  } catch {
    return null // not an absolute address
  }
  if (parsed.protocol !== 'https:' || parsed.host !== 'github.com' || parsed.username || parsed.password) return null
  const [first, second] = parsed.pathname.split('/').slice(1)
  const owner = first === 'orgs' ? second : first
  return LINK_OWNERS.includes(owner?.toLowerCase()) ? url : null
}

// One row per feed item with a title. `kind` is kept only when the page knows
// it (it styles `drag`, a suggestion, quieter); `button` is null without a
// safe link.
export function nextStepRows(waiting) {
  if (!Array.isArray(waiting)) return []
  return waiting
    .filter((w) => typeof w?.title === 'string')
    .map((w, i) => {
      const url = safeLink(w.url)
      return {
        key: `${i}|${w.title}`,
        kind: KINDS.includes(w.kind) ? w.kind : 'other',
        title: w.title,
        meta: typeof w.meta === 'string' ? w.meta : '',
        at: w.at ?? null,
        button: url ? { url, label: w.action || 'Open' } : null
      }
    })
}
