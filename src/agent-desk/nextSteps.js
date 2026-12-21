// The rows of "Your next step" (feed `waiting`, owner feed only; see
// docs/agent-desk-feed.md). `title` and `meta` may quote strangers' text, so
// the page draws them as text only, never as HTML.

const KINDS = ['merge', 'open', 'answer', 'install', 'drag']

// Only an https link becomes a button: the feed sends `null` when it has no
// link, and anything else (javascript:, a relative path) is never followed.
export function safeLink(url) {
  return typeof url === 'string' && url.startsWith('https://') ? url : null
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
