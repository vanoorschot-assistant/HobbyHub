// Positions for the agent map (AgentMap.vue), worked out from the feed's
// `map` object. Plain functions, so they can be tested without a browser.

import { displayName, liveState, workerRepoName } from './live'

// Fixed drawing size; the page lets it scroll sideways on narrow screens.
export const MAP_WIDTH = 1076
export const REPO_W = 168
export const AGENT_W = 114
export const REPO_GAP = 68
const AGENT_GAP = 70
// A task is two lines (title, status) of TASK_LINE px. Two tasks sit
// TASK_OFFSET above and below their repo, so with REPO_GAP no block touches
// the next one.
export const TASK_LINE = 15
const TASK_OFFSET = 16
// About what fits on one line of a task's text box.
export const TASK_TITLE_CHARS = 16

const COL = { left: 366, right: 600 } // agent columns (left edge)
const REPO_X = { left: 150, right: 758 } // repo boxes (left edge)
const MAX_TASKS = 2

export const sideOf = (s) => (s === 'right' ? 'right' : 'left')

// One line for a task title; the full title goes in the tooltip.
export function fitTitle(text, max = TASK_TITLE_CHARS) {
  const title = String(text ?? '')
  return title.length > max ? `${title.slice(0, max - 1)}…` : title
}

// About what fits on the status line of an agent tile.
export const AGENT_STATUS_CHARS = 16

// The feed's longer status sentences, as short labels for a map tile; the
// full sentence goes in the tile's tooltip, the flow and the phone list.
const SHORT_STATUSES = [
  // The feed says "No news"; before the change it said "No news since the
  // desk restarted". Both, so the map is right before and after a deploy.
  [/^No news( since the desk restarted)?$/, () => 'no news yet'],
  [/^No sign of life for (.+)$/, (m) => `no sign ${m[1]}`],
  [/^queued:/, () => 'queued'],
  [/^Last run failed/, () => 'last run failed'],
  [/^checking security$/, () => 'checking']
]

export function shortStatus(status) {
  const text = String(status ?? '')
  for (const [pattern, label] of SHORT_STATUSES) {
    const match = text.match(pattern)
    if (match) return fitTitle(label(match), AGENT_STATUS_CHARS)
  }
  return fitTitle(text, AGENT_STATUS_CHARS)
}

// The second worker's chair stays on the map, empty, until there is one.
const EMPTY_CHAIR = { id: 'worker2', name: 'Worker 2', side: 'right', state: 'empty', status: 'empty chair' }

export function withEmptyChair(agents) {
  return agents.some((a) => a.id === EMPTY_CHAIR.id) ? agents : [...agents, EMPTY_CHAIR]
}

export function mapHeight(map) {
  const most = Math.max(0, ...map.groups.map((g) => g.repos.length))
  const perCol = Math.max(
    map.agents.filter((a) => sideOf(a.side) === 'left').length,
    map.agents.filter((a) => sideOf(a.side) === 'right').length
  )
  return Math.max(340, most * REPO_GAP + 120, perCol * AGENT_GAP + 140)
}

// Centre y of item i out of n, stacked around the middle of the map.
export function stackY(i, n, gap, height) {
  return Math.round(height / 2 + (i - (n - 1) / 2) * gap)
}

export function curve(x1, y1, x2, y2) {
  const mx = (x1 + x2) / 2
  return `M ${x1} ${y1} C ${mx} ${y1} ${mx} ${y2} ${x2} ${y2}`
}

// `waiting`: how many tasks wait for Sebastiaan (feed `stats.waiting`);
// `recent`: the feed's agent events, to find the repo the worker is in.
export function layoutMap(map, { waiting = 0, recent = [] } = {}) {
  const allAgents = withEmptyChair(map.agents)
  const height = mapHeight({ ...map, agents: allAgents })

  const agents = []
  for (const side of ['left', 'right']) {
    const col = allAgents.filter((a) => sideOf(a.side) === side)
    col.forEach((a, i) =>
      agents.push({
        ...a,
        label: displayName(a),
        state: liveState(a, waiting),
        status: shortStatus(a.status),
        fullStatus: String(a.status ?? ''),
        side,
        x: COL[side],
        y: stackY(i, col.length, AGENT_GAP, height)
      })
    )
  }
  const agentById = Object.fromEntries(agents.map((a) => [a.id, a]))

  const repos = []
  for (const g of map.groups) {
    const side = sideOf(g.side)
    g.repos.forEach((r, i) => {
      const y = stackY(i, g.repos.length, REPO_GAP, height)
      const tasks = (r.tasks ?? []).slice(0, MAX_TASKS).map((t, j, all) => {
        let ty = y
        if (all.length > 1) ty = j === 0 ? y - TASK_OFFSET : y + TASK_OFFSET
        const x = side === 'left' ? REPO_X.left - 12 : REPO_X.right + REPO_W + 12
        return {
          ...t,
          title: String(t.text ?? ''),
          text: fitTitle(t.text),
          key: `${side}-${i}-${j}`,
          x,
          y: ty,
          textX: side === 'left' ? x - 128 : x + 12
        }
      })
      repos.push({ ...r, key: `${side}-${i}`, side, x: REPO_X[side], y, tasks, active: false })
    })
  }

  const labels = Object.fromEntries(map.groups.map((g) => [sideOf(g.side), g.label]))
  const bands = [
    { key: 'l', x: 4, y: 20, w: 326, h: height - 40, label: labels.left ?? '', align: 'end' },
    { key: 'c', x: 350, y: 44, w: 380, h: height - 88, label: 'THE DESK', align: 'center' },
    { key: 'r', x: 746, y: 20, w: 326, h: height - 40, label: labels.right ?? '', align: 'start' }
  ]

  const lines = []
  for (const r of repos) {
    const a = agentById[r.agent]
    if (a) {
      const repoEdge = r.side === 'left' ? r.x + REPO_W : r.x
      // Aim at the agent's edge that faces this repo's side of the map.
      const agentEdge = r.side === 'left' ? a.x : a.x + AGENT_W
      lines.push({ d: curve(repoEdge, r.y, agentEdge, a.y), kind: 'repo' })
    }
    for (const t of r.tasks) {
      const from = r.side === 'left' ? r.x : r.x + REPO_W
      lines.push({ d: curve(from, r.y, t.x, t.y), kind: 'repo' })
    }
  }
  for (const l of map.links ?? []) {
    const a = agentById[l.from]
    const b = agentById[l.to]
    if (!a || !b) continue
    const [p, q] = a.x <= b.x ? [a, b] : [b, a]
    lines.push({ d: curve(p.x + AGENT_W, p.y, q.x, q.y), kind: 'dashed' })
  }
  lines.push(...liveWires(agentById, repos, recent))

  return { width: MAP_WIDTH, height, agents, repos, bands, pillar: { y: 76, h: height - 152 }, lines }
}

// Between two boxes, from the edge of `a` that faces `b`.
function wire(a, aW, b, bW) {
  return a.x <= b.x ? curve(a.x + aW, a.y, b.x, b.y) : curve(a.x, a.y, b.x + bW, b.y)
}

// The repo the worker works in: the one named in its last event, or else
// the repo with a task being worked on (in the public feed a private repo's
// name doesn't match).
function workerRepo(repos, recent) {
  const name = workerRepoName(recent)
  return repos.find((r) => r.name === name) ?? repos.find((r) => r.tasks.some((t) => t.state === 'working')) ?? null
}

// Animated wires: worker → its repo while it works, reviewer ↔ worker while
// a review runs. Marks the worker's repo as active.
function liveWires(agentById, repos, recent) {
  const worker = agentById.worker
  const reviewer = agentById.reviewer
  const wires = []
  if (worker?.state === 'working') {
    const repo = workerRepo(repos, recent)
    if (repo) {
      repo.active = true
      wires.push({ d: wire(worker, AGENT_W, repo, REPO_W), kind: 'work' })
    }
  }
  if (worker && reviewer?.state === 'working') wires.push({ d: wire(reviewer, AGENT_W, worker, AGENT_W), kind: 'review' })
  return wires
}
