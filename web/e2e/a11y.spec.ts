import { test, expect } from '@playwright/test'
import AxeBuilder from '@axe-core/playwright'

for (const pageName of [
  'lab',
  'lab?stress=open&regime=limited',
  'lab?select=text&slots=9',
  'timing',
  'reader',
  'reader?regime=limited&stage=both',
  'cases?select=text',
  'cases',
  'queue',
  'method',
])
  test(pageName + ' has no automated WCAG A/AA findings', async ({ page }) => {
    await page.goto('/#' + pageName)
    await expect(page.locator('h1')).toBeVisible()
    const result = await new AxeBuilder({ page })
      .withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'])
      .analyze()
    expect(
      result.violations.map((v) => ({
        id: v.id,
        description: v.help,
        selectors: v.nodes.map((n) => n.target).slice(0, 5),
        message: v.nodes[0].failureSummary,
      })),
    ).toEqual([])
  })
