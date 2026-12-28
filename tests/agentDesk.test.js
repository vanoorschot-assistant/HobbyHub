import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { FEED_URL, STREAM_URL, ago, clock, dayClock, fetchFeed, livePill, parseFeed, percent } from '../src/agent-desk/useAgentDesk'
import { mockFeed } from '../src/agent-desk/mock'

const NOW = Date.parse('2026-12-16T12:00:00Z')
const minsAgo = (m) => new Date(NOW - m * 60_000).toISOString()

describe('ago', () => {
  it('says just now under a minute', () => {
    expect(ago(minsAgo(0.5), NOW)).toBe('just now')
  })
  it('counts minutes, hours and days', () => {
    expect(ago(minsAgo(12), NOW)).toBe('12 min ago')
    expect(ago(minsAgo(150), NOW)).toBe('3 h ago')
    expect(ago(minsAgo(3 * 24 * 60), NOW)).toBe('3 days ago')
  })
  it('never goes negative for times slightly in the future', () => {
    expect(ago(minsAgo(-1), NOW)).toBe('just now')
  })
})

describe('percent', () => {
  it('shows a dash until there is data', () => {
    expect(percent(99.9)).toBe('99.9%')
    expect(percent(0)).toBe('0%')
    expect(percent(null)).toBe('—')
  })
})

describe('clock', () => {
  it('gives hours and minutes', () => {
    expect(clock('2026-12-16T12:05:00Z')).toMatch(/^\d{2}:\d{2}$/)
  })
})

describe('parseFeed', () => {
  it('accepts both mock feeds', () => {
    expect(parseFeed(mockFeed('public')).viewer).toBe('public')
    expect(parseFeed(mockFeed('owner')).viewer).toBe('owner')
  })
  it('accepts a feed without usage, as the public feed is', () => {
    const { usage: _usage, ...rest } = mockFeed('owner')
    expect(parseFeed(rest)).toBe(rest)
  })
  it('refuses another version', () => {
    expect(() => parseFeed({ ...mockFeed(), version: 2 })).toThrow('unknown feed version')
    expect(() => parseFeed(null)).toThrow()
  })
  it('refuses a feed with a missing part', () => {
    const { map: _map, ...rest } = mockFeed()
    expect(() => parseFeed(rest)).toThrow('missing map')
  })
})

describe('fetchFeed', () => {
  it('asks the feed URL without caching and returns the feed', async () => {
    const fetchImpl = vi.fn().mockResolvedValue({ ok: true, json: async () => mockFeed() })
    const feed = await fetchFeed(fetchImpl)
    expect(fetchImpl).toHaveBeenCalledWith(FEED_URL, expect.objectContaining({ cache: 'no-store' }))
    expect(feed.version).toBe(1)
  })
  it('throws on an error answer, so the page can hide the desk', async () => {
    const fetchImpl = vi.fn().mockResolvedValue({ ok: false, status: 404 })
    await expect(fetchFeed(fetchImpl)).rejects.toThrow('404')
  })
})

describe('mock feed', () => {
  it('hides private names in the public feed', () => {
    for (const scene of ['busy', 'quiet']) {
      const text = JSON.stringify(mockFeed('public', scene))
      for (const secret of ['link-pilot', 'webserver', 'assistant#', 'in assistant', 'VM 102', 'Example task A', 'Example task C']) {
        expect(text).not.toContain(secret)
      }
    }
    expect(mockFeed('public').waiting).toEqual([])
  })
  it('has the new feed fields in both scenes', () => {
    for (const scene of ['busy', 'quiet']) {
      const feed = parseFeed(mockFeed('owner', scene))
      expect(Array.isArray(feed.recent)).toBe(true)
      expect(feed.map.flow).toContain('security-officer')
      expect(feed.map.agents.some((a) => a.id === 'security-officer')).toBe(true)
      for (const a of feed.map.agents) expect(a).toHaveProperty('since')
    }
    expect(mockFeed('owner', 'quiet').waiting).toEqual([])
  })
  it('sends usage, with the plan limits, in the owner feed only, as the server does', () => {
    for (const scene of ['busy', 'quiet']) {
      const { usage } = mockFeed('owner', scene)
      expect(usage.days.length).toBeGreaterThan(0)
      expect(usage.limits).toHaveProperty('asOf')
      expect(mockFeed('public', scene)).not.toHaveProperty('usage')
    }
  })
  it('sends the VM 100 update state in the owner feed only, as the server does', () => {
    expect(mockFeed('owner').vmUpdate).toMatchObject({ state: 'waiting', look: 'amber' })
    expect(mockFeed('owner', 'quiet').vmUpdate).toMatchObject({ state: 'unknown', look: 'grey' })
    for (const scene of ['busy', 'quiet']) expect(mockFeed('public', scene)).not.toHaveProperty('vmUpdate')
  })
  it('shows them in the owner feed', () => {
    const owner = mockFeed('owner')
    expect(JSON.stringify(owner)).toContain('link-pilot')
    expect(owner.waiting.length).toBeGreaterThan(0)
    expect(owner.waiting.every((w) => typeof w.kind === 'string')).toBe(true)
    expect(owner.waiting.some((w) => w.url === null)).toBe(true)
  })
})

describe('loading the desk', () => {
  const doc = { visibilityState: 'visible', addEventListener: vi.fn(), removeEventListener: vi.fn() }

  async function setup(fetchImpl) {
    const mod = await import('../src/agent-desk/useAgentDesk')
    vi.stubGlobal('document', doc)
    vi.stubGlobal('fetch', fetchImpl)
    mod.resetDesk()
    return mod
  }

  it('loads the feed and marks it ok', async () => {
    const { load, deskState } = await setup(vi.fn().mockResolvedValue({ ok: true, json: async () => mockFeed() }))
    await load()
    expect(deskState.state.value).toBe('ok')
    expect(deskState.feed.value.version).toBe(1)
  })

  it('marks an error when there is no feed', async () => {
    const { load, deskState } = await setup(vi.fn().mockResolvedValue({ ok: false, status: 404 }))
    await load()
    expect(deskState.state.value).toBe('error')
    expect(deskState.feed.value).toBeNull()
  })

  it('keeps the last good feed when a refresh fails', async () => {
    const fetchImpl = vi
      .fn()
      .mockResolvedValueOnce({ ok: true, json: async () => mockFeed() })
      .mockResolvedValueOnce({ ok: false, status: 502 })
    const { load, deskState } = await setup(fetchImpl)
    await load()
    await load()
    expect(deskState.state.value).toBe('ok')
    expect(deskState.feed.value).not.toBeNull()
  })

  it('starts once for several users, refreshes every minute and stops after the last', async () => {
    vi.useFakeTimers()
    const fetchImpl = vi.fn().mockResolvedValue({ ok: true, json: async () => mockFeed() })
    const { startDesk, stopDesk } = await setup(fetchImpl)
    doc.addEventListener.mockClear()
    doc.removeEventListener.mockClear()

    startDesk()
    startDesk()
    expect(fetchImpl).toHaveBeenCalledTimes(1)
    expect(doc.addEventListener).toHaveBeenCalledTimes(1)

    await vi.advanceTimersByTimeAsync(60_000)
    expect(fetchImpl).toHaveBeenCalledTimes(2)

    // a hidden tab doesn't refresh
    doc.visibilityState = 'hidden'
    await vi.advanceTimersByTimeAsync(60_000)
    expect(fetchImpl).toHaveBeenCalledTimes(2)

    // coming back to the tab refreshes at once
    doc.visibilityState = 'visible'
    const onVisibility = doc.addEventListener.mock.calls[0][1]
    onVisibility()
    expect(fetchImpl).toHaveBeenCalledTimes(3)

    stopDesk()
    expect(doc.removeEventListener).not.toHaveBeenCalled()
    stopDesk()
    expect(doc.removeEventListener).toHaveBeenCalledTimes(1)
    await vi.advanceTimersByTimeAsync(120_000)
    expect(fetchImpl).toHaveBeenCalledTimes(3)
    vi.useRealTimers()
  })

  it('without EventSource in the browser, says reconnecting and keeps polling', async () => {
    vi.useFakeTimers()
    vi.stubGlobal('EventSource', undefined)
    const fetchImpl = vi.fn().mockResolvedValue({ ok: true, json: async () => mockFeed() })
    const { startDesk, stopDesk, deskState } = await setup(fetchImpl)
    try {
      startDesk()
      expect(deskState.connection.value).toBe('reconnecting')
      expect(fetchImpl).toHaveBeenCalledTimes(1)
      await vi.advanceTimersByTimeAsync(60_000)
      expect(fetchImpl).toHaveBeenCalledTimes(2)
      expect(fetchImpl).toHaveBeenLastCalledWith(FEED_URL, expect.anything())
    } finally {
      stopDesk()
      vi.unstubAllGlobals()
      vi.useRealTimers()
    }
  })
})

// A stand-in for the browser's EventSource that the test drives by hand.
class FakeEventSource {
  static instances = []
  constructor(url) {
    this.url = url
    this.readyState = 0
    this.handlers = {}
    FakeEventSource.instances.push(this)
  }
  addEventListener(type, handler) {
    ;(this.handlers[type] ??= []).push(handler)
  }
  emit(type, data) {
    for (const handler of this.handlers[type] ?? []) handler({ data })
  }
  close() {
    this.readyState = 2
    this.closed = true
  }
}

describe('the live stream', () => {
  const doc = { visibilityState: 'visible', addEventListener: vi.fn(), removeEventListener: vi.fn() }
  const feedJson = (status) => JSON.stringify({ ...mockFeed(), status: { state: 'working', text: status } })
  let fetchImpl
  let mod

  beforeEach(async () => {
    vi.useFakeTimers()
    FakeEventSource.instances = []
    fetchImpl = vi.fn().mockResolvedValue({ ok: true, json: async () => mockFeed() })
    vi.stubGlobal('document', doc)
    vi.stubGlobal('fetch', fetchImpl)
    vi.stubGlobal('EventSource', FakeEventSource)
    mod = await import('../src/agent-desk/useAgentDesk')
    mod.resetDesk()
    mod.startDesk()
    await vi.advanceTimersByTimeAsync(0)
  })

  afterEach(() => {
    mod.stopDesk()
    vi.unstubAllGlobals()
    vi.useRealTimers()
  })

  const stream = () => FakeEventSource.instances.at(-1)

  it('paints from feed.json first, then opens the stream', () => {
    expect(fetchImpl).toHaveBeenCalledTimes(1)
    expect(stream().url).toBe(STREAM_URL)
    expect(mod.deskState.connection.value).toBe('connecting')
  })

  it('goes live on a stream message, uses its feed and stops polling', async () => {
    stream().emit('feed', feedJson('from the stream'))
    expect(mod.deskState.connection.value).toBe('live')
    expect(mod.deskState.feed.value.status.text).toBe('from the stream')
    await vi.advanceTimersByTimeAsync(180_000)
    expect(fetchImpl).toHaveBeenCalledTimes(1)
  })

  it('polls every minute while the stream is down, and stops once it is back', async () => {
    stream().emit('feed', feedJson('live'))
    stream().emit('error')
    expect(mod.deskState.connection.value).toBe('reconnecting')
    await vi.advanceTimersByTimeAsync(60_000)
    expect(fetchImpl).toHaveBeenCalledTimes(2)
    await vi.advanceTimersByTimeAsync(60_000)
    expect(fetchImpl).toHaveBeenCalledTimes(3)

    stream().emit('feed', feedJson('back'))
    expect(mod.deskState.connection.value).toBe('live')
    await vi.advanceTimersByTimeAsync(120_000)
    expect(fetchImpl).toHaveBeenCalledTimes(3)
  })

  it('uses a stream message without usage, as the public stream sends', () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {})
    stream().emit('feed', JSON.stringify(mockFeed('public')))
    expect(warn).not.toHaveBeenCalled()
    expect(mod.deskState.connection.value).toBe('live')
    expect(mod.deskState.feed.value.viewer).toBe('public')
    expect(mod.deskState.feed.value).not.toHaveProperty('usage')
    warn.mockRestore()
  })

  it('does not let a slower feed.json answer overwrite a newer stream feed', async () => {
    let answer
    fetchImpl.mockReturnValueOnce(new Promise((resolve) => (answer = resolve)))
    const pending = mod.load()
    stream().emit('feed', feedJson('newer'))
    answer({ ok: true, json: async () => mockFeed() })
    await pending
    expect(mod.deskState.feed.value.status.text).toBe('newer')
  })

  it('opens a new stream when the browser gave up on the old one', async () => {
    const first = stream()
    first.readyState = 2
    first.emit('error')
    await vi.advanceTimersByTimeAsync(60_000)
    expect(first.closed).toBe(true)
    expect(FakeEventSource.instances).toHaveLength(2)
  })

  it('keeps the last good feed when a stream message is broken', () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {})
    stream().emit('feed', feedJson('good'))
    stream().emit('feed', 'not json')
    stream().emit('feed', JSON.stringify({ version: 2 }))
    expect(mod.deskState.feed.value.status.text).toBe('good')
    expect(warn).toHaveBeenCalledTimes(2)
    warn.mockRestore()
  })

  it('closes the stream when the last user leaves', () => {
    const open = stream()
    mod.stopDesk()
    expect(open.closed).toBe(true)
    expect(mod.deskState.connection.value).toBe('connecting')
    mod.startDesk() // balance the stopDesk in afterEach
  })
})

describe('livePill', () => {
  it('says LIVE only while the stream delivers', () => {
    expect(livePill('live')).toEqual({ live: true, text: 'LIVE' })
    expect(livePill('reconnecting')).toEqual({ live: false, text: 'reconnecting' })
    expect(livePill('connecting')).toEqual({ live: false, text: 'connecting' })
  })
})

describe('dayClock', () => {
  it('gives the time today and adds the weekday on another day', () => {
    const now = Date.parse('2026-12-16T12:00:00')
    expect(dayClock(new Date(now + 60 * 60_000).toISOString(), now)).toMatch(/^\d{2}:\d{2}$/)
    expect(dayClock(new Date(now + 3 * 24 * 60 * 60_000).toISOString(), now)).toMatch(/^Sat \d{2}:\d{2}$/)
  })
})
