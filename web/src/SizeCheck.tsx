import { ArrowUpRight, Check } from 'lucide-react'
import { placements, type ReaderConfig } from './placement'
import { pp, pct, project } from './settings'
import { sizeStudy, stages } from './sizeStudy'
import './size-check.css'

function Cell({ value, scale, active }: { value: number; scale: number; active: boolean }) {
  const sign = Math.abs(value) < 0.00005 ? '' : value > 0 ? 'gain' : 'loss'
  return (
    <td className={sign + (active ? ' active' : '')}>
      {pp(value, 2).replace(' pp', '')}
      <div className="size-bar" aria-hidden="true">
        <span style={{ width: (sign ? (Math.abs(value) / scale) * 50 : 0) + '%' }} />
      </div>
    </td>
  )
}

export function SizeCheck({ config: c }: { config: ReaderConfig }) {
  const { baseline, readers, fullReview4BMinusSmall: diff } = sizeStudy(c)
  const max = Math.max(
    0.0001,
    ...readers.flatMap((r) => stages.map((s) => Math.abs(r.changeAtThisCap[s]))),
  )
  const setting = c.regime === 'full' ? 'Experiments allowed' : 'No experiments'
  return (
    <section className="panel size-check">
      <div className="panel-head">
        <h2 id="size-comparison" tabIndex={-1}>
          Does reader size matter?
        </h2>
        <a
          className="text-btn"
          href={project + '/blob/main/results/sizes.md'}
          target="_blank"
          rel="noreferrer"
        >
          All results <ArrowUpRight size={14} />
        </a>
      </div>
      <p className="place-lead">
        <b>
          {setting} · {c.slots} of 9 slots.
        </b>{' '}
        Change in fix credit from no reader ({pct(baseline, 2)}), in percentage points. All three Qwen3
        models rated the same 598 proposals.
      </p>
      <table aria-label="Change in credit by reader size and schedule, in percentage points">
        <thead>
          <tr>
            <th scope="col">Qwen3</th>
            {stages.map((s) => (
              <th key={s} scope="col" className={s === c.stage ? 'active' : ''}>
                {s === c.stage && (
                  <>
                    <Check aria-hidden size={12} />
                    <span className="sr-only">Selected schedule </span>
                  </>
                )}
                {placements[s]}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {readers.map((r) => (
            <tr key={r.size}>
              <th scope="row">
                {r.size}
                {r.primary && <small>Primary</small>}
              </th>
              {stages.map((s) => (
                <Cell key={s} value={r.changeAtThisCap[s]} active={s === c.stage} scale={max} />
              ))}
            </tr>
          ))}
        </tbody>
      </table>
      <details>
        <summary>Full review only · Uncertainty and disagreements</summary>
        <div>
          <p>
            When all nine pairs are opened, the 4B reader earns <b>{pp(diff.delta, 2)}</b> relative to
            0.6B. The paired 95% interval spans{' '}
            <b>
              {pp(diff.interval[0])} to {pp(diff.interval[1])}
            </b>
            . This interval resamples papers and applies only to full review.
          </p>
          <p>
            Only <b>{pct(diff.switching.unequal_grade_share)}</b> of pairs have different grades after
            weighting papers equally. On those pairs, the readers change their pick{' '}
            <b>{pct(diff.switching.given_unequal)}</b> of the time. A strict preference versus a tie
            counts as half a change.
          </p>
          <p>
            All three checkpoints come from one model family. The results cannot isolate the effect of
            parameter count. The example and the budget lab always use the 1.7B reader.
          </p>
        </div>
      </details>
    </section>
  )
}
