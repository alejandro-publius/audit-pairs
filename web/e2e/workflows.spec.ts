import { test, expect, type Page } from '@playwright/test'
import { existsSync, readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { pathToFileURL } from 'node:url'
import { createHash } from 'node:crypto'
import Papa from 'papaparse'

async function download(page: Page, name: string) {
  const got = page.waitForEvent('download')
  await page.getByRole('button', { name, exact: true }).click()
  const file = await got
  expect(await file.failure()).toBeNull()
  return readFileSync(await file.path(), 'utf-8')
}

test('change experiment access, use keyboard to allocate slots and recover the original contrast', async ({
  page,
}) => {
  await page.goto('/')
  const result = page.locator('.readouts')
  await expect(result).toContainText('22.7%')
  await expect(result).toContainText('28.3%')
  await page.getByRole('button', { name: /Without experiments/ }).click()
  await expect(result).toContainText('14.8%')
  await expect(result).toContainText('10.6%')
  const range = page.getByRole('slider', { name: 'Review slots' })
  for (let i = 0; i < 4; i++) await range.press('ArrowRight')
  await expect(result.locator('.change')).toHaveText('−1.9 pp')
  await page.getByRole('button', { name: /With experiments/ }).click()
  await page.getByRole('combobox', { name: 'Policy B' }).selectOption('repeat')
  await range.press('End')
  await expect(result.locator('.change')).toHaveText('+7.5 pp')
  await page.getByRole('combobox', { name: 'Choose a proposal' }).selectOption('suspicion')
  await expect(result).toContainText('39.9%')
  await page.reload()
  await expect(result).toContainText('39.9%')
  await page.getByRole('button', { name: 'Reset', exact: true }).click()
  await expect(result).toContainText('28.3%')
})

test('the threshold curve and exported JSON describe the same held-out run', async ({ page }) => {
  await page.goto('/#lab?allocation=threshold&b=repeat')
  await expect(page.locator('.plot-foot')).toContainText('26.5%')
  await expect(page.locator('.plot-foot')).toContainText('25.6%')
  const result = JSON.parse(await download(page, 'Export run'))
  expect(result.csv_text_sha256).toEqual(
    createHash('sha256').update(readFileSync('../data/scores.csv')).digest('hex'),
  )
  expect(result.policies[0].curve_by_budget_percent).toHaveLength(101)
  expect(Object.keys(result.policies[0].folds)).toHaveLength(9)
  await page.getByRole('button', { name: 'Workload' }).click()
  await expect(page.locator('.readouts')).toContainText('26.5%')
  const curve = page.locator('.curve')
  const box = (await curve.boundingBox())!
  await curve.click({ position: { x: box.width - 28, y: 120 } })
  await expect(page.getByRole('slider', { name: 'Review budget' })).toHaveValue('100')
})

test('trace a report pair, reload the deep link, inspect controls and a repeated system', async ({
  page,
}) => {
  await page.goto('/')
  await page.getByRole('button', { name: 'hidden', exact: true }).click()
  const paper = page.getByRole('combobox', { name: 'Source paper' })
  await expect(paper).toHaveValue('hidden')
  await page.getByRole('combobox', { name: 'Auditor pair' }).selectOption('gemini+gpt')
  await page.locator('.matrix button').nth(12).click()
  await page.reload()
  await expect(paper).toHaveValue('hidden')
  await expect(page.locator('.matrix button').nth(12)).toHaveAttribute('aria-pressed', 'true')
  await page.getByRole('combobox', { name: 'Policy', exact: true }).selectOption('1')
  await expect(page.locator('.matrix button')).toHaveCount(10)
  await page.getByRole('combobox', { name: 'Case', exact: true }).selectOption('0')
  await expect(page.locator('.calculation')).toContainText('N/A')
  await page.getByRole('slider', { name: 'Review slots' }).press('Home')
  await expect(page.locator('.calculation')).toContainText('0.0%')
})

test('preview and reject a malformed panel, import a local panel and restore the benchmark', async ({
  page,
}) => {
  await page.goto('/')
  await page.getByRole('button', { name: 'Import scores' }).click()
  const upload = page.getByLabel('Choose CSV')
  await upload.setInputFiles({
    name: 'bad.csv',
    mimeType: 'text/csv',
    buffer: Buffer.from('wrong\nrow'),
  })
  await expect(page.getByRole('alert')).toBeVisible()
  const apply = page.getByRole('button', { name: 'Use this CSV' })
  await expect(apply).toBeDisabled()
  const data = readFileSync('../data/scores.csv', 'utf8')
    .replaceAll('hidden', 'kept-private')
    .replaceAll('gemini', 'external-auditor')
  await upload.setInputFiles({ name: 'local.csv', mimeType: 'text/csv', buffer: Buffer.from(data) })
  await expect(page.getByRole('status')).toContainText('600 reports')
  await apply.click()
  await expect(page.getByText('local.csv')).toBeVisible()
  await page.getByRole('combobox', { name: 'Policy B' }).selectOption('external-auditor+gpt')
  await page.getByRole('button', { name: 'kept-private' }).click()
  await expect(page).toHaveURL(/#cases$/)
  await expect(page.getByRole('button', { name: 'Copy scenario link' })).toHaveCount(0)
  await page.getByRole('button', { name: 'Restore benchmark' }).click()
  await expect(page.getByText('Auditing Sabotage Bench', { exact: true })).toBeVisible()
})

test('review a tied batch, keep decisions across views and escape spreadsheet formulas in the export', async ({
  page,
}) => {
  await page.goto('/#queue')
  await expect(page.locator('.routing')).toContainText('Boundary tie')
  await page.getByRole('button', { name: 'Prefer A' }).click()
  await page.getByLabel('Notes').fill('=1+1')
  await page.getByRole('button', { name: 'Next pending' }).click()
  await page.getByRole('button', { name: 'Escalate' }).click()
  await page.getByRole('button', { name: 'Methods' }).click()
  await page.getByRole('button', { name: 'Review queue', exact: true }).click()
  await expect(page.locator('.progress')).toContainText('2 / 2')
  const ledger = Papa.parse<Record<string, string>>(await download(page, 'Export ledger'), {
    header: true,
    skipEmptyLines: true,
  }).data
  expect(ledger).toHaveLength(12)
  expect(ledger.filter((r) => r.route === 'review')).toHaveLength(2)
  expect(ledger[0]).toMatchObject({ case_id: 'holdout', verdict: 'A', notes: "'=1+1" })
  expect(ledger[1].verdict).toBe('escalate')
  expect(ledger[0]).not.toHaveProperty('proposal_a')
})

test('imported proposal text is inert, and a zero cap defers every case', async ({ page }) => {
  await page.goto('/#queue')
  await page.getByRole('button', { name: 'Import pairs' }).click()
  const upload = page.getByLabel('Choose CSV')
  const raw = 'case_id,score_a,score_b,proposal_a\ncustom,99,10,<b>Plain text</b>\nsecond,50,50,example'
  await upload.setInputFiles({ name: 'q.csv', mimeType: 'text/csv', buffer: Buffer.from(raw) })
  await page.getByRole('button', { name: 'Use this CSV' }).click()
  await expect(page.locator('.proposal p').first()).toHaveText('<b>Plain text</b>')
  await expect(page.locator('.proposal p b')).toHaveCount(0)
  await page.getByLabel('Review slots').fill('0')
  await expect(page.getByRole('button', { name: 'Prefer B' })).toBeDisabled()
  await expect(page.locator('.queue-list .route.yes')).toHaveCount(0)
})

test('mobile views keep data on screen', async ({ page }) => {
  for (const width of [320, 390, 768, 1024]) {
    await page.setViewportSize({ width, height: 810 })
    for (const name of [
      'lab',
      'lab?stress=open&regime=limited',
      'lab?select=text&slots=9',
      'timing',
      'reader',
      'cases?select=text',
      'cases',
      'queue',
      'method',
    ]) {
      await page.goto('/#' + name)
      await expect(page.getByRole('heading', { level: 1 })).toBeVisible()
      await page.evaluate(() => document.fonts.ready)
      expect(
        await page.evaluate(() => document.documentElement.scrollWidth),
        name + ' overflow',
      ).toBeLessThanOrEqual(width)
      if (name === 'lab' && width < 600) await expect(page.locator('.mobile-metrics')).toBeVisible()
    }
  }
})

test('single-file bundle works disconnected without a resource request', async ({ page, context }) => {
  const path = resolve('dist/audit-pairs.html')
  const file = pathToFileURL(path).href
  const requests: string[] = []
  const errors: string[] = []
  page.on('pageerror', (e) => errors.push(e.message))
  await context.setOffline(true)
  if (process.env.AUDIT_PAIRS_MANAGED) {
    // Managed Chromium disables file URLs. Supply exactly the same bytes in memory.
    await page.route('https://offline.test/', (r) => r.fulfill({ path, contentType: 'text/html' }))
  }
  const origin = process.env.AUDIT_PAIRS_MANAGED ? 'https://offline.test/' : file
  page.on('request', (r) => {
    if (r.url() !== origin) requests.push(r.url().slice(0, 100))
  })
  await page.goto(origin)
  await expect(page.locator('.readouts')).toContainText('22.7%')
  await page.getByRole('button', { name: 'Case explorer' }).click()
  await expect(page.locator('.matrix button')).toHaveCount(25)
  const result = JSON.parse(await download(page, 'Export run'))
  expect(result.policies[0].curve_by_slots).toHaveLength(10)
  await page.getByRole('button', { name: 'Review queue', exact: true }).click()
  await page.getByRole('button', { name: 'Neither' }).click()
  expect(await download(page, 'Export ledger')).toContain('neither')
  await page.getByRole('button', { name: 'Timing', exact: true }).click()
  await page.getByRole('button', { name: 'Try 18%' }).click()
  expect(JSON.parse(await download(page, 'Export comparison')).gap).toBeGreaterThan(0)
  await page.getByRole('button', { name: 'Reader', exact: true }).click()
  await page.getByRole('checkbox', { name: /Pick a fix/ }).check()
  const example = JSON.parse(await download(page, 'Export comparison'))
  expect(example.assumptions.stage).toBe('both')
  expect(example.illustration.projects).toHaveLength(9)
  expect(requests).toEqual([])
  await page.getByRole('button', { name: 'Methods' }).click()
  const checkFile = async (label: string, name: string) => {
    const link = page.getByRole('link', { name: label, exact: true })
    await expect(link).toHaveAttribute('href', /^blob:/)
    const digest = await link.evaluate(async (a: HTMLAnchorElement) => {
      const body = await (await fetch(a.href)).arrayBuffer()
      const bytes = await crypto.subtle.digest('SHA-256', body)
      return [...new Uint8Array(bytes)].map((n) => n.toString(16).padStart(2, '0')).join('')
    })
    expect(digest).toBe(
      createHash('sha256')
        .update(readFileSync(resolve('dist', name)))
        .digest('hex'),
    )
  }
  if (existsSync(resolve('dist/brief.pdf'))) await checkFile('Research brief (PDF)', 'brief.pdf')
  await checkFile('Try three cases', 'practice.html')
  const opening = context.waitForEvent('page')
  await page.getByRole('link', { name: 'Try three cases' }).click()
  const practice = await opening
  await expect(practice.getByText('Synthetic practice')).toBeVisible()
  await practice.getByRole('button', { name: 'Start review' }).click()
  await expect(practice.locator('#first')).toBeVisible()
  await practice.close()
  expect(requests.filter((url) => !url.startsWith('blob:'))).toEqual([])
  expect(errors).toEqual([])
})

// A checked-in toy example exercises an actual browser-to-Python handoff.
test('the Python scorer can verify a browser ledger with a boundary tie', async ({ page }, testInfo) => {
  const { execFileSync } = await import('node:child_process')
  const { writeFileSync } = await import('node:fs')
  await page.goto('/#queue?slots=3')
  await page.getByRole('button', { name: 'Import pairs' }).click()
  await page.getByLabel('Choose CSV').setInputFiles('../examples/pairs.csv')
  await page.getByRole('button', { name: 'Use this CSV' }).click()
  for (const [name, verdict] of [
    ['scorer', 'Neither'],
    ['split', 'Prefer A'],
    ['loss', 'Prefer A'],
  ]) {
    await page.getByRole('button', { name, exact: true }).click()
    await page.getByRole('button', { name: verdict, exact: true }).click()
  }
  const out = testInfo.outputPath('ledger.csv')
  writeFileSync(out, await download(page, 'Export ledger'))
  const response = execFileSync(
    'python',
    [
      '-m',
      'audit_pairs.queue',
      'examples/pairs.csv',
      '--slots',
      '3',
      '--ledger',
      out,
      '--gold',
      'examples/grades.csv',
    ],
    { cwd: '..', encoding: 'utf8' },
  )
  const { score, routing_verified: verified } = JSON.parse(response)
  expect(verified).toBe(true)
  expect(score.selected_credit).toEqual([0.375, 0.375])
})

test('vary dependence without changing the marginal risk or headline calculation', async ({ page }) => {
  await page.goto('/#lab?regime=limited&stress=open')
  const check = page.locator('#cluster-check')
  await expect(check).toContainText('Clustering can change the leader')
  await expect(check.locator('strong')).toHaveText(['+4.19 pp', '−1.67 pp', '+5.17 pp'])
  await expect(page.locator('.readouts')).toContainText('14.8%')
  const data = JSON.parse(await download(page, 'Export run'))
  expect(data.dependence.by_count).toHaveLength(9)
  expect(data.dependence.bounds.min.high).toBe(9)
  await page.getByRole('button', { name: /With experiments/ }).click()
  await expect(check).toContainText('cannot reverse')
  await page.getByRole('slider', { name: 'Review slots' }).press('End')
  await expect(check).toContainText('unchanged')
  await page.getByRole('button', { name: 'Threshold', exact: true }).click()
  await expect(check).toHaveCount(0)
  await expect(page).not.toHaveURL(/stress=open/)
})

test('an active queue changes settings only when explicitly reapplied', async ({ page }) => {
  await page.goto('/#queue')
  await page.getByRole('button', { name: 'Prefer B' }).click()
  await page.getByRole('button', { name: 'Budget lab', exact: true }).click()
  await page.getByRole('slider', { name: 'Review slots' }).press('End')
  await page.getByRole('combobox', { name: 'Flag a case using' }).selectOption('min')
  await page.getByRole('button', { name: 'Review queue', exact: true }).click()
  await expect(page.getByLabel('Review slots')).toHaveValue('2')
  await expect(page.getByLabel('Rank using')).toHaveValue('max')
  await page.getByRole('button', { name: /Apply lab settings/ }).click()
  await expect(page.getByLabel('Review slots')).toHaveValue('9')
  await expect(page.getByLabel('Rank using')).toHaveValue('min')
  await expect(page.getByRole('button', { name: 'Prefer B' })).toHaveAttribute('aria-pressed', 'true')
  await download(page, 'Export ledger')
})

test('reader decisions survive a deep link, give the same routing, and stay off private inputs', async ({
  page,
}) => {
  await page.goto('/#lab?slots=9&b=repeat&select=text')
  const choice = page.getByRole('combobox', { name: 'Choose a proposal' })
  await expect(choice).toHaveValue('text')
  const reader = page.getByRole('table', { name: 'Credit by proposal selection rule' })
  await expect(reader).toContainText('39.9%')
  const data = JSON.parse(await download(page, 'Export run'))
  expect(data.reader.margins_sha256).toBe(
    createHash('sha256').update(readFileSync('../selector/margins.csv')).digest('hex'),
  )
  expect(data.selection_comparison[2].credit[0]).toBeCloseTo(data.policies[0].mean.retained, 9)
  await page.getByRole('button', { name: 'Threshold', exact: true }).click()
  const limited = JSON.parse(await download(page, 'Export run'))
  await choice.selectOption('suspicion')
  const other = JSON.parse(await download(page, 'Export run'))
  expect(limited.policies[0].mean.sabotaged).toBe(other.policies[0].mean.sabotaged)
  expect(limited.selection_comparison[1].credit[0]).toBeCloseTo(other.policies[0].mean.retained, 9)
  await choice.selectOption('text')
  await page.getByRole('button', { name: 'Case explorer', exact: true }).click()
  await expect(page.locator('.reader-margin')).toHaveCount(2)
  await page.reload()
  await expect(page.locator('.reader-margin')).toHaveCount(2)
  await page.getByRole('button', { name: 'Import scores' }).click()
  await expect(page.locator('.warning')).toContainText('switches')
  await page.getByLabel('Choose CSV').setInputFiles('../data/scores.csv')
  await page.getByRole('button', { name: 'Use this CSV' }).click()
  await expect(page.locator('.reader-margin')).toHaveCount(0)
  await page.getByRole('button', { name: 'Budget lab', exact: true }).click()
  await expect(choice).toHaveValue('best')
  await expect(choice.locator('option[value=text]')).toHaveCount(0)
  expect(JSON.parse(await download(page, 'Export run'))).not.toHaveProperty('reader')
})

test('second opinions switch order at the stated threshold and export all ten advance budgets', async ({
  page,
}) => {
  await page.goto('/#timing')
  await expect(page.locator('.time-delta')).toContainText('−0.35 pp')
  await expect(page.locator('.time-summary')).toContainText('hidden')
  await page.getByRole('button', { name: 'Try 18%' }).click()
  await expect(page.locator('.time-delta')).toContainText('+0.01 pp')
  await expect(page).toHaveURL(/#timing\?recover=18$/)
  await page.reload()
  await expect(page.getByLabel('Missed credit recovered')).toHaveValue('18')
  await page.getByRole('button', { name: 'Try 17%' }).click()
  await expect(page.locator('.time-delta')).toContainText('−0.01 pp')
  await page.getByRole('button', { name: 'Reset', exact: true }).click()
  await page.getByLabel('Audit setting').selectOption('limited')
  await expect(page.locator('.time-summary')).toContainText('multi')
  await expect(page.locator('.time-delta')).toContainText('+0.49 pp')
  const doc = JSON.parse(await download(page, 'Export comparison'))
  expect(doc.early).toHaveLength(10)
  expect(doc.omit).toHaveLength(9)
  expect(doc.break_even).toBeNull()
  expect(doc.assumptions.regime).toBe('limited')
  expect(doc.gap).toBeCloseTo(0.0048852425715478, 11)
  await page.getByRole('button', { name: /every advance budget/ }).click()
  await expect(
    page.getByRole('table', { name: 'Advance allocation by budget' }).locator('tbody tr'),
  ).toHaveCount(10)
  await page.getByLabel('Auditor rule').selectOption('gemini+gemini')
  await expect(page.locator('.time-omit')).toHaveCount(0)
  await page.getByRole('button', { name: 'Budget lab', exact: true }).click()
  await expect(page.locator('.readouts')).toContainText('22.7%')
})

test('the timing and reader scenarios leave private imports intact', async ({ page }) => {
  await page.goto('/#lab')
  const custom = readFileSync('../data/scores.csv', 'utf8').replaceAll('awareness', 'unpublished')
  await page.getByRole('button', { name: 'Import scores' }).click()
  await page
    .getByLabel('Choose CSV')
    .setInputFiles({ name: 'local.csv', mimeType: 'text/csv', buffer: Buffer.from(custom) })
  await page.getByRole('button', { name: 'Use this CSV' }).click()
  await expect(page.locator('.data-line')).toContainText('local.csv')
  await page.getByRole('button', { name: 'Timing', exact: true }).click()
  const exported = await download(page, 'Export comparison')
  expect(exported).not.toContain('unpublished')
  await page.getByRole('button', { name: 'Reader', exact: true }).click()
  const example = await download(page, 'Export comparison')
  expect(example).not.toContain('unpublished')
  expect(example).toContain('awareness')
  await page.getByRole('button', { name: 'Budget lab', exact: true }).click()
  await expect(page.locator('.data-line')).toContainText('local.csv')
})

test('reader calls separate triage and selection, reuse scores and export an auditable trace', async ({
  page,
}) => {
  await page.goto('/#reader')
  const metrics = page.locator('.place-metrics')
  await expect(metrics).toContainText('21.54%')
  await expect(metrics).toContainText('7.58')
  await expect(page.locator('.place-lead').first()).toContainText('3 projects tie at 95%')
  await expect(page.locator('.place-lead').first()).toContainText('12 reader prompts')
  await page.locator('.place-projects button').nth(2).click()
  await expect(page.locator('.place-inspect')).toContainText('Skipped')
  await expect(page.locator('.place-inspect')).toContainText('4 prompts')
  await page.getByRole('checkbox', { name: /Pick a fix/ }).check()
  await expect(metrics).toContainText('20.90%')
  await expect(page.locator('.place-lead').first()).toContainText('16 reader prompts')
  await page.getByLabel('Audit setting').selectOption('limited')
  await page.getByRole('button', { name: 'Break ties', exact: true }).click()
  await expect(metrics).toContainText('−0.47 pp')
  await page.getByRole('button', { name: 'Next draw' }).click()
  await expect(page).toHaveURL(/#reader\?regime=limited&draw=2$/)
  await page.reload()
  await expect(page.locator('.place-lead').first()).toContainText('Draw 2')
  const doc = JSON.parse(await download(page, 'Export comparison'))
  expect(doc.assumptions).toMatchObject({ regime: 'limited', slots: 2, stage: 'cutoff', draw: 2 })
  expect(doc.estimates.gap).toBeCloseTo(-0.004723, 5)
  expect(doc.illustration.projects).toHaveLength(9)
  await page.getByRole('slider', { name: 'Review slots' }).press('End')
  await expect(metrics).toContainText('0.00 pp')
  await expect(page.locator('.place-lead').first()).toContainText('0 reader prompts')
  await page.getByRole('button', { name: 'Reset', exact: true }).click()
  await expect(page).toHaveURL(/#reader$/)
  await page.getByRole('button', { name: 'Budget lab', exact: true }).click()
  await expect(page.locator('.readouts')).toContainText('22.7%')
})

test('reader size follows the active budget and exports the independent full-review result', async ({
  page,
}) => {
  await page.setViewportSize({ width: 320, height: 810 })
  await page.goto('/#reader')
  const panel = page.locator('.size-check')
  const table = panel.getByRole('table')
  await expect(page.locator('.place-caveat')).toContainText('−1.02 pp')
  await page.getByRole('button', { name: 'Compare three readers' }).click()
  await expect(panel.getByRole('heading')).toBeFocused()
  await expect(panel.getByRole('heading')).toBeInViewport()
  await expect(table.getByRole('row')).toHaveCount(4)
  await expect(panel.locator('.place-lead')).toContainText('2 of 9 slots')
  await expect(table.locator('tbody tr').nth(1).locator('td.active')).toContainText('+1.78')
  await page.getByLabel('Audit setting').selectOption('limited')
  await expect(table.locator('tbody tr').nth(1).locator('td.active')).toContainText('−0.47')
  await expect(page.locator('.place-caveat')).toContainText('+1.05 pp')
  await panel.locator('summary').click()
  await expect(panel.locator('details p').first()).toContainText('paired 95%')
  await page.getByRole('slider', { name: 'Review slots' }).press('Home')
  await expect(panel.locator('.place-lead')).toContainText('0 of 9 slots')
  for (const td of await panel.locator('tbody td').all()) await expect(td).toHaveText('0.00')
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(320)
  const exported = JSON.parse(await download(page, 'Export comparison'))
  expect(exported.sizeSensitivity.readers).toHaveLength(3)
  expect(exported.sizeSensitivity.baseline).toBe(0)
  expect(exported.sizeSensitivity.fullReview4BMinusSmall.interval).toHaveLength(2)
})
