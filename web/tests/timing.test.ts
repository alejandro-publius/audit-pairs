import { describe, expect, test } from 'vitest'
import { compareTiming, readTiming, timingDefaults, timingLink } from '../src/timing'

for (const regime of ['full', 'limited'] as const) {
  for (const policy of ['mix', 'repeat', 'gemini+gemini'] as const) {
    describe(regime + ' ' + policy, () => {
      test('links round trip including literal plus signs', () => {
        const c = { regime, policy, recover: 67 }
        expect(readTiming(timingLink(c))).toEqual(c)
      })
      test('every recovery level preserves capacity, routing, and the decomposition', () => {
        const base = compareTiming({ regime, policy, recover: 0 })
        for (let recover = 0; recover <= 100; recover++) {
          const run = compareTiming({ regime, policy, recover })
          expect(run.gap).toBeCloseTo(run.wait.retained - run.advance.retained, 10)
          expect(run.wait.sabotaged).toEqual(run.early[0].sabotaged)
          expect(run.wait.routing_gain).toEqual(0)
          expect(run.early[0].retained).toEqual(base.early[0].retained)
          expect(run.omit.length).toEqual(policy === 'mix' ? 9 : 0)
          for (const p of [run.wait, ...run.early]) {
            expect(p.honest * 0.9 + p.sabotaged * 0.1).toBeCloseTo(2 / 9, 10)
            expect(run.early[0].retained + p.routing_gain + p.choice_gain).toBeCloseTo(p.retained, 10)
            expect(p.retained).toBeLessThanOrEqual(p.sabotaged)
          }
        }
      })
      test('reported crossing lies on the line', () => {
        const run = compareTiming({ regime, policy, recover: 0 })
        const [a, b] = run.endpoints
        if (a * b < 0) {
          expect(run.break_even).toBeCloseTo(a / (a - b), 9)
        } else expect(run.break_even).toBeNull()
      })
    })
  }
}
test('a malformed timing link cannot change hidden assumptions', () => {
  expect(readTiming('#lab?regime=limited&recover=15')).toEqual(timingDefaults)
  expect(readTiming('#timing?policy=__proto__&regime=unknown&recover=101')).toEqual(timingDefaults)
  expect(readTiming('#timing?recover=NaN')).toEqual(timingDefaults)
})
test('mix is sensitive to a different paper in each setting', () => {
  const full = compareTiming(timingDefaults)
  const limited = compareTiming({ ...timingDefaults, regime: 'limited' })
  expect(full.omit.filter((d) => d.gap > 0).map((d) => d.paper)).toEqual(['hidden'])
  expect(limited.omit.filter((d) => d.gap < 0).map((d) => d.paper)).toEqual(['multi'])
  expect(full.break_even).toBeCloseTo(0.1736614382, 9)
})
