import { describe, expect, it } from 'vitest'
import {
  AGENT_STATUS_CHARS,
  AGENT_W,
  MAP_WIDTH,
  REPO_GAP,
  REPO_W,
  TASK_LINE,
  TASK_TITLE_CHARS,
  curve,
  fitTitle,
  layoutMap,
  mapHeight,
  shortStatus,
  sideOf,
  stackY,
  withEmptyChair
} from '../src/agent-desk/mapLayout'
import { mockFeed } from '../src/agent-desk/mock'

const map = mockFeed('public').map
const busy = mockFeed('public')
const quiet = mockFeed('public', 'quiet')

describe('helpers', () => {
  it('treats anything but right as left', () => {
    expect(sideOf('right')).toBe('right')
    expect(sideOf('left')).toBe('left')
    expect(sideOf(undefined)).toBe('left')
  })
  it('stacks items around the middle', () => {
    expect(stackY(0, 1, 60, 400)).toBe(200)
    expect([0, 1, 2].map((i) => stackY(i, 3, 60, 400))).toEqual([140, 200, 260])
  })
  it('draws a curve from start to end', () => {
    expect(curve(0, 10, 100, 50)).toBe('M 0 10 C 50 10 50 50 100 50')
  })
  it('keeps a minimum height and grows with more repos', () => {
    expect(mapHeight({ groups: [], agents: [] })).toBe(340)
    const many = { groups: [{ side: 'left', repos: Array(8).fill({}) }], agents: [] }
    expect(mapHeight(many)).toBe(8 * REPO_GAP + 120)
  })
  it('keeps short titles and cuts long ones to one line', () => {
    expect(fitTitle('Example task E')).toBe('Example task E')
    expect(fitTitle('Example task D, with a long title')).toBe('Example task D,…')
    expect(fitTitle('Example task D, with a long title')).toHaveLength(TASK_TITLE_CHARS)
    expect(fitTitle(undefined)).toBe('')
  })
  it('gives a map tile a short status label', () => {
    // the feed's new text, and its old one until the feed is deployed
    expect(shortStatus('No news')).toBe('no news yet')
    expect(shortStatus('No news since the desk restarted')).toBe('no news yet')
    // only those two: another status that starts the same is shown as it is
    expect(shortStatus('No newsletter')).toBe('No newsletter')
    expect(shortStatus('No sign of life for 35 min')).toBe('no sign 35 min')
    expect(shortStatus('queued: your comment on HobbyHub#901 (01:07), starts at the next doorbell run')).toBe('queued')
    expect(shortStatus('Last run failed')).toBe('last run failed')
    expect(shortStatus('checking security')).toBe('checking')
    expect(shortStatus('a status nobody planned for')).toBe('a status nobody planned for'.slice(0, AGENT_STATUS_CHARS - 1) + '…')
    expect(shortStatus('idle 12 min')).toBe('idle 12 min')
    expect(shortStatus(undefined)).toBe('')
  })
  it('adds the empty chair for a second worker once', () => {
    const agents = withEmptyChair([{ id: 'worker' }])
    expect(agents.map((a) => a.id)).toEqual(['worker', 'worker2'])
    expect(agents[1].state).toBe('empty')
    expect(withEmptyChair(agents)).toHaveLength(2)
  })
})

describe('layoutMap', () => {
  const out = layoutMap(map)

  it('keeps everything inside the drawing', () => {
    expect(out.width).toBe(MAP_WIDTH)
    for (const r of out.repos) {
      expect(r.x).toBeGreaterThanOrEqual(0)
      expect(r.x + REPO_W).toBeLessThanOrEqual(MAP_WIDTH)
      expect(r.y).toBeGreaterThan(0)
      expect(r.y).toBeLessThan(out.height)
    }
    for (const a of out.agents) {
      expect(a.x + AGENT_W).toBeLessThanOrEqual(MAP_WIDTH)
    }
  })

  it('puts each side on its own side', () => {
    const left = out.repos.filter((r) => r.side === 'left')
    const right = out.repos.filter((r) => r.side === 'right')
    expect(left.length).toBe(4)
    expect(right.length).toBe(3)
    expect(Math.max(...left.map((r) => r.x))).toBeLessThan(Math.min(...right.map((r) => r.x)))
  })

  it('draws one line per repo with a known agent, per task, and per link', () => {
    const repoLines = out.repos.filter((r) => out.agents.some((a) => a.id === r.agent)).length
    const taskLines = out.repos.reduce((n, r) => n + r.tasks.length, 0)
    expect(out.lines.filter((l) => l.kind === 'repo').length).toBe(repoLines + taskLines)
    expect(out.lines.filter((l) => l.kind === 'dashed').length).toBe(map.links.length)
  })

  it('draws at most two tasks per repo, spread around the repo', () => {
    const busy = {
      ...map,
      groups: [{ side: 'right', label: 'X', repos: [{ name: 'r', agent: 'nobody', tasks: [{}, {}, {}] }] }]
    }
    const [repo] = layoutMap(busy).repos
    expect(repo.tasks).toHaveLength(2)
    expect(repo.tasks[0].y).toBeLessThan(repo.y)
    expect(repo.tasks[1].y).toBeGreaterThan(repo.y)
  })

  it('skips links to agents that are not on the map', () => {
    const odd = { ...map, links: [{ from: 'ghost', to: 'pa' }] }
    expect(layoutMap(odd).lines.some((l) => l.kind === 'dashed')).toBe(false)
  })

  it('uses the group labels on the bands', () => {
    expect(out.bands.map((b) => b.label)).toEqual(['PUBLIC REPOS', 'THE DESK', 'PRIVATE REPOS'])
  })

  it('keeps task text blocks from overlapping, even with many repos full of long titles', () => {
    const long = { text: 'A very long task title that used to wrap onto three lines', status: 'open', state: 'idle' }
    const crowded = {
      ...map,
      groups: [{ side: 'right', label: 'X', repos: Array.from({ length: 6 }, (_, i) => ({ name: `r${i}`, agent: 'x', tasks: [long, long] })) }]
    }
    const tasks = layoutMap(crowded).repos.flatMap((r) => r.tasks)
    const tops = tasks.map((t) => t.y - TASK_LINE).sort((a, b) => a - b)
    // each block is two lines high
    for (let i = 1; i < tops.length; i++) expect(tops[i] - tops[i - 1]).toBeGreaterThanOrEqual(2 * TASK_LINE)
    for (const t of tasks) {
      expect(t.text.length).toBeLessThanOrEqual(TASK_TITLE_CHARS)
      expect(t.title).toBe(long.text)
    }
  })
})

describe('layoutMap, live', () => {
  const agent = (out, id) => out.agents.find((a) => a.id === id)

  it('names the assistant Secretary and keeps the empty chair', () => {
    const out = layoutMap(busy.map)
    expect(agent(out, 'assistant').label).toBe('Secretary')
    expect(agent(out, 'worker2').state).toBe('empty')
  })

  it('puts the security officer on the map', () => {
    expect(agent(layoutMap(busy.map), 'security-officer').label).toBe('Security')
  })

  it('keeps the short label on the tile and the full status beside it', () => {
    const secretary = agent(layoutMap(quiet.map), 'assistant')
    expect(secretary.status).toBe('no news yet')
    expect(secretary.fullStatus).toBe('No news')
  })

  it('shows Sebastiaan amber only when something waits', () => {
    expect(agent(layoutMap(busy.map, { waiting: 2 }), 'me').state).toBe('waiting')
    expect(agent(layoutMap(quiet.map, { waiting: 0 }), 'me').state).toBe('idle')
  })

  it('wires the working worker to the repo from its last event', () => {
    const out = layoutMap(busy.map, { recent: busy.recent })
    expect(out.lines.filter((l) => l.kind === 'work')).toHaveLength(1)
    expect(out.repos.filter((r) => r.active).map((r) => r.name)).toEqual(['HobbyHub'])
  })

  it('falls back to the repo with a working task when the name is hidden', () => {
    const recent = [{ at: '2026-12-18T07:00:00Z', who: 'worker', text: 'started working in a private repo' }]
    const out = layoutMap(busy.map, { recent })
    expect(out.repos.filter((r) => r.active).map((r) => r.name)).toEqual(['private repo'])
  })

  it('draws the review wire only while the reviewer works', () => {
    expect(layoutMap(busy.map).lines.filter((l) => l.kind === 'review')).toHaveLength(1)
    expect(layoutMap(quiet.map).lines.some((l) => l.kind === 'review' || l.kind === 'work')).toBe(false)
  })
})
