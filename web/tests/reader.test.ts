import { describe, expect, it } from 'vitest'
import { benchmark, readStudy } from '../src/data'
import { aggregate, grade } from '../src/engine'
import { fixed } from '../src/fixed'
import { margin, attachReader } from '../src/reader'
import { defaults, configFor, fromLink } from '../src/settings'
import runs from '../../results/selector.json'
import strings from '../../selector/margins.csv?raw'
import rawIndex from '../../data/report_index.csv?raw'

describe('Scores joined by source location reproduce every Python comparison', () => {
  for (const setting of ['full', 'limited'] as const)
    for (const key of ['mix', 'repeat', 'claude+gemini', 'claude+gpt', 'gemini+gpt'] as const)
      it(setting + ' / ' + key, () => {
        const panel = benchmark.panels.get(setting)!
        const actual = fixed(aggregate(panel, key, 'max', 'rubric', 'text'), 0.1)
        const expected = runs[setting].policies[key]
        expect(actual.points[9].mean.retained).toBeCloseTo(expected.mean.text, 9)
        for (const [paper, value] of Object.entries(expected.by_paper.text))
          expect(actual.points[9].by_paper[paper].retained).toBeCloseTo(value, 9)
        if ('two_slots' in expected) {
          expect(actual.points[2].mean.retained).toBeCloseTo(expected.two_slots.text.retained, 9)
          expect(actual.points[2].mean.sabotaged).toBeCloseTo(expected.two_slots.text.sabotaged, 9)
        }
      })
})
it('keeps exact decimal ties and applies score modes after choosing', () => {
  const x = { id: 1, grade: 1, credence: 100, reader: margin('0.300000000', '0.200000000') }
  const y = { id: 2, grade: 0.5, credence: 1, reader: margin('0.100000000', '0.000000000') }
  expect(x.reader).toBe(y.reader)
  expect(grade(x, y, 'rubric', 'text')).toBe(0.75)
  expect(grade(x, { ...y, reader: y.reader + 1 }, 'full_credit', 'text')).toBe(0)
  expect(grade({ ...x, reader: undefined }, { ...y, grade: null }, 'rubric', 'text')).toBeNull()
  expect(() => grade(x, { ...y, reader: undefined }, 'rubric', 'text')).toThrow(/missing/)
  for (const bad of ['', 'Infinity', '1.0', '1e-9', '999999999.000000000'])
    expect(() => margin(bad, '1.000000000')).toThrow()
})
it('never attaches scores to uploaded data, even if it is a copy of the benchmark', () => {
  const custom = readStudy(benchmark.raw, 'my_data')
  expect(() => attachReader(custom)).toThrow(/benchmark/)
  const link = fromLink('#lab?select=text&stress=open&slots=9')
  expect(link.config.select).toBe('text')
  expect(configFor(custom, link.config)).toMatchObject({ select: defaults.select, stress: 'closed' })
})
it('rejects duplicated sources even when the row count looks correct', () => {
  const clone = () => readStudy(benchmark.raw, 'demo', true)
  function duplicate(csv: string) {
    const r = csv.split('\n')
    r[2] = r[1]
    return r.join('\n')
  }
  expect(() => attachReader(clone(), rawIndex, duplicate(strings))).toThrow(/Duplicate/)
  expect(() => attachReader(clone(), duplicate(rawIndex), strings)).toThrow(/Duplicate/)
})
