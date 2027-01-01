import { readdirSync } from 'node:fs'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { test, expect, sample } from './fixtures'

// Convert old CLaaT codelabs (Google's codelab tool) to StepLab.

test('convert a CLaaT export folder, download HTML, reopen it', async ({ home, lab }) => {
  const dialog = await home.openUpload()
  await dialog.convertClaatFolder(sample('claat', 'export'))
  await lab.expectOpen('Build a Syllabus to Study Planner with AI')

  const html = await lab.downloadHtml()
  expect(html.name).toBe('build-a-syllabus-to-study-planner-with-ai.html')
  const titles = html.stepTitles()
  expect(titles[0]).toBe('Overview')
  expect(titles).toContain('Open AI Studio Dashboard')
  expect(titles).toContain('Preview your finished app')
  // The codelab's images came along, inside the file.
  expect(html.text()).toMatch(/<img[^>]*src="data:image\/png;base64,[^"]+"[^>]*data-src="img\/f4cc6546e8ba03e\.png"/)

  const again = await home.openUpload()
  await again.chooseSavedFile(html)
  await again.openLab()
  await lab.openEditor()
  await expect(lab.editorText).toHaveValue(/^---\ntitle: Build a Syllabus to Study Planner with AI/)
})

test('convert a CLaaT markdown file: metadata, durations and asides', async ({ page, home, lab }) => {
  const dialog = await home.openUpload()
  await dialog.chooseLabFiles(sample('claat', 'codelab.md'))
  await dialog.openLab()
  await lab.expectOpen('CLaaT markdown test codelab')
  expect(await lab.stepNames()).toEqual(['Step 0: Introduction', 'Step 1: Install the tools', 'Step 2: Wrap up'])
  await expect(lab.progress).toContainText('8 min left')
  // <aside class="positive"> becomes a Tip, <aside class="negative"> a Warning.
  await expect(lab.step.locator('.callout-tip')).toContainText('This is a positive aside.')
  await expect(page.getByText('Written by StepLab Tests')).toBeVisible()
  await lab.next()
  await expect(lab.step.locator('.callout-warning')).toContainText('This is a negative aside.')

  const html = await lab.downloadHtml()
  expect(html.stepTitles()).toEqual(['Introduction', 'Install the tools', 'Wrap up'])
})

// manual-testing/claat holds a full CLaaT test codelab (real-size images, every kind of content)
// for testing by hand. These keep it converting correctly.
const MANUAL = fileURLToPath(new URL('../manual-testing/claat/', import.meta.url))

test('manual-testing CLaaT export folder converts: 7 steps, 5 images, code, tables, tips and warnings', async ({ page, home, lab }) => {
  const dialog = await home.openUpload()
  await dialog.convertClaatFolder(join(MANUAL, 'export', 'quote-card'))
  await lab.expectOpen('Build a Quote Card Web Page')

  const html = (await lab.downloadHtml()).text()
  expect(html.match(/<section class="step"/g)).toHaveLength(7)
  expect(html.match(/src="data:image\/png;base64,/g)).toHaveLength(5) // every image packed into the file
  for (const lang of ['bash', 'html', 'css', 'javascript']) expect(html).toContain(`<div class="code-bar"><span>${lang}</span>`) // each code block keeps its language
  expect(html.match(/<table/g)).toHaveLength(2)
  expect(html.match(/class="callout callout-tip"/g)).toHaveLength(1) // <aside class="special">
  expect(html.match(/class="callout callout-warning"/g)).toHaveLength(2) // <aside class="warning">
  await expect(page.locator('.rail li')).toHaveCount(7)
})

test('manual-testing CLaaT markdown (.md with its images) converts the same way', async ({ home, lab }) => {
  const dialog = await home.openUpload()
  await dialog.chooseLabFiles([join(MANUAL, 'source', 'quote-card.md'), ...readdirSync(join(MANUAL, 'source', 'img')).map((f) => join(MANUAL, 'source', 'img', f))])
  await dialog.openLab()
  await lab.expectOpen('Build a Quote Card Web Page')
  const html = (await lab.downloadHtml()).text()
  expect(html.match(/<section class="step"/g)).toHaveLength(7)
  expect(html.match(/src="data:image\/png;base64,/g)).toHaveLength(5)
})
