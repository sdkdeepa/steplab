import { devices, type Page } from '@playwright/test'
import { existsSync, readFileSync, writeFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { test, expect, sample } from './fixtures'

// The lab page on the website (also the desktop app and Docker) and in the extension preview:
// two columns like Google's codelabs. Only the step column scrolls; Back / Next never move the
// header, the step list or the pager. (The downloaded StepLab HTML: downloaded-lab.spec.ts.)

const positions = (page: Page) =>
  page.evaluate(() => ({
    window: Math.round(scrollY),
    steps: Math.round(document.querySelector('.rail')!.getBoundingClientRect().top),
    pager: Math.round(document.querySelector('.pager')!.getBoundingClientRect().top),
    header: Math.round(document.querySelector('header')?.getBoundingClientRect().top ?? 0),
  }))
const paneTop = (page: Page) => page.evaluate(() => Math.round(document.querySelector('.pane')!.scrollTop))
/** Makes the current step long, so there is plenty to scroll. */
const makeLong = (page: Page) => page.evaluate(() => document.querySelector('.prose')!.insertAdjacentHTML('beforeend', '<div style="height:3000px"></div>'))

test.describe('Website lab page', () => {
  test('scrolling and pressing Next move only the step column', async ({ page, home, lab }) => {
    await page.setViewportSize({ width: 1280, height: 760 })
    const dialog = await home.openUpload()
    await dialog.chooseLabFiles([sample('long-last-step.md')])
    await dialog.openLab()
    await lab.expectOpen('Long last step lab')
    await makeLong(page)
    const still = await positions(page)

    await page.mouse.move(800, 400)
    await page.mouse.wheel(0, 1500)
    await expect.poll(() => paneTop(page)).toBeGreaterThan(1000)
    expect(await positions(page)).toEqual(still) // the page itself never scrolls

    await page.getByRole('button', { name: 'Next →' }).click()
    expect(await paneTop(page)).toBe(0) // the new step starts at its top, at once
    expect(await positions(page)).toEqual(still)

    // the step list is on the left, the step on the right
    const steps = (await page.locator('.rail').boundingBox())!
    const step = (await page.locator('.pane').boundingBox())!
    expect(steps.x + steps.width).toBeLessThanOrEqual(step.x)
  })

  test('Page Down and Space read the step, even right after clicking Next', async ({ page, home, lab }) => {
    await page.setViewportSize({ width: 1280, height: 760 })
    const dialog = await home.openUpload()
    await dialog.chooseLabFiles([sample('long-last-step.md')])
    await dialog.openLab()
    await page.getByRole('button', { name: 'Next →' }).click() // to the long step; focus was on Next
    await page.keyboard.press('PageDown')
    await expect.poll(() => paneTop(page)).toBeGreaterThan(300)
    await page.keyboard.press('Home')
    await expect.poll(() => paneTop(page)).toBe(0)
    await page.keyboard.press('Space')
    await expect.poll(() => paneTop(page)).toBeGreaterThan(300)
    await expect(lab.title).toHaveText('Long last step lab') // still the same lab, same step
    await expect(page).toHaveURL(/#step-2$/)
  })

  test('phones: one column, the step titles in a row at the top that stays put', async ({ browser }) => {
    const { defaultBrowserType: _engine, ...pixel } = devices['Pixel 7']
    const context = await browser.newContext(pixel)
    const page = await context.newPage()
    await page.goto('./sample')
    const chip = page.locator('.rail li.on button')
    await expect(chip.locator('.rail-title')).toBeVisible() // titles, not just numbers
    await makeLong(page)
    const still = await positions(page)
    await page.evaluate(() => document.querySelector('.pane')!.scrollBy(0, 1200))
    expect(await paneTop(page)).toBeGreaterThan(1000)
    expect(await positions(page)).toEqual(still)
    await page.getByRole('button', { name: 'Next →' }).tap()
    expect(await paneTop(page)).toBe(0)
    expect(await positions(page)).toEqual(still)
    await expect(page.locator('.rail li.on button')).toBeInViewport() // the current title slides into view
    await context.close()
  })
})

// The extension preview runs the extension's real preview code (extension/dist/webview.js).
test.describe('Extension preview', () => {
  const WEBVIEW = fileURLToPath(new URL('../extension/dist/webview.js', import.meta.url))
  test.skip(!existsSync(WEBVIEW) && !process.env.CI, 'Build the extension first: cd extension && npm run build')

  test('scrolling and Next move only the step column; Page Down reads on', async ({ page }, info) => {
    const host = info.outputPath('preview-host.html')
    writeFileSync(
      host,
      `<!doctype html><html><head><meta charset="utf-8"><link rel="stylesheet" href="file://${WEBVIEW.replace(/webview\.js$/, 'webview.css')}"></head><body><div id="app"></div>
<script>window.acquireVsCodeApi=()=>({postMessage:()=>{},getState:()=>undefined,setState:()=>{}})</script>
<script src="file://${WEBVIEW}"></script></body></html>`,
    )
    await page.setViewportSize({ width: 1100, height: 700 })
    await page.goto('file://' + host)
    const md = readFileSync(sample('long-last-step.md'), 'utf8')
    await page.evaluate((text) => window.postMessage({ type: 'update', text, fileName: '/tmp/long.md' }, '*'), md)
    await expect(page.locator('.lab-head h1')).toHaveText('Long last step lab')
    await makeLong(page)
    const still = await positions(page)

    await page.mouse.move(700, 350)
    await page.mouse.wheel(0, 1500)
    await expect.poll(() => paneTop(page)).toBeGreaterThan(1000)
    expect(await positions(page)).toEqual(still)
    await page.locator('[data-act="next"]').click()
    expect(await paneTop(page)).toBe(0)
    expect(await positions(page)).toEqual(still)
    await page.keyboard.press('PageDown')
    await expect.poll(() => paneTop(page)).toBeGreaterThan(300)
  })
})
