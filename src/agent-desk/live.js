// The live parts of the agent desk page: role states for the flow row, the
// phone list and the map. Plain functions, so they can be tested without a
// browser. Feed format: docs/agent-desk-feed.md.

// The server still calls the Secretary `assistant`; her held lines are drawn
// under her card and her phone line.
export const SECRETARY_ID = 'assistant'

// The newest subagent role. A feed from before him doesn't send him; the
// page then draws him idle (see withOptimizer and flowIds).
export const OPTIMIZER_ID = 'platform-optimizer'

// What the page knows about each role: its name on the page, a shorter
// `mapName` where the name is too long for a map tile, and the line under it
// in the flow. `id` is the agent id in the feed. The order is the flow row's,
// used only when the feed has no `map.flow`.
export const FLOW_ROLES = [
  { id: 'me', name: 'Sebastiaan', where: 'decides and merges' },
  { id: SECRETARY_ID, name: 'Secretary', where: 'agent VM' },
  { id: 'worker', name: 'Worker', where: 'subagent · agent VM' },
  { id: 'reviewer', name: 'Reviewer', where: 'subagent · agent VM' },
  { id: 'security-officer', name: 'Security officer', mapName: 'Security', where: 'subagent · agent VM' },
  { id: OPTIMIZER_ID, name: 'Platform optimizer', mapName: 'Optimizer', where: 'subagent · agent VM' },
  { id: 'builder', name: 'Builder', where: 'GitHub runners + home runner' }
]

const STATE_LABELS = { working: 'WORKING', waiting: 'WAITING', idle: 'IDLE', stale: 'STALE?' }

// The platform optimizer as a feed from before him would have sent him: on
// the right, with no news, so the map keeps four tiles on each side.
// The stand-in can go once every feed sends him.
const OPTIMIZER_STAND_IN = { id: OPTIMIZER_ID, name: 'Platform optimizer', note: 'subagent', side: 'right', state: 'idle', since: null, status: 'No news' }

// The feed's agents, with the platform optimizer added when it doesn't send him.
export function withOptimizer(agents) {
  return agents.some((a) => a.id === OPTIMIZER_ID) ? agents : [...agents, OPTIMIZER_STAND_IN]
}

const pageRole = (agent) => FLOW_ROLES.find((r) => r.id === agent.id)

// The name the page shows for an agent from the feed.
export function displayName(agent) {
  return pageRole(agent)?.name ?? agent.name
}

// The name on a map tile: the short one where the page has one.
export function mapName(agent) {
  return pageRole(agent)?.mapName ?? displayName(agent)
}

// The state the page draws. Sebastiaan is always `waiting` in the feed, but
// only glows amber when something actually waits for him. Anything unknown
// is drawn as idle rather than guessed at.
export function liveState(agent, waitingCount = 0) {
  const state = agent?.state
  if (state === 'waiting') return waitingCount > 0 ? 'waiting' : 'idle'
  return state in STATE_LABELS ? state : 'idle'
}

// The flow's agent ids, left to right: the feed's `map.flow`, so a new role
// shows up by itself; an older feed without it gets the page's own list. A
// flow from before the platform optimizer gets him before the builder, as
// the feed puts him; that step can go once every feed sends him.
function flowIds(map) {
  if (!Array.isArray(map.flow) || !map.flow.length) return FLOW_ROLES.map((r) => r.id)
  if (map.flow.includes(OPTIMIZER_ID)) return map.flow
  const builder = map.flow.indexOf('builder')
  if (builder < 0) return [...map.flow, OPTIMIZER_ID]
  return [...map.flow.slice(0, builder), OPTIMIZER_ID, ...map.flow.slice(builder)]
}

// One card per role for the flow row. A role the feed lists but doesn't
// describe is drawn as idle; an id neither knows is left out. `fedIn` marks a
// working role, so the connector into it shows a light running along it.
export function flowCards(map, waitingCount = 0) {
  const agents = withOptimizer(map.agents)
  return flowIds(map)
    .map((id) => ({ id, agent: agents.find((a) => a.id === id), role: FLOW_ROLES.find((r) => r.id === id) }))
    .filter(({ agent, role }) => agent || role)
    .map(({ id, agent, role }, i) => {
      const state = liveState(agent, waitingCount)
      return {
        id,
        name: role?.name ?? agent.name,
        where: role?.where ?? agent.note ?? '',
        state,
        label: STATE_LABELS[state],
        doing: agent?.status ?? 'idle',
        since: agent?.since ?? null,
        fedIn: i > 0 && state === 'working'
      }
    })
}

// The phone's stand-in for the map: one line per role, the flow first, then
// the agents outside it (the PA), each with its full status.
export function roleLines(map, waitingCount = 0) {
  const flow = flowCards(map, waitingCount).map((c) => ({ id: c.id, name: c.name, state: c.state, status: c.doing }))
  const others = map.agents
    .filter((a) => !flow.some((c) => c.id === a.id))
    .map((a) => ({ id: a.id, name: displayName(a), state: liveState(a, waitingCount), status: a.status ?? '' }))
  return [...flow, ...others]
}

// The repo the worker last started working in, from the feed's `recent`
// agent events (the feed has no separate field for it), or null.
export function workerRepoName(recent) {
  const valid = (recent ?? []).filter((e) => typeof e?.text === 'string' && !Number.isNaN(Date.parse(e.at)))
  const last = valid.filter((e) => e.who === 'worker').sort((a, b) => Date.parse(b.at) - Date.parse(a.at))[0]
  return last?.text.match(/^started working in (.+)$/)?.[1] ?? null
}
