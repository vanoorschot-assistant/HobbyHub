import { onBeforeUnmount, onMounted, ref } from 'vue'

// One URL for both views. The server decides what it returns: the public,
// redacted feed on sebaslive.xyz, the full feed on ops.sebaslive.xyz (behind
// Cloudflare Access). The page never filters private data itself, because
// anything sent to the browser can be read in its network tab.
export const FEED_URL = '/api/agent-desk/feed.json'

// Live updates arrive over this Server-Sent Events stream (same rule: the
// server decides what is in it). Format: docs/agent-desk-feed.md.
export const STREAM_URL = '/api/agent-desk/stream'

// While the stream is down, feed.json is fetched this often instead.
const POLL_MS = 60_000

// Fetches and checks the feed. Throws when it can't be used, so the caller can
// fall back (the homepage card hides, /agents says the desk is offline).
export async function fetchFeed(fetchImpl = globalThis.fetch) {
  const res = await fetchImpl(FEED_URL, { headers: { Accept: 'application/json' }, cache: 'no-store' })
  if (!res.ok) throw new Error(`feed answered ${res.status}`)
  return parseFeed(await res.json())
}

export function parseFeed(data) {
  if (data?.version !== 1) throw new Error('unknown feed version')
  // No `usage` here: only the owner feed has it, usage numbers are not for public view.
  for (const key of ['status', 'stats', 'map', 'activity', 'health']) {
    if (!data[key]) throw new Error(`feed is missing ${key}`)
  }
  return data
}

// Shared by the homepage card and the /agents page, so they make one request
// and open one stream.
const feed = ref(null)
const state = ref('idle') // idle | loading | ok | error
const connection = ref('connecting') // connecting | live | reconnecting
let users = 0
let timer = null
let source = null

// The mock settings in dev: ?viewer=owner, ?scene=quiet, ?live=0.
function mockParams() {
  const query = new URLSearchParams(window.location.search)
  return {
    viewer: query.get('viewer') === 'owner' ? 'owner' : 'public',
    scene: query.get('scene') === 'quiet' ? 'quiet' : 'busy',
    live: query.get('live') !== '0'
  }
}

export async function load() {
  if (state.value === 'idle') state.value = 'loading'
  try {
    // __AGENT_DESK_MOCK__ is a build-time constant (vite.config.js); written
    // inline so the bundler can drop this branch and the mock file.
    // eslint-disable-next-line no-undef
    if (__AGENT_DESK_MOCK__) {
      const { mockFeed } = await import('./mock.js')
      const { viewer, scene } = mockParams()
      feed.value = mockFeed(viewer, scene)
    } else {
      const next = await fetchFeed()
      // The stream may have delivered a newer feed while this request ran.
      if (connection.value !== 'live' || !feed.value) feed.value = next
    }
    state.value = 'ok'
  } catch {
    // Keep the last good feed if there was one; otherwise show nothing.
    if (!feed.value) state.value = 'error'
  }
}

function onStreamFeed(event) {
  let next
  try {
    next = parseFeed(JSON.parse(event.data))
  } catch (err) {
    // One bad message shouldn't blank the page: keep the last good feed and
    // wait for the next message.
    console.warn('agent desk: ignored a stream message', err)
    return
  }
  feed.value = next
  state.value = 'ok'
  connection.value = 'live'
}

// The browser reconnects by itself after a dropped connection. After an
// error answer (e.g. 502) it gives up (readyState CLOSED); the poll tick
// opens a new stream then.
function onStreamError() {
  connection.value = 'reconnecting'
}

function openStream() {
  const EventSourceImpl = globalThis.EventSource
  if (!EventSourceImpl) {
    // A browser without EventSource only gets the minute refresh.
    connection.value = 'reconnecting'
    return
  }
  source = new EventSourceImpl(STREAM_URL)
  source.addEventListener('feed', onStreamFeed)
  source.addEventListener('error', onStreamError)
}

function closeStream() {
  source?.close()
  source = null
}

// readyState 2 is EventSource.CLOSED.
const streamGaveUp = () => source?.readyState === 2

function pollTick() {
  if (connection.value === 'live') return
  if (document.visibilityState === 'visible') void load()
  if (streamGaveUp()) {
    closeStream()
    openStream()
  }
}

function onVisibility() {
  if (document.visibilityState === 'visible' && connection.value !== 'live') void load()
}

// Ref-counted: the first user starts the first load, the stream and the
// fallback refresh; the last one to leave stops them.
export function startDesk() {
  users++
  if (users === 1) {
    void load()
    // eslint-disable-next-line no-undef
    if (__AGENT_DESK_MOCK__) {
      connection.value = mockParams().live ? 'live' : 'reconnecting'
    } else {
      openStream()
    }
    timer = setInterval(pollTick, POLL_MS)
    document.addEventListener('visibilitychange', onVisibility)
  }
  return load
}

export function stopDesk() {
  users = Math.max(0, users - 1)
  if (users === 0) {
    clearInterval(timer)
    timer = null
    closeStream()
    connection.value = 'connecting'
    document.removeEventListener('visibilitychange', onVisibility)
  }
}

export function useAgentDesk() {
  onMounted(startDesk)
  onBeforeUnmount(stopDesk)
  return { feed, state, connection }
}

// For tests: the shared state, and a way to start from scratch.
export const deskState = { feed, state, connection }
export function resetDesk() {
  feed.value = null
  state.value = 'idle'
  connection.value = 'connecting'
}

// The header pill: "LIVE" while the stream delivers, grey otherwise.
export function livePill(conn) {
  if (conn === 'live') return { live: true, text: 'LIVE' }
  return { live: false, text: conn === 'connecting' ? 'connecting' : 'reconnecting' }
}

// Uptime as shown on a tile; the feed sends null until there is data.
export function percent(value) {
  return typeof value === 'number' ? `${value}%` : '—'
}

// "12 min ago" style, from an ISO timestamp.
export function ago(iso, now = Date.now()) {
  const s = Math.max(0, Math.round((now - new Date(iso).getTime()) / 1000))
  if (s < 60) return 'just now'
  const m = Math.round(s / 60)
  if (m < 60) return `${m} min ago`
  const h = Math.round(m / 60)
  if (h < 48) return `${h} h ago`
  return `${Math.round(h / 24)} days ago`
}

// "12:31" in the visitor's own time zone.
export function clock(iso) {
  return new Date(iso).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', hour12: false })
}

// "12:31" today, "Mon 12:31" on another day (for reset times days away).
export function dayClock(iso, now = Date.now()) {
  const date = new Date(iso)
  if (date.toDateString() === new Date(now).toDateString()) return clock(iso)
  return `${date.toLocaleDateString('en-GB', { weekday: 'short' })} ${clock(iso)}`
}
