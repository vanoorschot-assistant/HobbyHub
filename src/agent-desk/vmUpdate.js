// The "VM 100 update" block (feed `vmUpdate`, owner feed only, see
// docs/agent-desk-feed.md). Information only: the approval is in the
// updater's own message, so the block has no button or link at all.

const STATES = ['unknown', 'idle', 'waiting', 'installing', 'installed', 'failed', 'put_back', 'cancelled']
const LOOKS = ['grey', 'quiet', 'amber', 'neutral', 'red']
const MARKERS = ['test', 'dry run']

// The feed's own text for an unknown state. An unknown state is drawn with
// this text whatever else the feed sends, so it can never say "installed".
const UNKNOWN = { state: 'unknown', look: 'grey', marker: null, text: 'VM 100 update: state unknown' }

// The feed's text starts with the marker too (`TEST · `, `DRY RUN · `); the
// page draws the marker as a badge, so it leaves exactly that prefix out to
// say it once. Any other text is kept as sent.
function withoutMarker(text, marker) {
  const prefix = marker ? `${marker.toUpperCase()} · ` : null
  return prefix && text.startsWith(prefix) ? text.slice(prefix.length) : text
}

// What the page draws, or null for no block at all: not the owner, or a feed
// without `vmUpdate` (the public feed, or an older one). A state or text the
// page doesn't know counts as unknown; a look it doesn't know as grey.
export function vmUpdateLine(vmUpdate, owner) {
  if (!owner || !vmUpdate || typeof vmUpdate !== 'object') return null
  const state = STATES.includes(vmUpdate.state) ? vmUpdate.state : 'unknown'
  if (state === 'unknown' || typeof vmUpdate.text !== 'string') return UNKNOWN
  const marker = MARKERS.includes(vmUpdate.marker) ? vmUpdate.marker : null
  return {
    state,
    look: LOOKS.includes(vmUpdate.look) ? vmUpdate.look : 'grey',
    marker,
    text: withoutMarker(vmUpdate.text, marker)
  }
}
