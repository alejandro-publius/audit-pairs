// Regenerate the README images using the built app. No edited or simulated UI.
import { chromium } from '@playwright/test'
import { readFileSync } from 'node:fs'

const browser = await chromium.launch({ executablePath: process.env.AUDIT_PAIRS_CHROMIUM })
try {
  const page = await browser.newPage({ viewport: { width: 1366, height: 1240 }, deviceScaleFactor: 1 })
  const html = readFileSync('dist/audit-pairs.html', 'utf8')
  await page.route('https://lab.test/', (route) =>
    route.fulfill({ body: html, contentType: 'text/html' }),
  )
  for (const [name, hash, last] of [
    ['budget-lab', 'lab?regime=limited', '.instrument'],
    ['case-explorer', 'cases?choice=3-5', '.case-layout'],
    ['review-queue', 'queue', '.queue-layout'],
  ]) {
    await page.goto('https://lab.test/#' + hash)
    await page.locator(last).waitFor()
    await page.evaluate(() => document.fonts.ready)
    await page.evaluate(
      () => new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve))),
    )
    const rect = await page.locator(last).boundingBox()
    await page.screenshot({
      path: '../docs/' + name + '.png',
      clip: { x: 0, y: 0, width: 1366, height: Math.ceil(rect.height + rect.y + 18) },
    })
  }
} finally {
  await browser.close()
}
