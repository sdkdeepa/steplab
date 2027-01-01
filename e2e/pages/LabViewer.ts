import { expect, type Locator, type Page } from '@playwright/test'
import type { Scratch } from '../fixtures'
import type { SavedFile } from './SavedFile'

/** An open lab on the website: header, step list, the step itself, pager, editor and finish pop-up. */
export class LabViewer {
  readonly title: Locator
  readonly progress: Locator
  readonly stepList: Locator
  readonly step: Locator
  readonly stepHeading: Locator
  readonly congrats: Locator
  readonly editorText: Locator

  constructor(
    private readonly page: Page,
    private readonly scratch: Scratch,
  ) {
    this.title = page.locator('.lab-head h1')
    this.progress = page.locator('.lab-head p').first()
    this.stepList = page.getByRole('navigation', { name: 'Steps' })
    this.step = page.locator('article.sheet')
    this.stepHeading = this.step.locator('h2').first()
    this.congrats = page.getByRole('dialog', { name: 'Congratulations!' })
    this.editorText = page.getByRole('textbox', { name: 'Lab markdown' })
  }

  async expectOpen(title: string) {
    await expect(this.title).toHaveText(title)
  }

  /** "Step 0: Overview", "Step 1: Set up", … as listed in the side rail. */
  stepNames() {
    return this.stepList.getByRole('button').evaluateAll((b) => b.map((x) => x.getAttribute('aria-label')))
  }

  next() {
    return this.page.getByRole('button', { name: 'Next →' }).click()
  }

  back() {
    return this.page.getByRole('button', { name: '← Back' }).click()
  }

  finish() {
    return this.page.getByRole('button', { name: 'Finish ✓' }).click()
  }

  goToStep(name: string) {
    return this.stepList.getByRole('button', { name }).click()
  }

  /** The question asked on every Download HTML (computers only): add the "Draw to explain" whiteboard button? */
  get whiteboardQuestion() {
    return this.page.getByRole('dialog', { name: 'Add a whiteboard to your workshop?' })
  }

  /**
   * Downloads the lab as one HTML file. On a computer it answers the whiteboard question
   * (no button unless `whiteboard` is true); on a phone there is no question.
   */
  async downloadHtml({ whiteboard = false }: { whiteboard?: boolean } = {}): Promise<SavedFile> {
    const download = this.page.waitForEvent('download')
    await this.page.getByRole('button', { name: 'Download HTML' }).click()
    if (await this.page.evaluate(() => matchMedia('(hover: hover) and (pointer: fine)').matches && !/Android|iPhone|iPad|Mobile/i.test(navigator.userAgent))) {
      await this.whiteboardQuestion.getByRole('button', { name: whiteboard ? 'Add whiteboard button' : 'Download without it' }).click()
    }
    return this.scratch.save(await download)
  }

  async openEditor() {
    await this.page.getByRole('button', { name: 'Edit markdown' }).click()
    await expect(this.editorText).toBeVisible()
  }

  async saveMarkdown(): Promise<SavedFile> {
    const [download] = await Promise.all([
      this.page.waitForEvent('download'),
      this.page.getByRole('button', { name: 'Save .md' }).click(),
    ])
    return this.scratch.save(download)
  }
}
