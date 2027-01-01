import { devices, type Page } from '@playwright/test'
import { existsSync, readFileSync, writeFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { test, expect, sample } from './fixtures'
import type { HomePage } from './pages/HomePage'
import type { LabViewer } from './pages/LabViewer'

// The StepLab Whiteboard (/whiteboard, Excalidraw built into StepLab) and the opt-in
// "Draw to explain" button in downloaded StepLab HTML. Computers only: phones get neither.

const SAVED = 'steplab:whiteboard:'
const { defaultBrowserType: _engine, ...phone } = devices['Pixel 7']
/** The "Draw to explain" button itself (its words alone could appear elsewhere). */
const hasDrawButton = (html: string) => /<a class="draw" id="draw" [^>]*>.*Draw to explain<\/a>/.test(html)

async function openBasicLab(home: HomePage) {
  const dialog = await home.openUpload()
  await dialog.chooseLabFiles([sample('basic-lab.md')])
  await dialog.openLab()
}

async function openWhiteboard(page: Page, path = './whiteboard') {
  await page.setViewportSize({ width: 1280, height: 800 })
  await page.goto(path)
  await expect(page.locator('.excalidraw canvas').first()).toBeVisible()
  await expect(page.getByRole('button', { name: 'Download .excalidraw' })).toBeEnabled()
}

/** Draws a rectangle on the canvas with the rectangle tool, like a person would. */
async function drawRectangle(page: Page, x = 500, y = 420) {
  await page.getByTitle(/^Rectangle/).click()
  await page.mouse.move(x, y)
  await page.mouse.down()
  await page.mouse.move(x + 160, y + 110, { steps: 6 })
  await page.mouse.up()
}

/** The board kept in this browser (what the page autosaved). */
const savedBoard = (page: Page, name = 'default') =>
  page.evaluate((key) => JSON.parse(localStorage.getItem(key) || '{"elements":[]}') as { elements: { type: string; id: string; isDeleted?: boolean }[] }, SAVED + name)
const shapes = async (page: Page, name?: string) => (await savedBoard(page, name)).elements.filter((e) => !e.isDeleted).map((e) => e.type)

test.describe('Whiteboard page (computers)', () => {
  test('the Whiteboard link is in the navigation on every page and opens /whiteboard', async ({ page, home, lab }) => {
    const link = page.getByRole('navigation', { name: 'Main' }).getByRole('button', { name: 'Whiteboard' })
    await home.goto()
    await expect(link).toBeVisible()
    await home.goto('format')
    await expect(link).toBeVisible()
    await openBasicLab(home)
    await lab.expectOpen('Basic StepLab lab')
    await expect(link).toBeVisible()

    await link.click()
    await expect(page).toHaveURL(/\/whiteboard$/)
    await expect(page.getByRole('heading', { name: 'Whiteboard', exact: true })).toBeVisible()
    await expect(page).toHaveTitle('Whiteboard · StepLab')
    await expect(page.locator('.excalidraw canvas').first()).toBeVisible()
  })

  test('says "Powered by Excalidraw", linking to Excalidraw', async ({ page }) => {
    await openWhiteboard(page)
    const credit = page.getByRole('link', { name: 'Powered by Excalidraw' })
    await expect(credit).toBeVisible()
    await expect(credit).toHaveAttribute('href', 'https://excalidraw.com')
    await expect(credit).toHaveAttribute('target', '_blank')
  })

  test('keeps the drawing in this browser, downloads it as .excalidraw and opens a .excalidraw', async ({ page, scratch }, info) => {
    await openWhiteboard(page)
    expect(await shapes(page)).toEqual([]) // a new, empty board
    await drawRectangle(page)
    await expect.poll(() => shapes(page)).toEqual(['rectangle'])

    await page.reload() // still there after a reload
    await expect(page.getByRole('button', { name: 'Download .excalidraw' })).toBeEnabled()
    const downloading = page.waitForEvent('download')
    await page.getByRole('button', { name: 'Download .excalidraw' }).click()
    const file = await scratch.save(await downloading)
    expect(file.name).toBe('whiteboard.excalidraw')
    const scene = JSON.parse(file.text())
    expect(scene.type).toBe('excalidraw')
    expect(scene.elements.map((e: { type: string }) => e.type)).toEqual(['rectangle'])

    const other = info.outputPath('other.excalidraw')
    writeFileSync(other, JSON.stringify({ type: 'excalidraw', version: 2, source: 'test', elements: [{ type: 'ellipse', id: 'from-a-file', x: 100, y: 100, width: 120, height: 80 }], appState: {}, files: {} }))
    await page.getByLabel('Open a .excalidraw file').setInputFiles(other)
    await expect.poll(async () => (await savedBoard(page)).elements.map((e) => e.id)).toEqual(['from-a-file'])
  })

  test('each lab gets its own board (/whiteboard?for=Lab title)', async ({ page }) => {
    await openWhiteboard(page, './whiteboard?for=Basic%20StepLab%20lab')
    await expect(page.getByRole('heading', { name: 'Whiteboard · Basic StepLab lab' })).toBeVisible()
    await drawRectangle(page)
    await expect.poll(() => shapes(page, 'Basic StepLab lab')).toEqual(['rectangle'])
    expect(await shapes(page)).toEqual([]) // the general board is separate

    await openWhiteboard(page, './whiteboard')
    await expect(page.locator('.excalidraw')).toBeVisible()
    await openWhiteboard(page, './whiteboard?for=Basic%20StepLab%20lab')
    expect(await shapes(page, 'Basic StepLab lab')).toEqual(['rectangle'])
  })

  test('nothing goes to outside servers, and it keeps working if the internet drops', async ({ page, context }) => {
    const outside: string[] = []
    page.on('request', (r) => {
      const url = new URL(r.url())
      if (url.protocol.startsWith('http') && url.hostname !== 'localhost') outside.push(r.url())
    })
    await openWhiteboard(page)
    await page.getByTitle(/^Text —/).click()
    await page.mouse.click(700, 300)
    await page.keyboard.type('Hello class') // the handwriting font comes from StepLab itself
    await page.keyboard.press('Escape')
    await context.setOffline(true)
    await drawRectangle(page)
    await expect.poll(() => shapes(page)).toEqual(['text', 'rectangle'])
    expect(outside).toEqual([])
  })
})

test.describe('Asked on every Download HTML (computers)', () => {
  test('"Download without it": no button; asked again next time; "Add whiteboard button": the button', async ({ page, home, lab }) => {
    await openBasicLab(home)
    const plain = await lab.downloadHtml({ whiteboard: false })
    expect(hasDrawButton(plain.text())).toBe(false)

    const withBoard = await lab.downloadHtml({ whiteboard: true }) // the question shows again (downloadHtml answers it)
    const html = withBoard.text()
    expect(hasDrawButton(html)).toBe(true)
    expect(html).toContain('Powered by Excalidraw')
    expect(html).toContain('<small>Powered by Excalidraw</small>') // just the credit under the button

    await page.goto(withBoard.url())
    const draw = page.getByRole('link', { name: 'Draw to explain' })
    await expect(draw).toBeVisible()
    await expect(draw).toHaveAttribute('href', 'https://steplab.dev/whiteboard?for=Basic%20StepLab%20lab')
    await expect(draw).toHaveAttribute('target', '_blank')
    await expect(page.getByText(/Powered by Excalidraw/)).toBeVisible()
  })

  test('the question explains the button, and closing it downloads nothing', async ({ page, home, lab }) => {
    await openBasicLab(home)
    let downloads = 0
    page.on('download', () => downloads++)
    for (const close of [() => page.keyboard.press('Escape'), () => lab.whiteboardQuestion.getByRole('button', { name: 'Close' }).click()]) {
      await page.getByRole('button', { name: 'Download HTML' }).click()
      await expect(lab.whiteboardQuestion).toBeVisible()
      await expect(lab.whiteboardQuestion).toContainText('Draw to explain')
      await expect(lab.whiteboardQuestion).toContainText('Powered by Excalidraw. Needs internet. Shows on computers only, not on phones.')
      await close()
      await expect(lab.whiteboardQuestion).toBeHidden()
    }
    await page.waitForTimeout(500)
    expect(downloads).toBe(0)
  })
})

test.describe('Phones', () => {
  test.use(phone)

  test('no Whiteboard link (not even in the menu), and /whiteboard says to use a computer', async ({ page, home }) => {
    await home.goto()
    await page.getByRole('button', { name: 'Menu' }).click()
    await expect(page.getByRole('navigation', { name: 'Main' }).getByRole('button', { name: 'Format' })).toBeVisible()
    await expect(page.getByRole('button', { name: 'Whiteboard' })).toHaveCount(0)

    await page.goto('./whiteboard')
    await expect(page.locator('.wb-notice')).toHaveText('The whiteboard works on a computer. Open StepLab on a laptop or desktop to draw.')
    await expect(page.locator('.excalidraw')).toHaveCount(0)
    await expect(page.getByRole('button', { name: 'Download .excalidraw' })).toHaveCount(0)
  })

  test('Download HTML on a phone: no question, no button', async ({ page, home, lab }) => {
    await home.goto()
    await page.getByRole('button', { name: 'Try the sample lab' }).click()
    await expect(lab.title).toBeVisible()
    const file = await lab.downloadHtml() // downloads straight away on a phone
    await expect(lab.whiteboardQuestion).toHaveCount(0)
    expect(hasDrawButton(file.text())).toBe(false)
  })
})

test('a downloaded StepLab HTML with the button: shown on a computer, hidden on a phone', async ({ page, browser, home, lab }) => {
  await openBasicLab(home)
  const file = await lab.downloadHtml({ whiteboard: true })
  await page.goto(file.url())
  await expect(page.getByRole('link', { name: 'Draw to explain' })).toBeVisible()

  const phoneContext = await browser.newContext(phone)
  const phonePage = await phoneContext.newPage()
  await phonePage.goto(file.url())
  await expect(phonePage.locator('section.step:visible h2').first()).toBeVisible()
  await expect(phonePage.getByRole('link', { name: 'Draw to explain' })).toBeHidden()
  await phoneContext.close()
})

// The extension's Export as HTML asks the same question in VS Code / Antigravity IDE, then sends
// the answer to its preview, which builds the file. This runs the extension's real preview code
// (extension/dist/webview.js) in a page that stands in for the editor.
test.describe('Extension: Export as HTML passes the answer to the downloaded StepLab HTML', () => {
  const WEBVIEW = fileURLToPath(new URL('../extension/dist/webview.js', import.meta.url))
  // CI builds the extension first (ci.yml). Locally: cd extension && npm ci && npm run build
  test.skip(!existsSync(WEBVIEW) && !process.env.CI, 'Build the extension first: cd extension && npm run build')

  async function exportFromExtension(page: Page, info: { outputPath: (n: string) => string }, message: object) {
    const host = info.outputPath('webview-host.html')
    writeFileSync(
      host,
      `<!doctype html><html><head><meta charset="utf-8"><title>host</title></head><body><div id="app"></div>
<script>window.sent=[];window.acquireVsCodeApi=()=>({postMessage:(m)=>sent.push(m),getState:()=>undefined,setState:()=>{}})</script>
<script src="file://${WEBVIEW}"></script></body></html>`,
    )
    await page.goto('file://' + host)
    const md = readFileSync(sample('basic-lab.md'), 'utf8')
    await page.evaluate((text) => window.postMessage({ type: 'update', text, fileName: '/tmp/basic-lab.md' }, '*'), md)
    await expect(page.locator('#app')).toContainText('Basic StepLab lab')
    await page.evaluate((m) => window.postMessage(m, '*'), message)
    await expect.poll(() => page.evaluate(() => (window as unknown as { sent: { type: string }[] }).sent.some((m) => m.type === 'exported'))).toBe(true)
    return page.evaluate(() => (window as unknown as { sent: { type: string; html: string }[] }).sent.find((m) => m.type === 'exported')!.html)
  }

  test('"Add whiteboard button" adds it', async ({ page }, info) => {
    const html = await exportFromExtension(page, info, { type: 'export', whiteboard: true })
    expect(hasDrawButton(html)).toBe(true)
    expect(html).toContain('https://steplab.dev/whiteboard?for=Basic%20StepLab%20lab')
    expect(html).toContain('Powered by Excalidraw')
  })

  test('"Export without it" (or an older editor that sends no answer) leaves it out', async ({ page }, info) => {
    expect(hasDrawButton(await exportFromExtension(page, info, { type: 'export', whiteboard: false }))).toBe(false)
    expect(hasDrawButton(await exportFromExtension(page, info, { type: 'export' }))).toBe(false)
  })
})

test('Draw to explain stays under the steps while the page scrolls, and never covers them', async ({ page, home, lab }) => {
  const dialog = await home.openUpload()
  await dialog.chooseLabFiles([sample('long-last-step.md')])
  await dialog.openLab()
  const file = await lab.downloadHtml({ whiteboard: true })
  await page.setViewportSize({ width: 1280, height: 800 })
  await page.goto(file.url() + '#step-2') // the long step
  const gap = async () => {
    const list = (await page.locator('#rail').boundingBox())!
    const draw = (await page.locator('#draw').boundingBox())!
    return { gap: draw.y - (list.y + list.height), top: draw.y }
  }
  const start = await gap()
  expect(start.gap).toBeGreaterThan(0)
  for (const y of [600, 2000]) {
    await page.evaluate((y) => document.getElementById('col')!.scrollTo(0, y), y) // the step column scrolls
    const now = await gap()
    expect(now.gap).toBeCloseTo(start.gap, 0) // still right under the list, not sliding over it
    expect(now.top).toBeGreaterThan(0) // and still in view
  }

  // A short window: the step list and button scroll on their own instead of running off the screen.
  await page.setViewportSize({ width: 1280, height: 420 })
  const rail = (await page.locator('.rail').boundingBox())!
  expect(rail.y + rail.height).toBeLessThanOrEqual(420)
  await page.locator('#draw').scrollIntoViewIfNeeded()
  await expect(page.locator('#draw')).toBeInViewport()
})
