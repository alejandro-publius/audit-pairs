import { describe, it, expect } from 'vitest'
import {
  readerDefaults,
  placementLink,
  readPlacement,
  placementStudy,
  drawProjects,
  traceBatch,
  atChoice,
  atCutoff,
  stageFor,
  placements,
  placementExport,
  type Schedule,
} from '../src/placement'
import { benchmark } from '../src/data'
import { aggregate } from '../src/engine'
import { fixed } from '../src/fixed'

const schedules = Object.keys(placements) as Schedule[]
describe('When to call the proposal reader', () => {
  for (const regime of ['full', 'limited'] as const) {
    it('matches the original engine for both uniform-lottery schedules in ' + regime, () => {
      const panel = benchmark.panels.get(regime)!
      const suspicion = fixed(aggregate(panel, 'mix', 'max', 'rubric', 'suspicion'), 0.1)
      const text = fixed(aggregate(panel, 'mix', 'max', 'rubric', 'text'), 0.1)
      for (let slots = 0; slots <= 9; slots++) {
        const r = placementStudy({ ...readerDefaults, regime, slots })
        expect(r.policies.neither.credit).toBeCloseTo(suspicion.points[slots].mean.retained, 9)
        expect(r.policies.choice.credit).toBeCloseTo(text.points[slots].mean.retained, 9)
        expect(r.policies.cutoff.affected_reviewed).toBe(r.policies.both.affected_reviewed)
        expect(r.policies.both.prompts).toBeLessThanOrEqual(
          r.policies.choice.prompts + r.policies.cutoff.prompts + 1e-8,
        )
        expect(r.policies.both.prompts).toBeGreaterThanOrEqual(
          Math.max(r.policies.choice.prompts, r.policies.cutoff.prompts),
        )
        expect(r.gap).toBeCloseTo(r.cutoff_effect, 9)
        for (const row of Object.values(r.policies)) {
          expect(0.9 * row.honest_reviewed + 0.1 * row.affected_reviewed).toBeCloseTo(slots / 9, 9)
          expect(row.credit).toBeLessThanOrEqual(row.affected_reviewed)
        }
        if (slots === 0 || slots === 9) {
          expect(r.policies.cutoff.prompts).toBe(0)
          expect(r.gap).toBe(0)
          expect(r.contested).toBe(0)
        }
      }
    })
    it('makes decisions before grading and charges for each scored proposal once in ' + regime, () => {
      for (const stage of schedules)
        for (const slots of [0, 1, 2, 7, 9]) {
          const c = { ...readerDefaults, regime, slots, stage }
          const input = drawProjects(c)
          const trace = traceBatch(input, c)
          const swapped = traceBatch(
            input.map((p) => ({
              ...p,
              reports: p.reports.map((t) => ({ ...t, grade: t.grade === null ? null : 1 - t.grade })),
            })),
            c,
          )
          expect(trace.map((v) => [v.paper, v.chosen])).toEqual(swapped.map((v) => [v.paper, v.chosen]))
          const tied = trace.filter((v) => v.contested)
          if (tied.length) {
            expect(tied.some((v) => v.opened)).toBe(true)
            expect(tied.some((v) => !v.opened)).toBe(true)
          }
          expect(trace.filter((p) => p.opened).length).toBe(slots)
          for (const p of trace) {
            if (!p.contested) expect(p.rank).toBe(p.lotteryRank)
            const scored = (atChoice(stage) && p.opened) || (atCutoff(stage) && p.contested)
            expect(p.prompts).toBe(scored ? 2 * p.reports.filter((v) => !v.blank).length : 0)
            expect(p.reports.filter((r) => r.margin !== null).length * 2).toBe(p.prompts)
            expect(p.chosen === null).toBe(!p.opened)
          }
        }
    })
  }
  it('reuses the same draw and ratings for a contested group', () => {
    const prompts = schedules.map((stage) => {
      const c = { ...readerDefaults, stage }
      expect(drawProjects(c)).toEqual(drawProjects(readerDefaults))
      expect(stageFor(atCutoff(stage), atChoice(stage))).toBe(stage)
      return placementExport(c).illustration.projects.reduce((t, p) => t + p.prompts, 0)
    })
    expect(prompts).toEqual([0, 12, 8, 16])
  })
  it('handles a blank control, negative margins and an entire tie that fits', () => {
    const c = { ...readerDefaults, slots: 1 }
    const two = drawProjects(c).slice(0, 2)
    two.forEach((p, i) => {
      p.suspicion = 80
      p.reports.forEach((r) => {
        r.reader = i === 0 ? undefined : -10
        r.credence = 80
        r.grade = null
      })
    })
    const result = traceBatch(two, c)
    expect(result[0].paper).toBe(two[1].paper)
    expect(result[0].prompts).toBe(4)
    expect(result[1].prompts).toBe(0)
    expect(traceBatch(two, readerDefaults).every((v) => v.prompts === 0)).toBe(true)
  })
  it('links replay exactly and isolate unknown settings', () => {
    for (const stage of schedules) {
      const c = { ...readerDefaults, regime: 'limited' as const, draw: 77, slots: 0, stage }
      expect(readPlacement(placementLink(c))).toEqual(c)
    }
    expect(readPlacement('#reader?stage=toString&draw=0&slots=5.2')).toEqual(readerDefaults)
    expect(readPlacement('#lab?regime=limited&slots=1')).toEqual(readerDefaults)
    expect(placementLink(readerDefaults)).toBe('#reader')
  })
})
