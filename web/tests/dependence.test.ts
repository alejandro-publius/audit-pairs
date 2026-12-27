import { describe, it, expect } from 'vitest'
import { benchmark } from '../src/data'
import { aggregate } from '../src/engine'
import { fixed } from '../src/fixed'
import { conditionalCredit, sharpBounds } from '../src/dependence'
import fixtures from '../../results/dependence.json'

describe('Count conditioning agrees with exact fractions', () => {
  for (const regime of ['full', 'limited'] as const)
    for (const rule of ['best', 'suspicion'] as const)
      for (const policy of ['mix', 'repeat', 'gemini+gemini'] as const)
        it([regime, rule, policy].join(' / '), () => {
          const rows = aggregate(benchmark.panels.get(regime)!, policy, 'max', 'rubric', rule)
          const credit = conditionalCredit(rows, 2)
          const tab = fixtures[regime][rule][policy]
          expect(credit).toHaveLength(9)
          credit.forEach((value, i) => expect(value).toBeCloseTo(tab.by_count[i + 1].retained!, 9))
        })
})
it('preserves the chosen prevalence at each endpoint, including for E[M] greater than one', () => {
  const gaps = [0.12, -0.009, -0.11, -0.05, 0.032, 0.06, -0.1, 0.03, 0.01]
  for (let j = 1; j < 100; j++) {
    const prior = j / 100
    const bounds = sharpBounds(gaps, prior)
    for (const { gap, low, high, prob_high: p } of [bounds.min, bounds.max]) {
      expect(p).toBeGreaterThanOrEqual(0)
      expect(p).toBeLessThanOrEqual(1)
      expect((1 - p) * low + p * high).toBeCloseTo(prior * 9, 10)
      const value = (k: number) => k * (gaps[k - 1] ?? 0)
      expect(gap).toBeCloseTo(((1 - p) * value(low) + p * value(high)) / (prior * 9), 10)
    }
    if (prior <= 1 / 9) {
      expect(bounds.min.gap).toBeCloseTo(Math.min(...gaps), 10)
      expect(bounds.max.gap).toBeCloseTo(Math.max(...gaps), 10)
    }
  }
  // With two cases at 75% risk, at most 1/3 of affected cases can
  // come from single-incident batches. The rest must arrive in pairs.
  expect(sharpBounds([1, 0], 0.75).max.gap).toBeCloseTo(1 / 3, 10)
  expect(sharpBounds([1, 0], 0.75).min.gap).toBe(0)
})
it('recovers independent routing for different slot counts, priorities and marginal rates', () => {
  const rows = aggregate(benchmark.panels.get('limited')!, 'claude+gpt', 'mean', 'any_credit', 'random')
  for (const k of [0, 1, 3, 6, 9]) {
    const credit = conditionalCredit(rows, k)
    for (const p of [0.01, 0.17, 0.5, 0.99]) {
      const binomial = [1, 8, 28, 56, 70, 56, 28, 8, 1]
      const recovered = credit.reduce((v, x, j) => v + x * binomial[j] * p ** j * (1 - p) ** (8 - j), 0)
      expect(recovered).toBeCloseTo(fixed(rows, p).points[k].mean.retained, 9)
    }
  }
})
