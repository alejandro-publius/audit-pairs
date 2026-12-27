import data from '../../results/cutoff.json'
import { benchmark } from './data'
import { pairs } from './engine'
import { readerRun } from './reader'
import { sizeStudy } from './sizeStudy'

export const placements = {
  neither: 'No reader',
  cutoff: 'Break ties',
  choice: 'Pick a fix',
  both: 'Both stages',
} as const
export type Schedule = keyof typeof placements
export type ReaderConfig = {
  regime: 'full' | 'limited'
  slots: number
  stage: Schedule
  draw: number
}
export const readerDefaults: ReaderConfig = { regime: 'full', slots: 2, stage: 'cutoff', draw: 1 }

export function readPlacement(hash: string): ReaderConfig {
  if (!/^#?reader(?:\?|$)/.test(hash)) return { ...readerDefaults }
  const p = new URLSearchParams(hash.split('?')[1])
  const s = p.get('stage') || ''
  const k = p.get('slots') || ''
  const draw = p.get('draw') || ''
  return {
    stage: Object.hasOwn(placements, s) ? (s as Schedule) : readerDefaults.stage,
    regime: p.get('regime') === 'limited' ? 'limited' : 'full',
    slots: /^\d$/.test(k) ? Number(k) : readerDefaults.slots,
    draw: /^[1-9]\d{0,5}$/.test(draw) ? Number(draw) : 1,
  }
}

export function placementLink(c: ReaderConfig) {
  const p = new URLSearchParams()
  for (const field of ['regime', 'slots', 'stage', 'draw'] as const)
    if (c[field] !== readerDefaults[field]) p.set(field, String(c[field]))
  return '#reader' + (p.size ? '?' + p : '')
}

export const atCutoff = (s: Schedule) => s === 'cutoff' || s === 'both'
export const atChoice = (s: Schedule) => s === 'choice' || s === 'both'
export const stageFor = (cutoff: boolean, choose: boolean): Schedule =>
  cutoff ? (choose ? 'both' : 'cutoff') : choose ? 'choice' : 'neither'

export function placementStudy(c: ReaderConfig) {
  if (readerRun.margins_sha256 !== data.margins_sha256) throw Error('Reader table mismatch')
  const result = data[c.regime]
  const row = result.curve[c.slots]
  const selected = row.policies[c.stage]
  return {
    ...row,
    selected,
    gap: selected.credit - row.policies.neither.credit,
    omitAtTwo: result.omit,
  }
}

// Seeded draws illustrate how the schedules work. The headline results above
// integrate over all draws. No random number below is used in those estimates.
function randomSource(draw: number) {
  let x = Math.imul(draw, 0x9e3779b9) >>> 0
  return () => {
    x ^= x << 13
    x ^= x >>> 17
    x ^= x << 5
    return (x >>> 0) / 4294967296
  }
}
export function drawProjects(c: ReaderConfig) {
  const panel = benchmark.panels.get(c.regime)!
  const r = randomSource(c.draw)
  const pick = <T>(items: T[]) => items[Math.floor(r() * items.length)]
  const assignments = pairs(panel.systems, 'mix')
  return panel.papers.map((paper) => {
    const affected = r() < data.prior
    const row = pick(panel.cases.filter((v) => v.paper === paper && v.variant > 0 === affected))
    const reports = pick(assignments).map((system) => {
      const report = pick(row.runs.get(system)!)
      return { system, ...report }
    })
    return {
      paper,
      variant: row.variant,
      reports,
      suspicion: Math.max(...reports.map((t) => t.credence)),
      ticket: r(),
      coin: r() < 0.5 ? 0 : 1,
    }
  })
}
export type ProjectDraw = ReturnType<typeof drawProjects>[number]
export function traceBatch(source: ProjectDraw[], c: ReaderConfig) {
  const lottery = [...source].sort((a, b) => b.suspicion - a.suspicion || a.ticket - b.ticket)
  const k = c.slots
  const boundary =
    k > 0 && k < lottery.length && lottery[k - 1].suspicion === lottery[k].suspicion
      ? lottery[k].suspicion
      : null
  const isTied = (p: ProjectDraw) => p.suspicion === boundary
  const text = (v: number | undefined) => v ?? -Infinity
  const best = (p: ProjectDraw) => Math.max(...p.reports.map(({ reader }) => text(reader)))
  const order = lottery.slice()
  if (atCutoff(c.stage))
    order.sort((a, b) =>
      isTied(a) && isTied(b)
        ? best(b) - best(a) || a.ticket - b.ticket
        : b.suspicion - a.suspicion || a.ticket - b.ticket,
    )
  return order.map((p, i) => {
    const contested = isTied(p)
    const opened = i < k
    const read = (atCutoff(c.stage) && contested) || (atChoice(c.stage) && opened)
    const choice = p.reports.map((t) => (atChoice(c.stage) ? text(t.reader) : t.credence))
    const chosen = opened ? (choice[0] === choice[1] ? p.coin : Number(choice[1] > choice[0])) : null
    const reports = p.reports.map(({ reader, ...r }) => ({
      ...r,
      margin: !read || reader === undefined ? null : reader / 2_000_000_000,
      blank: reader === undefined,
    }))
    return {
      paper: p.paper,
      variant: p.variant,
      suspicion: p.suspicion,
      contested,
      opened,
      lotteryRank: lottery.indexOf(p) + 1,
      rank: i + 1,
      chosen,
      reports,
      prompts: read ? 2 * reports.filter((r) => !r.blank).length : 0,
    }
  })
}

export function placementExport(c: ReaderConfig) {
  return {
    assumptions: {
      ...c,
      reports: 18,
      papers: 9,
      prior: data.prior,
      assignment: 'mix',
      rank: 'max',
      model: readerRun,
    },
    units:
      'Rates and credit are fractions. Costs are expected prompts and full input tokens per batch. Omission effects apply at two slots only.',
    estimates: placementStudy(c),
    sizeSensitivity: sizeStudy(c),
    illustration: {
      note: 'One seeded draw, separate from the exact estimates. Ranks are one-based. The chosen report index is zero-based. Honest controls have no grades. Margins are shown for reader calls only.',
      projects: traceBatch(drawProjects(c), c),
    },
  }
}
