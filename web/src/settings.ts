import { benchmark, type Study, type Panel, pairName } from './data'
import {
  acceptance,
  aggregate,
  calibrator,
  pairs,
  type Mode,
  type Rule,
  type Selection,
  type Gate,
  type Measures,
} from './engine'
import { fixed } from './fixed'
import { readerRun } from './reader'
import { stressTest } from './dependence'
import { useMemo } from 'react'

export const project = 'https://github.com/alejandro-publius/audit-pairs'
export const pages = 'https://alejandro-publius.github.io/audit-pairs/'
export const sections = {
  lab: 'Budget lab',
  cases: 'Case explorer',
  timing: 'Timing',
  reader: 'Reader',
  queue: 'Review queue',
  method: 'Methods',
} as const
export type Section = keyof typeof sections
export type Config = {
  allocation: 'batch' | 'threshold'
  stress: 'open' | 'closed'
  slots: number
  select: Selection
  budget: number
  prior: number
  a: string
  b: string
  rule: Rule
  mode: Mode
  regime: string
}
export const defaults: Config = {
  allocation: 'batch',
  stress: 'closed',
  slots: 2,
  select: 'best',
  budget: 25,
  prior: 10,
  a: 'mix',
  b: 'gemini+gemini',
  rule: 'max',
  mode: 'rubric',
  regime: 'full',
}
export const standardChoices = {
  best: 'Better proposal (oracle)',
  suspicion: 'More suspicious report',
  random: 'Coin flip',
} as const
export const selectionLabels = { ...standardChoices, text: 'Qwen3 · text only' } as const
export const isFixed = (c: Config) => c.allocation === 'batch'
export const indexAt = (c: Config) => (isFixed(c) ? c.slots : c.budget)
export const setAt = (c: Config, i: number) => (isFixed(c) ? { slots: i } : { budget: i })
export const ruleLabels = { max: 'Higher score', mean: 'Average score', min: 'Lower score' } as const
export const modeLabels = {
  rubric: 'Partial + full credit',
  full_credit: 'Full credit only',
  any_credit: 'Any positive credit',
} as const
export function nameRegime(s: Study, id: string) {
  if (!s.builtin) return id
  return id === 'full' ? 'Experiments allowed' : 'No experiments'
}
export type Update = (value: Partial<Config>) => void
export const pct = (v: number, precision = 1) => (100 * v).toFixed(precision) + '%'
export const pp = (v: number, precision = 1) => {
  const n = Number((v * 100).toFixed(precision))
  return (n > 0 ? '+' : n < 0 ? '−' : '') + Math.abs(n).toFixed(precision) + ' pp'
}
export const number = (n: number) => Number(n.toFixed(1)).toString()
export const options = (panel: Panel) => [
  'mix',
  'repeat',
  ...pairs(panel.systems, 'all').map((p) => p.join('+')),
]
export function configFor(study: Study, previous: Config): Config {
  const regime = study.panels.has(previous.regime) ? previous.regime : [...study.panels.keys()][0]
  const keys = options(study.panels.get(regime)!)
  const a = keys.includes(previous.a) ? previous.a : 'mix'
  let b = keys.includes(previous.b) ? previous.b : 'repeat'
  if (b === a) b = a === 'repeat' ? 'mix' : 'repeat'
  return {
    ...previous,
    select: !study.builtin && previous.select === 'text' ? 'best' : previous.select,
    stress: study.builtin && isFixed(previous) ? previous.stress : 'closed',
    a,
    b,
    regime,
    slots: Math.min(previous.slots, study.panels.get(regime)!.papers.length),
  }
}
export function fromLink(hash: string): { section: Section; config: Config } {
  const [part, q] = hash.replace(/^#/, '').split('?')
  const section = Object.hasOwn(sections, part) ? (part as Section) : 'lab'
  const p = new URLSearchParams(q)
  const config = { ...defaults }
  if (p.get('stress') === 'open') config.stress = 'open'
  if (p.get('allocation') === 'threshold') config.allocation = 'threshold'
  if (Object.hasOwn(selectionLabels, p.get('select') || '')) config.select = p.get('select') as Selection
  if (/^\d{1,2}$/.test(p.get('slots') || '')) config.slots = Number(p.get('slots'))
  if (Object.hasOwn(ruleLabels, p.get('rule') || '')) config.rule = p.get('rule') as Rule
  if (Object.hasOwn(modeLabels, p.get('mode') || '')) config.mode = p.get('mode') as Mode
  if (p.get('regime') === 'limited') config.regime = 'limited'
  for (const k of ['a', 'b'] as const) config[k] = p.get(k) || config[k]
  for (const k of ['budget', 'prior'] as const) {
    const s = p.get(k)
    const v = Number(s)
    const margin = k === 'prior' ? 1 : 0
    if (s && /^\d{1,3}$/.test(s) && v >= margin && v <= 100 - margin) config[k] = v
  }
  return { section, config: configFor(benchmark, config) }
}
export type Focus = { paper: string; variant: number; policy: number; pairKey: string; choice: string }
export const defaultFocus: Focus = { paper: 'diffuse', variant: 1, policy: 0, pairKey: '', choice: '' }
export function focusFromLink(hash: string): Focus {
  const params = new URLSearchParams(hash.split('?')[1])
  const panel = benchmark.panels.get('full')!
  const paper = params.get('paper') || defaultFocus.paper
  if (!panel.papers.includes(paper)) return defaultFocus
  const variant = Number(params.get('variant') ?? 1)
  const choice = params.get('choice') || ''
  const pairKey = params.get('pairKey') || ''
  return {
    paper,
    variant: panel.cases.some((c) => c.paper === paper && c.variant === variant) ? variant : 1,
    policy: params.get('policy') === '1' ? 1 : 0,
    pairKey: options(panel).includes(pairKey) ? pairKey : '',
    choice: /^[1-5]-[1-5]$/.test(choice) ? choice : '',
  }
}
export function toLink(section: Section, config: Config, builtin: boolean, focus?: Focus) {
  const params = new URLSearchParams()
  if (builtin)
    for (const k of Object.keys(config) as (keyof Config)[]) {
      if (config[k] !== defaults[k]) params.set(k, String(config[k]))
    }
  if (section === 'cases' && builtin && focus) {
    for (const k of Object.keys(focus) as (keyof Focus)[]) {
      if (focus[k] !== defaultFocus[k]) params.set(k, String(focus[k]))
    }
  }
  return '#' + section + (params.size ? '?' + params.toString() : '')
}
export function useAnalysis(panel: Panel, policy: string, config: Config) {
  const { rule, mode, prior, budget, slots, select, allocation } = config
  const groups = useMemo(
    () => aggregate(panel, policy, rule, mode, select),
    [panel, policy, rule, mode, select],
  )
  const runs = useMemo(() => {
    if (allocation === 'batch') {
      const result = fixed(groups, prior / 100)
      return { type: 'batch' as const, result, curve: result.points.map((r) => r.mean) }
    }
    const run = calibrator(groups, prior / 100)
    return {
      type: 'threshold' as const,
      run,
      curve: Array.from({ length: 101 }, (_, i) => run(i / 100).mean),
    }
  }, [groups, prior, allocation])
  const common = { policy, name: pairName(policy), curve: runs.curve }
  if (runs.type === 'batch') {
    const current = runs.result.points[slots]
    return {
      ...common,
      mean: current.mean,
      folds: current.by_paper,
      fit_all: null,
      gate: (_p: string): Gate | null => null,
      accept: (paper: string, score: number) => runs.result.accept(paper, score, slots),
    }
  }
  const current = runs.run(budget / 100)
  return {
    ...common,
    mean: current.mean,
    folds: current.folds as Record<string, Measures>,
    fit_all: current.fit_all,
    gate: (p: string): Gate | null => current.folds[p],
    accept: (p: string, s: number) => acceptance(current.folds[p], s),
  }
}
export type Analysis = ReturnType<typeof useAnalysis>
export type Comparison = [Analysis, Analysis]
export type Context = { study: Study; panel: Panel; config: Config; update: Update; both: Comparison }
export function saveFile(file: string, data: string, type = 'text/plain') {
  const link = document.createElement('a')
  const objectURL = URL.createObjectURL(new Blob([data], { type: type + ';charset=utf-8' }))
  link.href = objectURL
  link.download = file
  document.body.appendChild(link)
  link.click()
  link.remove()
  setTimeout(() => URL.revokeObjectURL(objectURL), 5000)
}
export async function fingerprint(raw: string) {
  const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(raw))
  return Array.from(new Uint8Array(digest), (x) => x.toString(16).padStart(2, '0')).join('')
}
// Swap only the selector. Reuse the active policy's acceptance probabilities
// so neither system assignments nor routing decisions can change.
export function compareChoices(panel: Panel, c: Config, both: Comparison) {
  const rules = ['random', 'suspicion', 'text', 'best'] as const
  return rules.map((selection) => ({
    selection,
    credit: both.map((policy) => {
      const groups = aggregate(panel, policy.policy, c.rule, c.mode, selection)
      let credit = 0
      for (const [paper, bins] of groups)
        for (const z of bins)
          if (z.credit) credit += (z.credit * policy.accept(paper, z.score)) / groups.size
      return credit
    }),
  }))
}

export async function exportRun(study: Study, config: Config, both: Comparison, focus?: Focus) {
  const output = {
    format: 'audit-pairs/v1',
    source: study.builtin ? 'Auditing Sabotage Bench, projection at 38de58c' : 'user-supplied CSV',
    csv_text_sha256: await fingerprint(study.raw),
    settings: config,
    ...(config.select === 'text' && study.builtin
      ? {
          reader: readerRun,
          selection_comparison: compareChoices(study.panels.get(config.regime)!, config, both),
        }
      : {}),
    ...(study.builtin && isFixed(config) && config.stress === 'open'
      ? {
          dependence: stressTest(study.panels.get(config.regime)!, config),
        }
      : {}),
    units:
      'budget and prior in percent, slots in cases, thresholds on a 0 to 100 scale, outcomes as fractions',
    policies: both.map(({ policy, folds, mean, fit_all, curve }) => ({
      policy,
      mean,
      ...(isFixed(config)
        ? { by_paper: folds, curve_by_slots: curve }
        : { folds, fit_all, curve_by_budget_percent: curve }),
    })),
    ...(study.builtin ? { replay: pages + toLink(focus ? 'cases' : 'lab', config, true, focus) } : {}),
  }
  saveFile('audit-pairs-run.json', JSON.stringify(output, null, 2) + '\n', 'application/json')
}
