// Screenshots of the pages for a pull request, as one image
// (.github/workflows/screenshots.yml). Run after a build with the sample data
// (VITE_AGENT_DESK_MOCK=1), so the pictures never hold live data:
//   node scripts/screenshots.mjs <output.png>
// It serves dist/ with `vite preview`, shoots every page for both viewers at
// both widths in a headless Chromium, and lays the shots out on one sheet.

import { mkdir } from 'node:fs/promises'
import { dirname } from 'node:path'
import { pathToFileURL } from 'node:url'
import { chromium } from 'playwright'
import { preview } from 'vite'

export const PAGES = ['/', '/agents']

// `owner` is the sample owner feed (`?viewer=owner`, see useAgentDesk.js).
export const VIEWERS = ['visitor', 'owner']

// A laptop and a phone. The height only sets the first screen: each shot
// takes the whole page.
export const SIZES = [
  { width: 1440, height: 900 },
  { width: 390, height: 844 }
]

const GAP = 24

export function pageUrl(path, viewer) {
  return viewer === 'owner' ? `${path}?viewer=owner` : path
}

// One entry per picture, grouped so each row of the sheet is one page for one
// viewer, at every width.
export function shotList() {
  return PAGES.flatMap((path) =>
    VIEWERS.flatMap((viewer) =>
      SIZES.map(({ width, height }) => ({
        path: pageUrl(path, viewer),
        width,
        height,
        label: `${path} · ${viewer} · ${width} px`
      }))
    )
  )
}

export function sheetWidth() {
  return SIZES.reduce((sum, { width }) => sum + width, 0) + GAP * (SIZES.length + 1)
}

// The sheet as an HTML page: one row per page and viewer, the shots side by
// side at their real size, each with its label. `shots` holds shotList()
// entries with a `png` Buffer each.
export function sheetHtml(shots) {
  const rows = []
  for (let i = 0; i < shots.length; i += SIZES.length) {
    const cells = shots
      .slice(i, i + SIZES.length)
      .map(
        (shot) =>
          `<figure style="margin:0;width:${shot.width}px">` +
          `<figcaption>${shot.label}</figcaption>` +
          `<img alt="" width="${shot.width}" src="data:image/png;base64,${shot.png.toString('base64')}">` +
          '</figure>'
      )
    rows.push(`<div style="display:flex;align-items:flex-start;gap:${GAP}px">${cells.join('')}</div>`)
  }
  return (
    '<!doctype html><html><body style="margin:0;padding:' +
    `${GAP}px;background:#ddd;font:16px monospace;display:flex;flex-direction:column;gap:${GAP}px">` +
    `${rows.join('')}</body></html>`
  )
}

async function shoot(browser, baseUrl, shot) {
  const context = await browser.newContext({
    viewport: { width: shot.width, height: shot.height },
    // The pages animate unless reduced motion is asked for; this gives the
    // same picture on every run.
    reducedMotion: 'reduce'
  })
  try {
    const page = await context.newPage()
    const response = await page.goto(new URL(shot.path, baseUrl).href, { waitUntil: 'networkidle' })
    if (!response?.ok()) throw new Error(`${shot.path} answered ${response?.status() ?? 'nothing'}`)
    await page.evaluate(() => document.fonts.ready)
    return { ...shot, png: await page.screenshot({ fullPage: true }) }
  } finally {
    await context.close()
  }
}

export async function takeScreenshots(outFile) {
  const server = await preview({ logLevel: 'warn', preview: { port: 4173, strictPort: true } })
  let browser
  try {
    const baseUrl = server.resolvedUrls?.local[0]
    if (!baseUrl) throw new Error('vite preview gave no local address')
    browser = await chromium.launch()
    const shots = []
    for (const shot of shotList()) shots.push(await shoot(browser, baseUrl, shot))

    const sheet = await browser.newPage({ viewport: { width: sheetWidth(), height: 800 } })
    await sheet.setContent(sheetHtml(shots))
    await mkdir(dirname(outFile), { recursive: true })
    await sheet.screenshot({ path: outFile, fullPage: true })
  } finally {
    await browser?.close()
    await server.close()
  }
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? '').href) {
  const outFile = process.argv[2]
  if (!outFile) {
    console.error('usage: node scripts/screenshots.mjs <output.png>')
    process.exit(2)
  }
  try {
    await takeScreenshots(outFile)
    console.log(`wrote ${outFile}`)
  } catch (err) {
    console.error(err)
    process.exit(1)
  }
}
