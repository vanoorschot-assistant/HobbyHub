import { describe, expect, it } from 'vitest'
import { allowedRequest, pageUrl, sheetHtml, sheetWidth, shoot, shotList } from '../scripts/screenshots.mjs'

const BASE = 'http://localhost:4173/'

// A stand-in for Playwright's browser (there is none in the tests): its page
// sends these requests through the route handler shoot() sets, and
// `handled` records what the handler did with each.
function fakeBrowser(requests, handled) {
  return {
    async newContext() {
      let handler = null
      const route = (url) => ({
        request: () => ({ url: () => url }),
        continue: async () => handled.push(['continue', url]),
        abort: async () => handled.push(['abort', url])
      })
      return {
        async route(pattern, fn) {
          expect(pattern).toBe('**/*')
          handler = fn
        },
        async newPage() {
          return {
            async goto() {
              for (const url of requests) await handler(route(url))
              return { ok: () => true, status: () => 200 }
            },
            async evaluate() {},
            async screenshot() {
              return Buffer.from('png')
            }
          }
        },
        async close() {}
      }
    }
  }
}

const SHOT = shotList()[0]
const OWN = [`${BASE}`, `${BASE}assets/index.js`, 'https://fonts.googleapis.com/css2?family=Space+Mono', 'https://fonts.gstatic.com/s/spacemono/v1/x.woff2']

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

  it('let the pages load only from the local preview and the two Google Fonts hosts', () => {
    for (const url of OWN) expect(allowedRequest(url, BASE), url).toBe(true)
    for (const url of [
      'https://evil.example/x.png',
      'http://localhost:5173/',
      'http://127.0.0.1:4173/',
      'http://fonts.googleapis.com/css2',
      'https://fonts.googleapis.com.evil.example/css2',
      'https://www.google.com/',
      'not a link'
    ]) {
      expect(allowedRequest(url, BASE), url).toBe(false)
    }
  })

  it('take a shot when the page loads nothing from outside', async () => {
    const handled = []
    const shot = await shoot(fakeBrowser(OWN, handled), BASE, SHOT)
    expect(shot.png.toString()).toBe('png')
    expect(handled.every(([what]) => what === 'continue')).toBe(true)
  })

  it('block an outside image and fail, naming every blocked address', async () => {
    const handled = []
    const outside = ['https://evil.example/x.png', 'https://other.example/y.js']
    await expect(shoot(fakeBrowser([...OWN, ...outside], handled), BASE, SHOT)).rejects.toThrow(
      'tried to load from outside the preview: https://evil.example/x.png, https://other.example/y.js'
    )
    expect(handled.filter(([what]) => what === 'abort').map(([, url]) => url)).toEqual(outside)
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
