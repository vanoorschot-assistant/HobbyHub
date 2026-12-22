import { describe, expect, it } from 'vitest'
import { pageUrl, sheetHtml, sheetWidth, shotList } from '../scripts/screenshots.mjs'

describe('the pull request screenshots', () => {
  it('shoot both pages, for the visitor and the owner, at 1440 and 390 px', () => {
    expect(shotList().map(({ path, width }) => `${path} ${width}`)).toEqual([
      '/ 1440',
      '/ 390',
      '/?viewer=owner 1440',
      '/?viewer=owner 390',
      '/agents 1440',
      '/agents 390',
      '/agents?viewer=owner 1440',
      '/agents?viewer=owner 390'
    ])
  })

  it('label each shot with its page, viewer and width', () => {
    expect(shotList().map((shot) => shot.label)).toContain('/agents · owner · 390 px')
  })

  it('ask for the owner view with ?viewer=owner, and for the visitor view without a query', () => {
    expect(pageUrl('/agents', 'visitor')).toBe('/agents')
    expect(pageUrl('/agents', 'owner')).toBe('/agents?viewer=owner')
  })

  it('lay every shot out on one sheet that fits a row of all widths', () => {
    const shots = shotList().map((shot) => ({ ...shot, png: Buffer.from('png') }))
    const html = sheetHtml(shots)
    expect(html.match(/<img /g)).toHaveLength(8)
    expect(html.match(/display:flex;align-items/g)).toHaveLength(4)
    expect(html).toContain('src="data:image/png;base64,cG5n"')
    expect(sheetWidth()).toBe(1440 + 390 + 3 * 24)
  })
})
