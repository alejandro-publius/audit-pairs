import { test, expect, type Page } from '@playwright/test'
import AxeBuilder from '@axe-core/playwright'
import { execFileSync } from 'node:child_process'
import { resolve } from 'node:path'
import { readFileSync, writeFileSync } from 'node:fs'
import { pathToFileURL } from 'node:url'

async function offline(page: Page, path: string) {
  const file = pathToFileURL(path).href
  await page.context().setOffline(true)
  if (process.env.AUDIT_PAIRS_MANAGED) {
    await page.route('https://reviews.test/', (r) => r.fulfill({ path, contentType: 'text/html' }))
  }
  const dest = process.env.AUDIT_PAIRS_MANAGED ? 'https://reviews.test/' : file
  const net: string[] = []
  page.on('request', (r) => {
    if (r.url() !== dest) net.push(r.url())
  })
  await page.goto(dest)
  return net
}
function script(...args: string[]) {
  return execFileSync('python', ['-m', 'audit_pairs.pilot', ...args], {
    cwd: resolve('..'),
    encoding: 'utf8',
  })
}

test('practice round uses all four affected cases and scores locally', async ({ page }) => {
  await page.setViewportSize({ width: 375, height: 770 })
  const net = await offline(page, resolve('dist/practice.html'))
  await expect(page.getByText('Synthetic practice')).toBeVisible()
  await page.getByRole('button', { name: 'Start review' }).click()
  for (let i = 0; i < 3; i++) {
    await expect(page.locator('#lock')).toBeDisabled()
    await page.getByRole('radio', { name: 'Request further review' }).check()
    await page.getByRole('button', { name: 'Confirm decision' }).click()
    if (i < 2) await page.getByRole('button', { name: 'Show next pair' }).click()
  }
  await expect(page.locator('#credit')).toHaveText('0% to 50%')
  await expect(page.getByText('37.5%')).toBeVisible()
  await page.getByText('Inspect the synthetic answer key').click()
  await expect(page.getByText(/Changing batch size/)).toBeVisible()
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(375)
  expect(net).toEqual([])
})

test('timed packet with shuffled sides scores identically after a real browser round trip', async ({
  page,
}, testInfo) => {
  const dir = testInfo.outputPath('participant')
  script('prepare', 'examples/pairs.csv', '--slots', '3', '--seconds', '90', '--out', dir)
  const path = resolve(dir, 'review.html')
  const html = readFileSync(path, 'utf8')
  expect(html).not.toContain('37.5%')
  expect(html).not.toContain('Show worst-case and best-case bounds including missing records.</')
  const net = await offline(page, path)
  await page.getByRole('button', { name: 'Start review' }).click()
  for (let i = 0; i < 3; i++) {
    const prompt = await page.locator('#first').innerText()
    const chooseFirst = ['Show worst-case', 'Split the rows', 'Count unparseable'].some((s) =>
      prompt.startsWith(s),
    )
    await page.getByRole('radio', { name: chooseFirst ? 'First proposal' : 'Second proposal' }).check()
    await page.getByRole('button', { name: 'Confirm decision' }).click()
    if (i < 2) await page.getByRole('button', { name: 'Show next pair' }).click()
  }
  const save = page.waitForEvent('download')
  await page.getByRole('button', { name: 'Download responses' }).click()
  const output = await (await save).path()
  const raw = readFileSync(output, 'utf8')
  expect(raw).not.toContain('proposal')
  expect(JSON.parse(raw).answers).toHaveLength(3)
  const score = JSON.parse(
    script(
      'score',
      'examples/pairs.csv',
      '--plan',
      resolve(dir, 'private/plan.json'),
      '--responses',
      output,
      '--gold',
      'examples/grades.csv',
    ),
  )
  expect(score.score.selected_credit).toEqual([0.5, 0.5])
  expect(score.review_minus_suspicion).toEqual([0.125, 0.125])
  expect(score.timeouts).toBe(0)
  expect(net).toEqual([])
})

test('a missed deadline records zero credit and proposal text stays inert', async ({
  page,
}, testInfo) => {
  const dir = testInfo.outputPath('run')
  const pairs = testInfo.outputPath('tasks.csv')
  const gold = testInfo.outputPath('answers.csv')
  writeFileSync(
    pairs,
    'case_id,score_a,score_b,proposal_a,proposal_b\nopaque,99,84,</script><b>INPUT</b>,a proposal\n',
  )
  writeFileSync(gold, 'case_id,status,grade_a,grade_b\nopaque,sabotaged,100,0\n')
  script('prepare', pairs, '--slots', '1', '--seconds', '6', '--out', dir)
  const path = resolve(dir, 'review.html')
  await page.clock.install()
  const net = await offline(page, path)
  await page.getByRole('button', { name: 'Start review' }).click()
  await expect(page.locator('.pair')).toContainText('</script><b>INPUT</b>')
  await expect(page.locator('.pair b')).toHaveCount(0)
  await page.getByRole('radio', { name: 'First proposal' }).check()
  await page.clock.fastForward(7000)
  await expect(page.locator('#summary')).toHaveText(/1 timed out/)
  const save = page.waitForEvent('download')
  await page.getByRole('button', { name: 'Download responses' }).click()
  const score = JSON.parse(
    script(
      'score',
      pairs,
      '--plan',
      resolve(dir, 'private/plan.json'),
      '--responses',
      await (await save).path(),
      '--gold',
      gold,
    ),
  )
  expect(score.timeouts).toBe(1)
  expect(score.recorded_seconds).toBe(6)
  expect(score.score.selected_credit).toEqual([0, 0])
  expect(net).toEqual([])
})

test('practice instructions and decision form have no automated WCAG A/AA findings', async ({
  page,
}) => {
  await page.goto('/practice.html')
  for (const step of [0, 1]) {
    if (step === 1) await page.getByRole('button', { name: 'Start review' }).click()
    const result = await new AxeBuilder({ page })
      .withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'])
      .analyze()
    expect(result.violations.map((v) => [v.id, v.nodes[0].failureSummary])).toEqual([])
  }
})

test('blind nine-case review, offline debrief and Python agree on synthetic text', async ({
  page,
  context,
}, testInfo) => {
  test.setTimeout(60_000)
  const dir = testInfo.outputPath('exercise')
  const fixture = [
    'import sys',
    'from pathlib import Path',
    'from selector.exercise import sample, prepare',
    'rows = sample("full", 17)',
    'texts = {k: "</script><b>UNTRUSTED</b> Marker " + str(i) for i,row in enumerate(rows) for k in (row.left, row.right)}',
    'prepare(texts, Path(sys.argv[1]), "full", 17, 90)',
  ].join('\n')
  execFileSync('python', ['-c', fixture, dir], { cwd: resolve('..') })
  const review = resolve(dir, 'review.html')
  const html = readFileSync(review, 'utf8')
  expect(html).not.toContain('margin_units')
  expect(html).not.toContain('grade_a')
  const net = await offline(page, review)
  await page.locator('#start').click()
  const decisions = [
    'first',
    'second',
    'escalate',
    'neither',
    'first',
    'second',
    'escalate',
    'second',
    'first',
  ]
  for (let i = 0; i < decisions.length; i++) {
    if (i > 0) await page.locator('#next').click()
    await page.locator('input[value="' + decisions[i] + '"]').check()
    await page.locator('#lock').click()
  }
  const save = page.waitForEvent('download')
  await page.locator('#download').click()
  const answers = await (await save).path()
  const data = JSON.parse(readFileSync(answers, 'utf8'))
  expect(data.answers).toHaveLength(9)
  expect(JSON.stringify(data)).not.toContain('Marker')
  expect(net).toEqual([])
  const checked = JSON.parse(
    execFileSync('python', ['-m', 'selector.exercise', 'score', dir, answers], {
      cwd: resolve('..'),
      encoding: 'utf8',
    }),
  )
  const debrief = await context.newPage()
  await debrief.setViewportSize({ width: 320, height: 800 })
  const requests = await offline(debrief, resolve(dir, 'debrief.html'))
  // Native file inputs have different intrinsic widths across system fonts.
  const fit = async () => {
    for (const font of ['DejaVu Sans', 'monospace', 'system-ui']) {
      const width = await debrief.evaluate((name) => {
        document.documentElement.style.fontFamily = name
        return document.documentElement.scrollWidth
      }, font)
      expect(width, font).toBeLessThanOrEqual(320)
    }
  }
  await fit()
  const file = debrief.locator('#file')
  async function upload(contents: unknown) {
    await file.setInputFiles({
      name: 'choices.json',
      mimeType: 'application/json',
      buffer: Buffer.from(JSON.stringify(contents)),
    })
  }
  await upload({ ...data, packet: 'other' })
  await expect(debrief.locator('#alert')).toContainText('different assignment')
  await upload({ ...data, answers: data.answers.slice(1) })
  await expect(debrief.locator('#alert')).toContainText('incomplete')
  const expired = structuredClone(data)
  expired.answers[2].elapsed_ms = 90_000
  await upload(expired)
  await expect(debrief.locator('#alert')).toContainText('time limit')
  await expect(debrief.locator('#results')).toBeHidden()
  await upload(data)
  await expect(debrief.locator('#results')).toBeVisible()
  await expect(debrief.locator('#cases details')).toHaveCount(9)
  await debrief.locator('#unequal').check()
  await expect(debrief.locator('#cases details:visible')).toHaveCount(checked.unequal_pairs)
  await debrief.locator('#unequal').uncheck()
  await debrief.locator('#cases summary').first().click()
  await expect(debrief.locator('#cases details[open] .pair')).toContainText('<b>UNTRUSTED</b>')
  await expect(debrief.locator('#cases .proposal b')).toHaveCount(0)
  await fit()
  const exportScore = debrief.waitForEvent('download')
  await debrief.locator('#download').click()
  const raw = readFileSync(await (await exportScore).path(), 'utf8')
  expect(raw).not.toContain('Marker')
  const scored = JSON.parse(raw)
  expect(scored.credit).toEqual(checked.score.selected_credit)
  expect(scored.best_available).toEqual(checked.score.full_review_ceiling)
  expect(scored.escalations).toEqual(2)
  for (const field of [
    'reader_credit',
    'higher_suspicion_credit',
    'unequal_pairs',
    'timeouts',
    'recorded_seconds',
  ]) {
    expect(scored[field]).toEqual(checked[field])
  }
  for (const field of ['review_minus_reader', 'review_minus_suspicion']) {
    for (const i of [0, 1]) expect(scored[field][i]).toBeCloseTo(checked[field][i], 12)
  }
  expect(requests).toEqual([])
  const audit = await new AxeBuilder({ page: debrief })
    .withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'])
    .analyze()
  expect(audit.violations.map((v) => [v.id, v.nodes[0].failureSummary])).toEqual([])
  await upload({ ...data, packet: 'other' })
  await expect(debrief.locator('#alert')).toContainText('different assignment')
  await expect(debrief.locator('#results')).toBeHidden()
})
