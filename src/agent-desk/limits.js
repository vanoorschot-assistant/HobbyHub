// The plan limit bars in the header (feed `usage.limits`, owner feed only,
// see docs/agent-desk-feed.md).

// From this share used, a bar turns amber.
export const LIMIT_WARN_PCT = 80

const WINDOWS = [
  { key: 'fiveHour', label: '5 hours' },
  { key: 'sevenDay', label: 'week' }
]

// Based on the rounded value, so a bar that says "80%" is also amber.
export function limitLevel(pct) {
  return Math.round(pct) >= LIMIT_WARN_PCT ? 'high' : 'ok'
}

// A window says something only with a number and a reset time still ahead:
// past its reset the number is old. Without a reset time we can't tell, so
// that counts as unknown too.
function knownWindow(window, now) {
  if (typeof window?.usedPct !== 'number' || !Number.isFinite(window.usedPct)) return false
  const resetsAt = Date.parse(window.resetsAt)
  return Number.isFinite(resetsAt) && resetsAt > now
}

// The header's limits line: one bar per known window, or null when there is
// nothing to draw (no `limits` in the feed, as in the public feed, or both
// windows unknown).
export function limitLine(limits, now = Date.now()) {
  if (!limits) return null
  const bars = WINDOWS.filter(({ key }) => knownWindow(limits[key], now)).map(({ key, label }) => {
    const pct = Math.min(100, Math.max(0, limits[key].usedPct))
    return { key, label, pct: Math.round(pct), level: limitLevel(pct), resetsAt: limits[key].resetsAt }
  })
  if (!bars.length) return null
  return { bars, asOf: limits.asOf ?? null }
}
