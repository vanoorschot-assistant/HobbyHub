import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { computed, ref } from 'vue'
import { limitLine } from '../src/agent-desk/limits'
import { NOW_TICK_MS, startTicking } from '../src/agent-desk/now'

describe('the page clock', () => {
  const START = Date.parse('2026-12-21T12:00:00Z')

  beforeEach(() => {
    vi.useFakeTimers()
    vi.setSystemTime(START)
  })

  afterEach(() => {
    vi.useRealTimers()
  })

  it('moves once a minute and stops when told', () => {
    const now = ref(Date.now())
    const stop = startTicking(now)
    expect(NOW_TICK_MS).toBe(60_000)
    vi.advanceTimersByTime(59_999)
    expect(now.value).toBe(START)
    vi.advanceTimersByTime(1)
    expect(now.value).toBe(START + 60_000)
    stop()
    vi.advanceTimersByTime(5 * 60_000)
    expect(now.value).toBe(START + 60_000)
  })

  it('drops a limit from the header once its reset time passes, without a new feed', () => {
    const limits = {
      fiveHour: { usedPct: 84, resetsAt: new Date(START + 30_000).toISOString() },
      sevenDay: { usedPct: 40, resetsAt: new Date(START + 3 * 24 * 3_600_000).toISOString() },
      asOf: new Date(START - 60_000).toISOString()
    }
    const now = ref(Date.now())
    const line = computed(() => limitLine(limits, now.value))
    const stop = startTicking(now)
    expect(line.value.bars.map((b) => b.key)).toEqual(['fiveHour', 'sevenDay'])
    vi.advanceTimersByTime(60_000)
    expect(line.value.bars.map((b) => b.key)).toEqual(['sevenDay'])
    stop()
  })
})
