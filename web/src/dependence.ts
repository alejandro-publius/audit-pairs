// Conditional on m affected papers, choose that subset uniformly. The focal
// paper is affected. Count its higher-scoring and tied rivals class by class.
import { aggregate, type Cells, type Bucket } from './engine'
import type { Panel } from './data'
import type { Config } from './settings'

function mass(rows: Bucket[], z: number, key: 'h' | 's') {
  let greater = 0,
    tied = 0
  for (const r of rows) {
    if (r.score > z) greater += r[key]
    if (r.score === z) tied += r[key]
  }
  return [Math.max(0, 1 - greater - tied), tied, greater]
}

export function conditionalCredit(groups: Cells, slots: number) {
  const n = groups.size
  if (!Number.isInteger(slots) || slots < 0 || slots > n || n < 2 || n > 12)
    throw Error('Invalid slot count or panel size for dependence calculation')
  const result = new Array<number>(n).fill(0)
  if (!slots) return result
  const size = slots * n
  for (const [focal, rows] of groups)
    for (const { score, credit } of rows) {
      if (!credit) continue
      let dp = new Float64Array(n * size)
      dp[0] = 1
      let r = 0
      for (const [paper, other] of groups) {
        if (paper === focal) continue
        const h = mass(other, score, 'h'),
          s = mass(other, score, 's')
        const next = new Float64Array(n * size)
        // For exactly j affected among r+1 rivals, the new rival is affected
        // with probability j/(r+1). Every layer is already normalized.
        for (let j = 0; j <= r + 1; j++) {
          const p = j / (r + 1)
          for (let higher = 0; higher <= Math.min(r, slots - 1); higher++) {
            for (let ties = 0; ties <= r - higher; ties++) {
              const i = j * size + higher * n + ties
              const w = j <= r ? (1 - p) * dp[i] : 0
              const v = j > 0 ? p * dp[i - size] : 0
              if (!w && !v) continue
              next[i] += w * h[0] + v * s[0]
              next[i + 1] += w * h[1] + v * s[1]
              if (higher + 1 < slots) next[i + n] += w * h[2] + v * s[2]
            }
          }
        }
        dp = next
        r++
      }
      for (let j = 0; j < n; j++)
        for (let higher = 0; higher < slots; higher++)
          for (let ties = 0; ties < n - higher; ties++) {
            const available = Math.min(1, (slots - higher) / (ties + 1))
            result[j] += (credit * dp[j * size + higher * n + ties] * available) / n
          }
    }
  return result
}

// Holding E[M] fixed and probabilities summing to one defines a polytope.
// An endpoint of the expected per-affected-case gap needs at most two counts.
// The same count distribution must be used for both policies.
export function sharpBounds(gaps: number[], prior: number) {
  const n = gaps.length
  if (!n || !(prior > 0 && prior < 1)) throw Error('Expected a nonempty panel and interior prior')
  const mu = n * prior
  const candidates = []
  const credit = [0, ...gaps.map((v, i) => v * (i + 1))]
  for (let low = 0; low <= Math.floor(mu); low++)
    for (let high = Math.ceil(mu); high <= n; high++) {
      const p = low === high ? 0 : (mu - low) / (high - low)
      const gap = ((1 - p) * credit[low] + p * credit[high]) / mu
      candidates.push({ gap, low, high, prob_high: p })
    }
  candidates.sort((a, b) => a.gap - b.gap)
  return { min: candidates[0], max: candidates[candidates.length - 1] }
}

export function stressTest(panel: Panel, config: Config) {
  const series = [config.a, config.b].map((p) =>
    conditionalCredit(aggregate(panel, p, config.rule, config.mode, config.select), config.slots),
  )
  const by_count = series[0].map((a, i) => ({ count: i + 1, a, b: series[1][i], gap: a - series[1][i] }))
  const bounds = sharpBounds(
    by_count.map((row) => row.gap),
    config.prior / 100,
  )
  return { by_count, bounds }
}
