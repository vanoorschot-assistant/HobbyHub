import { describe, expect, it } from 'vitest'
import { vmUpdateLine } from '../src/agent-desk/vmUpdate'

const UNKNOWN = { state: 'unknown', look: 'grey', marker: null, text: 'VM 100 update: state unknown' }
const failed = { state: 'failed', mode: 'install', look: 'red', marker: null, text: 'VM 100 update failed: the checks failed' }

describe('vmUpdateLine', () => {
  it('gives the state, look, marker and text the feed sends', () => {
    expect(vmUpdateLine(failed, true)).toEqual({ state: 'failed', look: 'red', marker: null, text: 'VM 100 update failed: the checks failed' })
    expect(vmUpdateLine({ ...failed, state: 'waiting', look: 'amber', marker: 'dry run', text: 'DRY RUN · …' }, true)).toMatchObject({ marker: 'dry run' })
  })

  it('gives nothing to a visitor, or without the key', () => {
    expect(vmUpdateLine(failed, false)).toBeNull()
    for (const missing of [undefined, null, 'waiting']) expect(vmUpdateLine(missing, true)).toBeNull()
  })

  it('draws a look it does not know in grey, and drops a marker it does not know', () => {
    expect(vmUpdateLine({ ...failed, look: 'green', marker: 'practice' }, true)).toMatchObject({ look: 'grey', marker: null })
  })

  it('counts a state it does not know, or a state without text, as unknown', () => {
    expect(vmUpdateLine({ ...failed, state: 'rebooting' }, true)).toEqual(UNKNOWN)
    expect(vmUpdateLine({ ...failed, text: null }, true)).toEqual(UNKNOWN)
    expect(vmUpdateLine({ state: 'unknown', look: 'quiet', text: 'VM 100 update: installed 89abcde' }, true)).toEqual(UNKNOWN)
  })
})
