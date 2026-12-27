import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { FLOW_ROLES, mapName } from '../src/agent-desk/live'
import { AGENT_W } from '../src/agent-desk/mapLayout'

// The flow row's sums at its narrowest: 761 px wide (up to 760 px the phone
// list takes its place), minus a 15 px scrollbar. No browser in the tests, so
// the widths come from the CSS, with the font's character width as a fixed
// guess: Space Mono and the monospace fallbacks are about 0.6 em per
// character; 0.62 leaves some room.

const REM = 16
const CHAR_EM = 0.62
const NARROWEST = 761 - 15
const ROLES = FLOW_ROLES.length
// A name wraps between its words, so the longest word has to fit.
const LONGEST = Math.max(...FLOW_ROLES.flatMap((r) => r.name.split(' ')).map((w) => w.length))

const css = readFileSync(new URL('../src/components/AgentFlow.vue', import.meta.url), 'utf8')

// The declarations of one rule, by its exact selector.
function rule(selector) {
  const block = css.split(`\n${selector} {`)[1]
  if (block === undefined) throw new Error(`no rule ${selector}`)
  return block.slice(0, block.indexOf('}'))
}
const remOf = (text) => parseFloat(text) * REM
const declared = (selector, prop) => rule(selector).match(new RegExp(`${prop}: ([^;]+);`))[1].trim()

function flowCss(compact) {
  const row = compact ? '.flow-row.compact' : '.flow-row'
  const role = compact ? '.compact .role' : '.role'
  const name = compact ? '.compact .role-head b' : '.role-head b'
  return {
    connector: remOf(declared(row, '--connector-width')),
    sidePadding: remOf(declared(role, 'padding').split(/\s+/)[1]),
    nameFont: remOf(declared(name, 'font-size'))
  }
}

// The room for a name inside one card, with `roles` cards in `width` px.
function nameRoom(width, roles, { connector, sidePadding }) {
  const border = 2
  return (width - (roles - 1) * connector) / roles - 2 * sidePadding - border
}

const longestName = ({ nameFont }) => LONGEST * CHAR_EM * nameFont

describe('the flow with seven roles from 761 px wide', () => {
  it('has seven roles', () => {
    expect(ROLES).toBe(7)
  })

  it('keeps every name whole in the homepage card', () => {
    // the homepage's side padding (2rem) and the card's (1.75rem, 1 px border)
    const width = NARROWEST - 2 * 2 * REM - 2 * 1.75 * REM - 2
    const fit = flowCss(true)
    expect(nameRoom(width, ROLES, fit)).toBeGreaterThanOrEqual(longestName(fit))
  })

  it('gives a name on the desk at least the room it had with six roles', () => {
    // the desk's side padding (1.5rem); six roles had 1.5rem connectors and 1rem side padding
    const width = NARROWEST - 2 * 1.5 * REM
    const sixRoles = nameRoom(width, 6, { connector: 1.5 * REM, sidePadding: 1 * REM })
    expect(nameRoom(width, ROLES, flowCss(false))).toBeGreaterThanOrEqual(sixRoles)
  })
})

describe('the names on the map', () => {
  it('fit a map tile on one line', () => {
    // the tile's name: 0.72rem in a tile of AGENT_W with a 1.5 px border
    const map = readFileSync(new URL('../src/components/AgentMap.vue', import.meta.url), 'utf8')
    const tile = map.split('\n.agent {')[1]
    const font = remOf(tile.match(/font-size: ([^;]+);/)[1])
    const room = AGENT_W - 2 * 1.5
    for (const r of FLOW_ROLES) {
      const label = mapName(r)
      expect(label.length * CHAR_EM * font, label).toBeLessThanOrEqual(room)
    }
  })
})
