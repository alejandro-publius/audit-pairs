import { describe, expect, it } from 'vitest'
import { readerDefaults, placementExport, placementStudy } from '../src/placement'
import { sizes, stages, sizeStudy } from '../src/sizeStudy'
import data from '../../results/sizes.json'

describe('Size sensitivity stays paired with the primary comparison', () => {
  for (const regime of ['full', 'limited'] as const) {
    it('matches the original experiment at all ten caps: ' + regime, () => {
      for (let slots = 0; slots <= 9; slots++) {
        const c = { ...readerDefaults, regime, slots }
        const result = sizeStudy(c)
        const current = placementStudy(c)
        expect(result.readers.map((row) => row.size)).toEqual(sizes)
        expect(result.baseline).toBe(current.policies.neither.credit)
        expect(result.readers.filter((row) => row.primary).map((row) => row.size)).toEqual(['1.7B'])
        expect(new Set(result.readers.map((row) => row.model_sha256)).size).toBe(3)
        for (const row of result.readers) {
          const record = data.schedules[row.size][regime].curve[slots]
          for (const stage of stages) {
            const observed = result.baseline + row.changeAtThisCap[stage]
            expect(observed).toBeCloseTo(record.policies[stage].credit, 9)
            if (row.primary) expect(observed).toBeCloseTo(current.policies[stage].credit, 9)
            if (slots === 0) expect(observed).toBe(0)
            if (slots === 9 && stage !== 'cutoff') expect(observed).toBeCloseTo(row.fullReview.credit, 9)
          }
          if (slots === 9 || slots === 0) expect(row.changeAtThisCap.cutoff).toBe(0)
        }
      }
    })
    it('separates the full-review interval from cap-specific estimates: ' + regime, () => {
      const a = placementExport({ ...readerDefaults, regime, slots: 1 }).sizeSensitivity
      const b = placementExport({ ...readerDefaults, regime, slots: 9 }).sizeSensitivity
      expect(a.fullReview4BMinusSmall).toEqual(b.fullReview4BMinusSmall)
      expect(a.readers.map((r) => r.fullReview)).toEqual(b.readers.map((r) => r.fullReview))
      expect(a.readers[2].fullReview.credit - a.readers[0].fullReview.credit).toBeCloseTo(
        b.fullReview4BMinusSmall.delta,
        9,
      )
      expect(a.fullReview4BMinusSmall.switching.unequal_grade_share).toBeGreaterThan(0)
      expect(a.fullReview4BMinusSmall.switching.given_unequal).toBeLessThanOrEqual(1)
    })
  }
})
