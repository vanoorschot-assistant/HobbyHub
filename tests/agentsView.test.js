import { readFileSync } from 'node:fs'
import { beforeEach, describe, expect, it } from 'vitest'
import { createSSRApp, h } from 'vue'
import { renderToString } from 'vue/server-renderer'
import AgentsView from '../src/views/AgentsView.vue'
import { mockFeed } from '../src/agent-desk/mock'
import { deskState, resetDesk } from '../src/agent-desk/useAgentDesk'

// The page renders on the server here (no browser in the tests); the shared
// feed is set by hand, as the stream would.

// Stand-in for vue-router's link: the page only uses it to link home.
const RouterLink = {
  props: ['to'],
  setup(props, { slots }) {
    return () => h('a', { href: props.to }, slots.default?.())
  }
}

async function render(feed) {
  deskState.feed.value = feed
  deskState.state.value = 'ok'
  const app = createSSRApp(AgentsView)
  app.component('RouterLink', RouterLink)
  // Without the scoped-style attributes, so the tests read like the template.
  return (await renderToString(app)).replace(/ data-v-[0-9a-f]+/g, '')
}

const count = (html, text) => html.split(text).length - 1

// How many elements carry all these classes, in any order.
function withClasses(html, ...names) {
  return [...html.matchAll(/class="([^"]*)"/g)].filter((m) => names.every((n) => m[1].split(' ').includes(n))).length
}
// The address of each docs button on the page.
const docsButtons = (html) => [...html.matchAll(/<a href="([^"]*)" class="docs-button"/g)].map((m) => m[1])
const inMinutes = (m) => new Date(Date.now() + m * 60_000).toISOString()

function ownerWith(changes) {
  const feed = mockFeed('owner')
  return { ...feed, ...changes, usage: { ...feed.usage, ...changes.usage } }
}

beforeEach(resetDesk)

describe('the page, top to bottom', () => {
  it('draws the sections in the agreed order for the owner: header, next step, map, flow, tiles, the rest', async () => {
    const html = await render(mockFeed('owner'))
    const order = [
      'class="desk-top"',
      'class="limits"',
      'aria-label="Server"',
      'Your next step',
      'aria-label="Overview"',
      'aria-label="The flow"',
      'aria-label="Numbers"',
      'ACTIVITY',
      'TOKENS PER DAY'
    ].map((marker) => html.indexOf(marker))
    expect(order.every((i) => i >= 0)).toBe(true)
    expect([...order].sort((a, b) => a - b)).toEqual(order)
  })

  it('draws the flow cards without a visible heading', async () => {
    const html = await render(mockFeed('owner'))
    const flow = html.slice(html.indexOf('aria-label="The flow"'), html.indexOf('aria-label="Numbers"'))
    expect(flow).toContain('<b>Security')
    expect(flow).not.toMatch(/<h\d/)
    // only the screen-reader label says "The flow", no text on the page
    expect(html).not.toMatch(/>\s*the flow\s*</i)
  })

  it('no longer draws the parts that are gone', async () => {
    const html = await render(mockFeed('owner'))
    for (const gone of ['WHAT JUST HAPPENED', 'ONE TASK', 'RIGHT NOW', 'Waiting on you', 'status-pill', 'by repo']) {
      expect(html).not.toContain(gone)
    }
  })

  it('says what the token numbers count', async () => {
    const html = await render(mockFeed('owner'))
    expect(html).toContain('agent VM only')
    expect(html).toContain('Chats in the Claude app and sessions on the PC are not counted.')
  })

  it('shows the security officer in the overview and the flow', async () => {
    const html = await render(mockFeed('public'))
    // the map tile, the map's screen-reader list, the phone list and the flow card
    expect(count(html, '<b>Security')).toBeGreaterThanOrEqual(3)
    expect(html).toContain('<li>Security officer: idle 1 h</li>')
    expect(html).toContain('title="Security officer: idle 1 h"')
  })

  // The platform optimizer's state class on the map tile, the flow card and
  // the phone line, in any class order.
  function optimizerStates(html) {
    const state = (pattern, kind) => html.match(pattern)?.[1].split(' ').find((c) => c !== kind)
    return {
      map: state(/<div class="([^"]+)" title="[^"]*" style="[^"]*"><b>Optimizer</, 'agent'),
      flow: state(/<li class="([^"]+)"><div class="role-head"><b>Platform optimizer</, 'role'),
      phone: state(/<li class="([^"]+)"><b>Platform optimizer</, 'role-line')
    }
  }

  it('shows the platform optimizer working in the map, the phone list and the flow', async () => {
    const html = await render(mockFeed('public'))
    expect(optimizerStates(html)).toEqual({ map: 'working', flow: 'working', phone: 'working' })
    // the short name on the tile, the full one in its tooltip and the screen-reader list
    expect(html).toContain('title="Platform optimizer: looking over the factory"')
    expect(html).toContain('<span class="agent-status">looking over</span>')
    expect(html).toContain('<li>Platform optimizer: looking over the factory</li>')
  })

  it('shows the platform optimizer idle, with no news, while the feed does not send him yet', async () => {
    const feed = mockFeed('public')
    const map = { ...feed.map, flow: feed.map.flow.filter((id) => id !== 'platform-optimizer'), agents: feed.map.agents.filter((a) => a.id !== 'platform-optimizer') }
    const html = await render({ ...feed, map })
    expect(optimizerStates(html)).toEqual({ map: 'idle', flow: 'idle', phone: 'idle' })
    expect(html).toContain('title="Platform optimizer: No news"')
    expect(html).toContain('<li>Platform optimizer: No news</li>')
    // the map keeps four tiles on each side
    expect(withClasses(html, 'agent')).toBe(8)
  })
})

describe('the public view', () => {
  it('has the same parts without next steps and limits', async () => {
    const html = await render(mockFeed('public'))
    expect(html).not.toContain('Your next step')
    expect(html).not.toContain('class="limits"')
    expect(html).toContain('aria-label="Overview"')
    expect(html).toContain('aria-label="The flow"')
  })

  it('draws no usage numbers: the feed has no usage, so no tokens panel and no limits', async () => {
    const feed = mockFeed('public')
    expect(feed).not.toHaveProperty('usage')
    const html = await render(feed)
    expect(html).toContain('ACTIVITY')
    expect(html).not.toContain('TOKENS PER DAY')
    expect(html).not.toContain('class="panel tokens"')
    expect(html).not.toMatch(/tokens/i)
    expect(html).not.toContain('class="limits"')
  })

  it('keeps the sessions count in the middle of the flow', async () => {
    const feed = mockFeed('public')
    const html = await render({ ...feed, map: { ...feed.map, pillar: { ...feed.map.pillar, sessions: 4321 } } })
    expect(html).toContain('4321 sessions')
  })

  it('has one docs button at the top, to the public docs on sebaslive.xyz, and no footnote link', async () => {
    const html = await render(mockFeed('public'))
    expect(docsButtons(html)).toEqual(['https://sebaslive.xyz/docs/'])
    expect(html.indexOf('class="docs-button"')).toBeLessThan(html.indexOf('aria-label="Server"'))
    expect(html).not.toContain('tech-docs-link')
    expect(html).not.toContain('technical docs')
  })
})

describe('the docs button', () => {
  it('sits next to the live pill with the same icon and text in both views', async () => {
    for (const viewer of ['public', 'owner']) {
      const html = await render(mockFeed(viewer))
      const pills = html.slice(html.indexOf('class="pills"'), html.indexOf('</header>'))
      expect(pills.indexOf('class="live-pill')).toBeGreaterThanOrEqual(0)
      expect(pills.indexOf('class="live-pill')).toBeLessThan(pills.indexOf('class="docs-button"'))
      expect(pills).toMatch(/class="docs-button"><span class="material-symbols-outlined" aria-hidden="true">menu_book<\/span>System docs\s*<\/a>/)
    }
  })

  it('goes to the private system docs for the owner, never to the public ones', async () => {
    const html = await render(mockFeed('owner'))
    expect(docsButtons(html)).toEqual(['/docs/'])
    expect(html).not.toContain('https://sebaslive.xyz/docs/')
  })
})

describe('the owner view', () => {
  it('draws the tokens per day, one bar per day, and the limits line', async () => {
    const feed = mockFeed('owner')
    const html = await render(feed)
    expect(html).toContain('TOKENS PER DAY')
    expect(withClasses(html, 'bar')).toBe(feed.usage.days.length)
    expect(count(html, 'class="limit-name"')).toBe(2)
  })
})

describe('the limits line', () => {
  it('is left out when the feed has no limits', async () => {
    const { limits: _limits, ...usage } = mockFeed('owner').usage
    const html = await render({ ...mockFeed('owner'), usage })
    expect(html).not.toContain('class="limits"')
    expect(html).not.toContain('limit-track')
  })

  it('leaves out the bar of an unknown limit', async () => {
    const html = await render(ownerWith({ usage: { limits: { fiveHour: null, sevenDay: { usedPct: 40, resetsAt: inMinutes(600) }, asOf: inMinutes(-5) } } }))
    expect(count(html, 'class="limit-name"')).toBe(1)
    expect(html).toContain('>week<')
    expect(html).not.toContain('5 hours')
    expect(html).toContain('as of')
  })

  it('is left out when both limits are unknown or past their reset', async () => {
    for (const limits of [
      { fiveHour: null, sevenDay: null, asOf: null },
      { fiveHour: { usedPct: 50, resetsAt: inMinutes(-1) }, sevenDay: { usedPct: 20, resetsAt: inMinutes(-60) }, asOf: inMinutes(-300) }
    ]) {
      const html = await render(ownerWith({ usage: { limits } }))
      expect(html).not.toContain('class="limits"')
    }
  })

  it('turns a bar amber from 80%', async () => {
    const html = await render(
      ownerWith({ usage: { limits: { fiveHour: { usedPct: 80, resetsAt: inMinutes(60) }, sevenDay: { usedPct: 79, resetsAt: inMinutes(600) }, asOf: null } } })
    )
    expect(withClasses(html, 'limit', 'high')).toBe(1)
    expect(withClasses(html, 'limit', 'ok')).toBe(1)
    expect(html).not.toContain('as of')
  })
})

describe('your next step', () => {
  const row = (title, url, action = 'Open PR') => ({ kind: 'open', title, meta: 'meta', at: inMinutes(-10), url, action })

  it('draws a button only for an https link', async () => {
    const html = await render(
      ownerWith({
        waiting: [
          row('no link', null, null),
          row('script', 'javascript:alert(1)'),
          row('plain http', 'http://example.com/'),
          row('relative', '/agents'),
          row('good', 'https://github.com/vanoorschot-dev/HobbyHub/pull/901')
        ]
      })
    )
    expect(withClasses(html, 'step', 'open')).toBe(5)
    expect(withClasses(html, 'step-action')).toBe(1)
    expect(html).toContain('href="https://github.com/vanoorschot-dev/HobbyHub/pull/901"')
    expect(html).not.toContain('javascript:')
    expect(html).not.toContain('http://example.com')
  })

  it('draws "Look first" before the step\'s own button, opened without a referrer', async () => {
    const look = 'https://github.com/vanoorschot-dev/HobbyHub/actions/runs/123456/artifacts/7890'
    const pr = 'https://github.com/vanoorschot-dev/HobbyHub/pull/901'
    const step = { kind: 'step', title: 'Merge it', meta: 'meta', at: inMinutes(-10), url: pr, action: 'Open' }
    const html = await render(ownerWith({ waiting: [{ ...step, lookFirst: look }] }))
    expect(html).toContain(`<a href="${look}" class="step-action look" target="_blank" rel="noopener noreferrer">Look first</a>`)
    expect(html.indexOf(look)).toBeLessThan(html.indexOf(`href="${pr}"`))
    expect(withClasses(html, 'step-action')).toBe(2)
  })

  it('draws no "Look first" for a link of another form, also when the feed sends one', async () => {
    const step = { kind: 'step', title: 'Merge it', meta: 'meta', at: inMinutes(-10), url: null, action: null }
    const html = await render(ownerWith({ waiting: [{ ...step, lookFirst: 'https://github.com/vanoorschot-dev/HobbyHub/actions/runs/1/artifacts/2?x=1' }] }))
    expect(html).not.toContain('Look first')
    expect(withClasses(html, 'step-actions')).toBe(0)
  })

  it('has a step with a "Look first" picture in the owner sample data, none in the public one', async () => {
    expect(await render(mockFeed('owner'))).toContain('>Look first</a>')
    expect(await render(mockFeed('public'))).not.toContain('Look first')
  })

  it('draws title and meta as text, never as HTML', async () => {
    const html = await render(
      ownerWith({ waiting: [{ kind: 'answer', title: '<img src=x onerror=alert(1)>', meta: '<b>bold</b>', at: null, url: null, action: null }] })
    )
    expect(html).toContain('&lt;img src=x onerror=alert(1)&gt;')
    expect(html).toContain('&lt;b&gt;bold&lt;/b&gt;')
    expect(html).not.toContain('<img src=x')
    expect(html).not.toContain('<b>bold</b>')
  })

  it('is left out when nothing waits', async () => {
    const html = await render(ownerWith({ waiting: [] }))
    expect(html).not.toContain('Your next step')
  })
})

describe('the install rows', () => {
  const install = (title, meta, url, action) => ({ kind: 'install', title, meta, at: inMinutes(-10), url, action })
  const RUNBOOK = 'https://github.com/vanoorschot-dev/assistant/blob/master/runbook.md#step-3'

  it('says "by hand" on a hand install, with its runbook button', async () => {
    const html = await render(ownerWith({ waiting: [install('Desktop session: install assistant#901 by hand — Example', 'install it on the VM, then post your report', RUNBOOK, 'Runbook')] }))
    expect(html).toContain('Desktop session: install assistant#901 by hand — Example')
    expect(html).toContain(`<a href="${RUNBOOK}" class="step-action" target="_blank" rel="noopener noreferrer">Runbook</a>`)
  })

  it('draws an updater install with its wording and no button', async () => {
    const meta = 'goes through the VM 100 updater: it waits for your passkey approval in its message; the row leaves once the updater reports it installed'
    const html = await render(ownerWith({ waiting: [install('VM 100 updater: install assistant#902 — Example', meta, null, null)] }))
    expect(withClasses(html, 'step', 'install')).toBe(1)
    expect(html).toContain('VM 100 updater: install assistant#902 — Example')
    expect(html).toContain(meta)
    expect(withClasses(html, 'step-actions')).toBe(0)
    expect(withClasses(html, 'step-action')).toBe(0)
  })

  it('draws an updater install whose version was put back with its runbook button', async () => {
    const meta = 'the VM 100 updater put this version back and will not ask for it again; see the runbook'
    const html = await render(ownerWith({ waiting: [install('VM 100 updater: install assistant#903 — Example', meta, RUNBOOK, 'Runbook')] }))
    expect(html).toContain('VM 100 updater: install assistant#903 — Example')
    expect(html).toContain(meta)
    expect(html).toContain(`<a href="${RUNBOOK}" class="step-action" target="_blank" rel="noopener noreferrer">Runbook</a>`)
    expect(withClasses(html, 'step-action')).toBe(1)
  })

  it('has each kind in the owner sample data, a put-back one with its runbook button', async () => {
    const html = await render(mockFeed('owner'))
    expect(html).toContain('install assistant#904 by hand')
    expect(html).toContain('VM 100 updater: install assistant#910')
    expect(html).toMatch(/VM 100 updater: install assistant#911 — [\s\S]*?put this version back[\s\S]*?>Runbook<\/a>/)
  })
})

describe('the VM 100 update block', () => {
  // As the feed sends it (docs/agent-desk-feed.md, "VM 100 update").
  const vmUpdate = (state, look, text, more = {}) => ({
    state,
    mode: 'install',
    requestShort: null,
    installedShort: null,
    reason: null,
    checkedAt: inMinutes(-1),
    look,
    marker: null,
    text,
    ...more
  })
  const UNKNOWN = vmUpdate('unknown', 'grey', 'VM 100 update: state unknown', { mode: null, checkedAt: null })
  const STATES = [
    ['unknown', UNKNOWN],
    ['idle', vmUpdate('idle', 'quiet', 'VM 100 update: nothing waiting', { mode: null })],
    ['waiting', vmUpdate('waiting', 'amber', 'A VM 100 update waits for your passkey: check the code and the commit list in the message before you approve · request 0123456', { requestShort: '0123456' })],
    ['installing', vmUpdate('installing', 'neutral', 'VM 100 update: installing')],
    ['installed', vmUpdate('installed', 'quiet', 'VM 100 update: installed 89abcde (checked 09:00)', { installedShort: '89abcde' })],
    ['failed', vmUpdate('failed', 'red', 'VM 100 update failed: the checks failed', { reason: 'check_failed' })],
    ['put_back', vmUpdate('put_back', 'red', 'VM 100 update put back: something could not be reached', { reason: 'unreachable' })],
    ['cancelled', vmUpdate('cancelled', 'quiet', 'VM 100 update cancelled: the request expired (checked 09:00)', { reason: 'expired' })]
  ]
  const TEST = vmUpdate('waiting', 'amber', 'TEST · A VM 100 test run (not an install) waits for your passkey: check the code and the commit list in the message before you approve', { mode: 'test', marker: 'test' })
  const DRY_RUN = vmUpdate('waiting', 'amber', 'DRY RUN · A VM 100 dry run (not an install) waits for your passkey: check the code and the commit list in the message before you approve', { mode: 'dry-run', marker: 'dry run' })

  const block = (html) => {
    const start = html.indexOf('aria-label="VM 100 update"')
    return start < 0 ? '' : html.slice(html.lastIndexOf('<section', start), html.indexOf('</section>', start))
  }

  it.each(STATES)('draws the %s state in its look, with the feed\'s text', async (state, u) => {
    const html = await render(ownerWith({ vmUpdate: u }))
    expect(withClasses(html, 'vm-update', u.look)).toBe(1)
    expect(withClasses(html, 'vm-update', 'marked')).toBe(0)
    expect(block(html)).toContain(`<span class="vm-update-text">${u.text}</span>`)
    expect(block(html)).not.toContain('vm-update-marker')
  })

  it('has a colour for each look: grey, quiet, amber, neutral and red', () => {
    const css = readFileSync(new URL('../src/views/AgentsView.vue', import.meta.url), 'utf8')
    for (const look of ['grey', 'quiet', 'amber', 'neutral', 'red']) expect(css).toContain(`.vm-update.${look} {`)
  })

  it.each([
    ['test', TEST, 'TEST', 'A VM 100 test run (not an install)'],
    ['dry run', DRY_RUN, 'DRY RUN', 'A VM 100 dry run (not an install)']
  ])('marks a waiting %s once, so it never looks like an install', async (marker, u, prefix, start) => {
    const html = await render(ownerWith({ vmUpdate: u }))
    expect(withClasses(html, 'vm-update', 'amber', 'marked')).toBe(1)
    expect(block(html)).toContain(`<b class="vm-update-marker">${marker}</b>`)
    // the badge says it; the text no longer starts with it too
    expect(block(html)).toContain(`<span class="vm-update-text">${start}`)
    expect(block(html)).not.toContain(prefix)
    expect(block(html).indexOf('vm-update-marker')).toBeLessThan(block(html).indexOf('vm-update-text'))
  })

  it('never says "installed" for an unknown state, also when the feed\'s text does', async () => {
    for (const u of [UNKNOWN, { ...UNKNOWN, text: 'VM 100 update: installed 89abcde', look: 'quiet', installedShort: '89abcde' }, { ...UNKNOWN, state: 'something new' }]) {
      const text = block(await render(ownerWith({ vmUpdate: u })))
      expect(text).toContain('VM 100 update: state unknown')
      expect(withClasses(text, 'vm-update', 'grey')).toBe(1)
      expect(text).not.toMatch(/installed/i)
    }
  })

  it('has no button or link, in any state', async () => {
    for (const [, u] of [...STATES, ['test', TEST], ['dry run', DRY_RUN]]) {
      const text = block(await render(ownerWith({ vmUpdate: u })))
      expect(text).not.toBe('')
      expect(text).not.toMatch(/<a |<button|href=/)
    }
  })

  it('sits between the server tiles and your next step', async () => {
    const html = await render(mockFeed('owner'))
    const at = ['aria-label="Server"', 'aria-label="VM 100 update"', 'Your next step'].map((marker) => html.indexOf(marker))
    expect(at.every((i) => i >= 0)).toBe(true)
    expect([...at].sort((a, b) => a - b)).toEqual(at)
  })

  it('is left out when the owner feed has no vmUpdate, as an older feed', async () => {
    const { vmUpdate: _vmUpdate, ...older } = mockFeed('owner')
    const html = await render(older)
    expect(html).not.toContain('vm-update')
    expect(html).not.toContain('aria-label="VM 100 update"')
    expect(html).not.toContain('waits for your passkey:')
  })

  it('is never drawn in the public view: not without the key, and not when a feed sends one', async () => {
    const feed = mockFeed('public')
    expect(feed).not.toHaveProperty('vmUpdate')
    for (const publicFeed of [feed, { ...feed, vmUpdate: STATES[2][1] }]) {
      const html = await render(publicFeed)
      expect(html).not.toContain('vm-update')
      expect(html).not.toContain('VM 100 update')
      expect(html).not.toContain('passkey')
      expect(html).not.toContain('0123456')
    }
  })
})

describe('the held list', () => {
  const GOOD = 'https://github.com/vanoorschot-dev/HobbyHub/issues/952'
  const held = [
    { text: 'open the pull request for HobbyHub#952: blocked by HobbyHub#950', at: inMinutes(-12), url: GOOD },
    { text: 'no link', at: inMinutes(-12), url: null },
    { text: 'foreign host', at: inMinutes(-12), url: 'https://evil.example/vanoorschot-dev/x' },
    { text: 'script', at: inMinutes(-12), url: 'javascript:alert(1)' }
  ]

  // The flow row, and the phone list before it.
  const flowPart = (html) => html.slice(html.indexOf('aria-label="The flow"'), html.indexOf('aria-label="Numbers"'))
  const phonePart = (html) => html.slice(html.indexOf('class="phone-roles"'), html.indexOf('aria-label="The flow"'))

  it('draws every line under the Secretary, in the flow and in the phone list', async () => {
    const html = await render(ownerWith({ held }))
    for (const part of [flowPart(html), phonePart(html)]) {
      expect(withClasses(part, 'held-line')).toBe(4)
      const secretary = part.indexOf('<b>Secretary')
      expect(secretary).toBeGreaterThanOrEqual(0)
      expect(part.indexOf('class="held')).toBeGreaterThan(secretary)
      expect(part.indexOf('<b>Worker')).toBeGreaterThan(part.lastIndexOf('class="held-line"'))
      expect(part).toContain('blocked by HobbyHub#950')
      expect(count(part, '12 min ago')).toBe(4)
    }
  })

  it('links a line only to GitHub of the team, in a new tab without a referrer', async () => {
    const html = await render(ownerWith({ held }))
    for (const part of [flowPart(html), phonePart(html)]) {
      expect(part).toContain(`<a href="${GOOD}" class="held-text" target="_blank" rel="noopener noreferrer">open the pull request for HobbyHub#952: blocked by HobbyHub#950</a>`)
      expect(count(part, '<a ')).toBe(1)
      expect(part).toContain('<span class="held-text">no link</span>')
      expect(part).toContain('<span class="held-text">foreign host</span>')
      expect(part).toContain('<span class="held-text">script</span>')
    }
    expect(html).not.toContain('evil.example')
    expect(html).not.toContain('javascript:')
  })

  it('draws the text as text, never as HTML', async () => {
    const html = await render(ownerWith({ held: [{ text: '<img src=x onerror=alert(1)>', at: inMinutes(-5), url: null }] }))
    expect(count(html, '&lt;img src=x onerror=alert(1)&gt;')).toBe(2)
    expect(html).not.toContain('<img src=x')
  })

  it('is left out when nothing is held, or the feed has no held list', async () => {
    const { held: _held, ...withoutHeld } = mockFeed('owner')
    for (const feed of [ownerWith({ held: [] }), withoutHeld]) {
      const html = await render(feed)
      expect(html).not.toContain('class="held')
      expect(html).not.toContain('ON HOLD')
      expect(html).toContain('<b>Secretary')
    }
  })

  it('is never drawn in the public view, also when the feed has lines', async () => {
    const html = await render({ ...mockFeed('public'), held })
    expect(html).not.toContain('class="held')
    expect(html).not.toContain('ON HOLD')
    expect(html).not.toContain('blocked by HobbyHub#950')
  })

  it('has held lines in the owner sample data, none in the public one', async () => {
    expect(withClasses(await render(mockFeed('owner')), 'held-line')).toBeGreaterThan(0)
    expect(mockFeed('public').held).toEqual([])
  })
})

describe('the phone layout', () => {
  it('has a list with one line per role, with the full status', async () => {
    const feed = mockFeed('owner', 'quiet')
    const html = await render(feed)
    const list = html.slice(html.indexOf('class="phone-roles"'), html.indexOf('aria-label="The flow"'))
    expect(withClasses(list, 'role-line')).toBe(feed.map.agents.length)
    expect(list).toContain('No news')
  })

  it('shows a short label on the map tile, the full status on hover', async () => {
    const html = await render(mockFeed('owner', 'quiet'))
    expect(html).toContain('title="Secretary: No news"')
    expect(html).toContain('<span class="agent-status">no news yet</span>')
  })

  const viewCss = readFileSync(new URL('../src/views/AgentsView.vue', import.meta.url), 'utf8')

  it('hides the map and the flow and shows the list up to 760 px', () => {
    const phone = viewCss.slice(viewCss.indexOf('@media (max-width: 760px)'))
    expect(phone).toMatch(/\.wide-only,[\s\S]*?display: none/)
    expect(phone).toMatch(/\.phone-roles \{\s*display: block/)
    expect(phone).toMatch(/\.health,\s*\.stats \{[\s\S]*?repeat\(2, minmax\(0, 1fr\)\)/)
  })
})

describe('motion and touch', () => {
  const files = ['../src/views/AgentsView.vue', '../src/components/AgentMap.vue', '../src/components/AgentFlow.vue', '../src/components/AgentDeskCard.vue']

  it('stops every animation when the visitor asks for reduced motion', () => {
    for (const file of files) {
      const css = readFileSync(new URL(file, import.meta.url), 'utf8').replace(/\/\*[\s\S]*?\*\//g, '')
      const reduced = css.slice(css.indexOf('@media (prefers-reduced-motion: reduce)'))
      const animated = [...css.matchAll(/([^{}]+)\{[^}]*animation: (?!none)[^}]*\}/g)].flatMap((m) => m[1].split(',').map((s) => s.trim()))
      expect(animated.length).toBeGreaterThan(0)
      for (const selector of animated) expect(reduced, `${file}: ${selector}`).toMatch(new RegExp(`${selector.replace(/\./g, '\\.')}[,\\s][\\s\\S]*?animation: none`))
    }
  })

  it('makes the buttons at least 44 px high', () => {
    const css = readFileSync(new URL('../src/views/AgentsView.vue', import.meta.url), 'utf8')
    expect(css).toMatch(/\.step-action \{[^}]*min-height: 44px/)
    expect(css).toMatch(/@media \(pointer: coarse\) \{\s*\.docs-button \{\s*min-height: 44px/)
  })

  it('makes a held line\'s link at least 44 px high on a touch screen only', () => {
    const css = readFileSync(new URL('../src/components/AgentHeldList.vue', import.meta.url), 'utf8')
    expect(css).toMatch(/@media \(pointer: coarse\) \{\s*a\.held-text \{[^}]*min-height: 44px/)
    const outside = css.replace(/@media \(pointer: coarse\) \{[\s\S]*?\}\s*\}/, '')
    expect(outside).not.toContain('min-height')
  })
})
