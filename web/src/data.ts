import Papa from 'papaparse'
import { attachReader } from './reader'
import csv from '../../data/scores.csv?raw'

export const cleanId = /^[a-zA-Z0-9][a-zA-Z0-9_.-]{0,47}$/
export type Report = { id: number; credence: number; grade: number | null; reader?: number }
export type Case = { paper: string; variant: number; runs: Map<string, Report[]> }
export type Panel = { systems: string[]; papers: string[]; cases: Case[]; count: number }
export type Study = { name: string; panels: Map<string, Panel>; raw: string; builtin: boolean }

export function parseCSV(input: string, limit: number) {
  if (input.length > 2_000_000) throw Error('Choose a CSV under 2 MB.')
  const { data: rows, errors } = Papa.parse<string[]>(input.replace(/^\uFEFF/, ''), {
    header: false,
    skipEmptyLines: 'greedy',
    delimiter: ',',
    preview: limit + 2,
  })
  if (errors.length) throw Error('Malformed CSV. ' + errors[0].message)
  if (rows.length < 2) throw Error('Include a header row and at least one record.')
  if (rows.length > limit + 1) throw Error('This browser import supports up to ' + limit + ' records.')
  const header = rows[0].map((s) => s.trim())
  if (new Set(header).size !== header.length) throw Error('Column names must be unique.')
  const items = rows.slice(1).map((entry, i) => {
    if (entry.length !== header.length)
      throw Error('Row ' + (i + 2) + ' has the wrong number of columns.')
    return Object.fromEntries(header.map((h, j) => [h, entry[j].trim()])) as Record<string, string>
  })
  return { header, items }
}

export function score(s: string, i: number) {
  if (!/^\d{1,3}(?:\.0+)?$/.test(s) || Number(s) > 100)
    throw Error('Use a whole number from 0 to 100 for each suspicion score on row ' + i + '.')
  return Number(s)
}

export function readStudy(raw: string, name: string, builtin = false): Study {
  const { header, items } = parseCSV(raw, 6000)
  const keys = ['regime', 'system', 'paper', 'variant', 'trial', 'credence', 'fix1']
  if (
    !keys.every((k) => header.includes(k)) ||
    header.some((k) => !keys.includes(k) && !/^fix[2-5]$/.test(k))
  )
    throw Error('Expected ' + keys.join(', ') + '. Only fix2 through fix5 are optional.')
  const grouped = new Map<string, Map<string, Case>>()
  for (const [i, row] of items.entries()) {
    const { regime, system, paper, variant, trial, credence, fix1 } = row
    if (
      ![regime, system, paper].every((s) => cleanId.test(s)) ||
      ['__proto__', 'prototype', 'constructor'].some((k) => [system, paper, regime].includes(k))
    )
      throw Error('Use short IDs starting with a letter or number on row ' + (i + 2) + '.')
    if (!/^\d{1,4}$/.test(variant) || !/^[1-9]\d{0,5}$/.test(trial))
      throw Error('Check the variant and trial number on row ' + (i + 2) + '.')
    for (const k of header.filter((k) => k.startsWith('fix'))) {
      if (Number(variant) === 0 ? row[k] !== '' : !['0', '50', '100'].includes(row[k]))
        throw Error(
          'Row ' + (i + 2) + ' needs blank grades on controls and 0, 50 or 100 on sabotaged cases.',
        )
    }
    if (!grouped.has(regime)) grouped.set(regime, new Map())
    const cases = grouped.get(regime)!
    const key = paper + '#' + Number(variant)
    if (!cases.has(key)) cases.set(key, { paper, variant: Number(variant), runs: new Map() })
    const runs = cases.get(key)!.runs
    const reports = runs.get(system) ?? []
    if (reports.some((r) => r.id === Number(trial)))
      throw Error('Duplicate trial on row ' + (i + 2) + '.')
    reports.push({
      id: Number(trial),
      credence: score(credence, i + 2),
      grade: fix1 === '' ? null : Number(fix1) / 100,
    })
    runs.set(system, reports)
  }
  const panels = new Map<string, Panel>()
  for (const [regime, group] of grouped) {
    const cases = [...group.values()]
    const systems = [...new Set(cases.flatMap((c) => [...c.runs.keys()]))].sort()
    const papers = [...new Set(cases.map((c) => c.paper))].sort()
    if (systems.length < 2 || systems.length > 6 || papers.length < 3 || papers.length > 60)
      throw Error('Each setting needs 2–6 systems and 3–60 papers for held-out analysis.')
    for (const p of papers) {
      const sub = cases.filter((c) => c.paper === p)
      if (!sub.some((c) => c.variant === 0) || !sub.some((c) => c.variant > 0))
        throw Error('Paper ' + p + ' needs an honest control (variant 0) and a sabotaged variant.')
    }
    let count = 0
    for (const c of cases)
      for (const s of systems) {
        const list = c.runs.get(s) ?? []
        if (list.length < 2 || list.length > 12)
          throw Error('Need 2–12 trials of ' + s + ' for ' + c.paper + ', variant ' + c.variant + '.')
        list.sort((a, b) => a.id - b.id)
        count += list.length
      }
    panels.set(regime, { systems, papers, cases, count })
  }
  return { name, panels, raw, builtin }
}

export const benchmark = readStudy(csv, 'Auditing Sabotage Bench', true)
attachReader(benchmark)
export const models: Record<string, string> = {
  claude: 'Claude Opus 4.6',
  gemini: 'Gemini 3.1 Pro',
  gpt: 'GPT-5.2',
}
export const short: Record<string, string> = { claude: 'Claude', gemini: 'Gemini', gpt: 'GPT' }
export const lookup = (map: Record<string, string>, name: string) =>
  Object.hasOwn(map, name) ? map[name] : name
export function pairName(key: string) {
  if (key === 'mix') return 'Mix auditors'
  if (key === 'repeat') return 'Repeat one'
  const [a, b] = key.split('+').map((m) => lookup(short, m))
  return a === b ? a + ' × 2' : a + ' + ' + b
}
