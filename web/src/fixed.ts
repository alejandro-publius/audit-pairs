// One independent draw per paper. Never rank using the proposal grade.
import type { Cells, Measures } from './engine'

type Distribution = { above: Float64Array; equal: Float64Array }
type Point = { slots: number; mean: Measures & { lottery: number }; by_paper: Record<string, Measures> }

function distribution(groups: Cells, prior: number) {
  const out = new Map<string, Distribution>()
  for (const [paper, buckets] of groups) {
    const equal = new Float64Array(201)
    const above = new Float64Array(201)
    for (const b of buckets) equal[b.score * 2] += (1 - prior) * b.h + prior * b.s
    for (let i = 199; i >= 0; i--) above[i] = above[i + 1] + equal[i + 1]
    out.set(paper, { above, equal })
  }
  return out
}

// Row h, column t stores the mass of h higher and t equal scores. A descending
// update keeps contributions from the current competitor out of its own input.
function inclusion(all: Map<string, Distribution>, paper: string, score: number) {
  const n = all.size
  const z = 2 * score
  const counts = new Float64Array(n * n)
  counts[0] = 1
  let seen = 0,
    possibleTies = 0
  for (const [other, { above, equal }] of all) {
    if (other === paper) continue
    const a = above[z],
      b = equal[z],
      c = Math.max(0, 1 - a - b)
    for (let h = seen; h >= 0; h--) {
      for (let t = Math.min(possibleTies, seen - h); t >= 0; t--) {
        const i = h * n + t
        const mass = counts[i]
        if (mass === 0) continue
        counts[i] = mass * c
        counts[i + n] += mass * a
        if (b > 0) counts[i + 1] += mass * b
      }
    }
    if (b > 0) possibleTies++
    seen++
  }
  // Each tie order puts the focal case uniformly at ranks h+1 through h+t+1.
  // Range additions followed by two cumulative sums give the CDF for every K.
  const delta = new Float64Array(n + 2)
  for (let h = 0; h < n; h++)
    for (let t = 0; t <= Math.min(possibleTies, n - 1 - h); t++) {
      const prob = counts[h * n + t] / (t + 1)
      delta[h + 1] += prob
      delta[h + t + 2] -= prob
    }
  let rankMass = 0
  const admitted = [0]
  for (let k = 1; k <= n; k++) {
    rankMass += delta[k]
    const v = admitted[k - 1] + rankMass
    admitted.push(v > 1 - 1e-12 ? 1 : v < 1e-12 ? 0 : v)
  }
  return admitted
}

const zeros = (): Measures => ({ retained: 0, review: 0, honest: 0, sabotaged: 0, ceiling: 0 })

export function fixed(groups: Cells, prior: number) {
  const n = groups.size
  if (!(prior > 0 && prior < 1) || n < 2) throw Error('Check the number of papers and prevalence.')
  const mass = distribution(groups, prior)
  const points: Point[] = Array.from({ length: n + 1 }, (_, slots) => ({
    slots,
    mean: { ...zeros(), lottery: 0 },
    by_paper: Object.create(null),
  }))
  const table = new Map<string, Map<number, number[]>>()
  for (const [paper, buckets] of groups) {
    const prob = new Map<number, number[]>()
    table.set(paper, prob)
    for (const pt of points) pt.by_paper[paper] = zeros()
    for (const bucket of buckets) {
      const weights = inclusion(mass, paper, bucket.score)
      prob.set(bucket.score, weights)
      for (const pt of points) {
        const rec = pt.by_paper[paper]
        const weight = weights[pt.slots]
        rec.honest += weight * bucket.h
        rec.sabotaged += weight * bucket.s
        rec.retained += weight * bucket.credit
        rec.ceiling += bucket.credit
      }
    }
    for (const pt of points) {
      const rec = pt.by_paper[paper]
      rec.review = (1 - prior) * rec.honest + prior * rec.sabotaged
      for (const key of Object.keys(rec) as (keyof Measures)[]) pt.mean[key] += rec[key] / n
    }
  }
  for (const pt of points) {
    if (Math.abs(pt.mean.review - pt.slots / n) > 1e-8) throw Error('Inconsistent batch size.')
    pt.mean.lottery = (pt.slots / n) * pt.mean.ceiling
  }
  return { points, accept: (p: string, z: number, k: number) => table.get(p)!.get(z)![k] }
}
