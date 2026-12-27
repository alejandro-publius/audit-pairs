import study from '../../results/sizes.json'
import { readerRun } from './reader'
import type { ReaderConfig } from './placement'

export const sizes = ['0.6B', '1.7B', '4B'] as const
export const stages = ['cutoff', 'choice', 'both'] as const

/** Retain the primary rating file for the example and all individual decisions. */
export function sizeStudy({ regime, slots }: ReaderConfig) {
  const ref = study.schedules['1.7B']
  if (ref.margins_sha256 !== readerRun.margins_sha256) throw Error('Primary margin file mismatch')
  const fullReview = study[regime]
  const baseline = ref[regime].curve[slots].policies.neither.credit
  const readers = sizes.map((size) => {
    const { run } = study.checkpoints[size]
    const data = study.schedules[size]
    const row = data[regime].curve[slots]
    if (
      run.margins_sha256 !== data.margins_sha256 ||
      run.protocol_sha256 !== readerRun.protocol_sha256 ||
      data.prior !== ref.prior ||
      data.policy !== ref.policy ||
      row.policies.neither.credit !== baseline
    )
      throw Error('Inconsistent reader comparison')
    const delta = (stage: (typeof stages)[number]) => row.policies[stage].credit - baseline
    const selection = fullReview.mix[size].vs_suspicion
    return {
      size,
      primary: size === '1.7B',
      model_sha256: run.model_sha256,
      margins_sha256: run.margins_sha256,
      changeAtThisCap: { cutoff: delta('cutoff'), choice: delta('choice'), both: delta('both') },
      fullReview: {
        credit: selection.left,
        minusSuspicion: selection.delta,
        interval: selection.interval,
      },
    }
  })
  const { delta, interval } = fullReview.large_minus_small
  return {
    baseline,
    readers,
    fullReview4BMinusSmall: { delta, interval, switching: fullReview.disagreement['0.6B vs 4B'] },
    notes:
      'Changes at this cap are relative to a lottery then higher suspicion. All intervals are paired paper bootstrap estimates for full review only. Rates and credit are fractions.',
  }
}
