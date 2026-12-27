import { expect, it, describe } from 'vitest'
import { benchmark, readStudy, parseCSV } from '../src/data'
import { aggregate, calibrator, type Rule, type Mode } from '../src/engine'
import { parseBatch, rankBatch, practice } from '../src/queue'
import fixtures from '../reference.json'
import { fixed } from '../src/fixed'
import { type Selection } from '../src/engine'
import { toLink, fromLink, defaults } from '../src/settings'

function close(a: unknown, b: unknown) {
  if (typeof b === 'number') expect(a).toBeCloseTo(b, 9)
  else for (const [key, v] of Object.entries(b as object)) close((a as Record<string, unknown>)[key], v)
}

describe('Independent replay agrees with exact Python fractions', () => {
  for (const c of fixtures.threshold)
    it([c.regime, c.policy, c.rule, c.mode, c.budget].join(' / '), () => {
      const calc = calibrator(
        aggregate(benchmark.panels.get(c.regime)!, c.policy, c.rule as Rule, c.mode as Mode),
        c.prior / 100,
      )
      const actual = calc(c.budget / 100)
      close(actual, c.expected)
    })
})

it('does not use missing grades as failures', () => {
  expect(() => readStudy(benchmark.raw.replace('28,,,,,', '28,0,,,,'), 'test')).toThrow(/blank/)
})
it('reports duplicates', () => {
  expect(() => readStudy(benchmark.raw + benchmark.raw.split('\n')[1] + '\n', 'test')).toThrow(
    /Duplicate/,
  )
})
it('rejects missing controls', () => {
  expect(() =>
    readStudy(
      benchmark.raw
        .split('\n')
        .filter((r) => !r.includes('awareness,0,'))
        .join('\n'),
      'test',
    ),
  ).toThrow(/control/)
})
it('accepts quoted proposal text', () => {
  expect(parseBatch('case_id,score_a,score_b,proposal_a\nx,0,100,"one, two"')[0].left).toBe('one, two')
})
it('blocks extra columns with labels, unsafe IDs, bad scores and duplicates', () => {
  for (const s of [
    '=SUM,0,99',
    'ok,101,1',
    'x,11,12\nx,12,11',
    'x,,1',
    'x,1,1,extra',
    'x,2,2\n@formula,0,0',
  ])
    expect(() => parseBatch('case_id,score_a,score_b\n' + s)).toThrow()
  expect(() => parseBatch('case_id,score_a,score_b,grade\nx,0,0,1')).toThrow()
  expect(() => parseCSV('a,a\n1,1', 5)).toThrow(/unique/)
})
it('keeps a hard cap even when all scores tie and ignores file order', () => {
  const rows = practice.map((x) => ({ ...x, a: 20, b: 50 }))
  const output = rankBatch(rows, 4, 'max', 42)
  expect(output.filter((x) => x.review)).toHaveLength(4)
  expect(output.every((x) => x.boundaryTie)).toBe(true)
  expect(rankBatch(rows.slice().reverse(), 4, 'max', 42)).toEqual(output)
  expect(rankBatch(rows, 4, 'max', 31)).not.toEqual(output)
})
it('respects both budget extremes', () => {
  expect(rankBatch(practice, 0, 'min', 11).some((x) => x.review)).toBe(false)
  expect(rankBatch(practice, 12, 'mean', 11).every((x) => x.review)).toBe(true)
})

describe('Every fixed review cap matches Python', () => {
  for (const c of fixtures.fixed)
    it([c.regime, c.policy, c.rule, c.mode, c.selection].join(' / '), () => {
      const panel = benchmark.panels.get(c.regime)!
      const result = fixed(
        aggregate(panel, c.policy, c.rule as Rule, c.mode as Mode, c.selection as Selection),
        c.prior / 100,
      )
      close({ curve: result.points.map((x) => x.mean), by_paper: result.points[2].by_paper }, c.expected)
    })
})
it('preserves exact settings in a public link and omits custom values', () => {
  for (const config of [
    defaults,
    {
      ...defaults,
      b: 'repeat',
      slots: 9,
      allocation: 'threshold' as const,
      budget: 97,
      select: 'random' as const,
    },
  ]) {
    expect(fromLink(toLink('lab', config, true))).toEqual({ section: 'lab', config })
    expect(toLink('lab', config, false)).toBe('#lab')
  }
  expect(fromLink('#lab?slots=99&prior=0&a=bad&b=bad&mode=__proto__&budget=1.8').config).toMatchObject({
    slots: 9,
    prior: 10,
    a: 'mix',
    b: 'repeat',
    mode: 'rubric',
    budget: 25,
  })
})
