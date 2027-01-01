import { devices, type Page } from '@playwright/test'
import { test, expect, sample } from './fixtures'
import type { HomePage } from './pages/HomePage'
import type { LabViewer } from './pages/LabViewer'

// A downloaded lab is one HTML file that learners open on their own, without StepLab or the internet.

test('a downloaded lab works on its own, offline: steps, images, finish and theme', async ({ page, home, lab }) => {
  const dialog = await home.openUpload()
  await dialog.chooseLabFiles([sample('image-lab', 'image-lab.md'), sample('image-lab', 'img', 'terms.png'), sample('image-lab', 'logo.svg')])
  await dialog.openLab()
  const html = await lab.downloadHtml()

  await page.context().setOffline(true)
  await page.goto(html.url())
  await expect(page).toHaveTitle(/Reopen test lab/)
  const current = page.locator('section.step:visible')
  await expect(current.locator('h2').first()).toHaveText('Overview')
  const terms = current.getByRole('img', { name: 'Terms', exact: true })
  await expect(terms).toBeVisible()
  expect(await terms.evaluate((img: HTMLImageElement) => img.naturalWidth)).toBe(40)

  await expect(page.locator('#prev')).toBeDisabled()
  await page.locator('#next').click()
  await expect(current.locator('h2').first()).toHaveText('Logo')
  expect(await current.getByRole('img', { name: 'Logo' }).evaluate((img: HTMLImageElement) => img.naturalWidth)).toBe(30)

  await page.locator('#next').click()
  await expect(page.locator('#next')).toHaveText('Finish ✓')
  await page.locator('#prev').click()
  await expect(current.locator('h2').first()).toHaveText('Logo')

  const theme = () => page.evaluate(() => document.documentElement.dataset.theme)
  const before = await theme()
  await page.locator('#theme').click()
  expect(await theme()).not.toBe(before)
})

// The Congratulations pop-up opens by itself when the learner scrolls to the end of the
// last step. Arriving on the last step never opens it without a scroll. Once per visit.
test.describe('Congratulations when scrolling to the end of the last step', () => {
  async function openDownloaded(page: Page, home: HomePage, lab: LabViewer, files: string[]) {
    const dialog = await home.openUpload()
    await dialog.chooseLabFiles(files)
    await dialog.openLab()
    const html = await lab.downloadHtml()
    await page.clock.install()
    await page.goto(html.url())
    await page.mouse.move(400, 300) // over the page, so the wheel scrolls it
    return page.getByRole('dialog', { name: 'Congratulations!' })
  }

  test('a long last step: only when the scroll reaches the end, not on arrival', async ({ page, home, lab }) => {
    const done = await openDownloaded(page, home, lab, [sample('long-last-step.md')])
    await page.locator('#next').click()
    await page.clock.runFor(10_000)
    await expect(done).toBeHidden() // arriving is not enough
    await page.evaluate(() => document.getElementById('col')!.scrollBy(0, 600)) // on a computer the step column scrolls, not the page
    await page.waitForFunction(() => document.getElementById('col')!.scrollTop > 0) // the scroll has landed
    await page.clock.runFor(100)
    await expect(done).toBeHidden() // scrolled, but not to the end yet
    await page.evaluate(() => {
      const col = document.getElementById('col')!
      col.scrollTop = col.scrollHeight
    })
    await expect(done).toBeVisible()
  })

  test('a short last step: when the learner scrolls there, never just from clicking Next', async ({ page, home, lab }) => {
    const done = await openDownloaded(page, home, lab, [sample('basic-lab.md')])
    await page.locator('#next').click()
    await page.locator('#next').click()
    await page.locator('#next').click() // Step 3: Done, a short last step
    await page.clock.runFor(10_000)
    await expect(done).toBeHidden()
    await page.mouse.wheel(0, 300)
    await expect(done).toBeVisible()
  })

  test('only once per visit; Finish ✓ still opens it', async ({ page, home, lab }) => {
    const done = await openDownloaded(page, home, lab, [sample('basic-lab.md')])
    await page.locator('#rail button').last().click()
    await page.clock.runFor(1000)
    await page.keyboard.press('PageDown')
    await expect(done).toBeVisible()
    await page.getByRole('button', { name: 'Close' }).click()
    await page.locator('#prev').click()
    await page.locator('#next').click()
    await page.clock.runFor(1000)
    await page.evaluate(() => dispatchEvent(new WheelEvent('wheel', { deltaY: 300 }))) // handled before the next line
    await expect(done).toBeHidden() // already shown on this visit
    await page.locator('#next').click() // Finish ✓
    await expect(done).toBeVisible()
  })

  test('scrolling on an earlier step does nothing', async ({ page, home, lab }) => {
    const done = await openDownloaded(page, home, lab, [sample('long-last-step.md')])
    await page.clock.runFor(1000)
    // Step 1 of this lab is short, so send the scroll straight to the page (handled before the next line)
    await page.evaluate(() => {
      dispatchEvent(new WheelEvent('wheel', { deltaY: 300 }))
      dispatchEvent(new Event('scroll'))
    })
    await expect(done).toBeHidden()
  })
})

// Computers: two columns like Google's codelabs. Only the step column scrolls, so Next never moves the rest.
test.describe('Two columns on a computer, a row of steps on a phone', () => {
  async function openLong(page: Page, home: HomePage, lab: LabViewer) {
    const dialog = await home.openUpload()
    await dialog.chooseLabFiles([sample('long-last-step.md')])
    await dialog.openLab()
    return lab.downloadHtml()
  }
  const positions = (page: Page) =>
    page.evaluate(() => ({
      page: Math.round(scrollY),
      header: Math.round(document.querySelector('header')!.getBoundingClientRect().top),
      steps: Math.round(document.getElementById('rail')!.getBoundingClientRect().top),
      progress: Math.round(document.querySelector('.meter')!.getBoundingClientRect().top),
    }))

  test('pressing Next mid-step moves only the step column: the header, steps and progress bar stay put', async ({ page, home, lab }) => {
    const file = await openLong(page, home, lab)
    await page.setViewportSize({ width: 1280, height: 720 })
    await page.goto(file.url())
    // make step 1 long too, so both steps could stay scrolled
    await page.evaluate(() => document.querySelector('.step')!.insertAdjacentHTML('beforeend', '<div style="height:3000px"></div>'))
    const still = await positions(page)
    const col = page.locator('#col')
    await page.mouse.move(800, 400)
    await page.mouse.wheel(0, 1500)
    await expect.poll(() => col.evaluate((c) => c.scrollTop)).toBeGreaterThan(1000)
    expect(await positions(page)).toEqual(still) // scrolling the step moves nothing else
    await page.locator('#next').click()
    expect(await col.evaluate((c) => c.scrollTop)).toBe(0) // the new (long) step starts at its top
    expect(await positions(page)).toEqual(still)
    // the progress bar sits in the step column, above the step
    const bar = (await page.locator('.meter').boundingBox())!
    const stepBox = (await page.locator('main.page').boundingBox())!
    const stepsBox = (await page.locator('.rail').boundingBox())!
    expect(bar.x).toBeGreaterThanOrEqual(stepsBox.x + stepsBox.width)
    expect(bar.y).toBeLessThan(stepBox.y)
  })

  test('reading keys scroll the step column, even right after clicking Next', async ({ page, home, lab }) => {
    const file = await openLong(page, home, lab)
    await page.setViewportSize({ width: 1280, height: 720 })
    await page.goto(file.url())
    await page.locator('#next').click() // focus is on Next now
    const col = page.locator('#col')
    await page.keyboard.press('PageDown')
    await expect.poll(() => col.evaluate((c) => c.scrollTop)).toBeGreaterThan(300)
    await page.keyboard.press('Home')
    await expect.poll(() => col.evaluate((c) => c.scrollTop)).toBe(0)
    await page.keyboard.press('Space') // Space reads on too: it doesn't press Next again
    await expect.poll(() => col.evaluate((c) => c.scrollTop)).toBeGreaterThan(300)
    await expect(page).toHaveURL(/#step-2$/)
  })

  test('phones: one column, the row of step titles stays at the top above the progress bar, and only the step scrolls', async ({ browser, page, home, lab }) => {
    const file = await openLong(page, home, lab)
    const { defaultBrowserType: _engine, ...pixel } = devices['Pixel 7']
    const context = await browser.newContext(pixel)
    const phone = await context.newPage()
    await phone.goto(file.url() + '#step-2')
    const chip = phone.locator('#rail button.on')
    await expect(chip.locator('.t')).toHaveText('Wrap up')
    await expect(chip.locator('.t')).toBeVisible() // titles are shown, not just numbers
    await expect(chip).toBeInViewport()
    const steps = (await phone.locator('#rail').boundingBox())!
    const bar = (await phone.locator('.meter').boundingBox())!
    expect(steps.y + steps.height).toBeLessThanOrEqual(bar.y)
    // Only the step scrolls: the row of steps stays at the top, and Next starts the new step at its top.
    await phone.evaluate(() => document.querySelector('.step:not([hidden])')!.insertAdjacentHTML('beforeend', '<div style="height:3000px"></div>'))
    await phone.evaluate(() => document.getElementById('col')!.scrollBy(0, 1200))
    expect(await phone.evaluate(() => scrollY)).toBe(0)
    expect(await phone.evaluate(() => document.getElementById('col')!.scrollTop)).toBeGreaterThan(1000)
    expect((await phone.locator('#rail').boundingBox())!.y).toBe(steps.y)
    await phone.locator('#prev').tap()
    expect(await phone.evaluate(() => document.getElementById('col')!.scrollTop)).toBe(0)
    expect((await phone.locator('#rail').boundingBox())!.y).toBe(steps.y)
    await context.close()
  })
})
