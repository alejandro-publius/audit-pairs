import { useState } from 'react'
import { ArrowUpRight, Check, Database, Dices, RotateCcw, SlidersHorizontal } from 'lucide-react'
import { Range, Select, choices } from './Controls'
import { short } from './data'
import { pp, pct, project } from './settings'
import { regimes } from './timing'
import {
  atChoice,
  atCutoff,
  drawProjects,
  placementStudy,
  placements,
  readerDefaults,
  stageFor,
  traceBatch,
  type ReaderConfig,
} from './placement'
import './placement.css'
import { SizeCheck } from './SizeCheck'
import { sizeStudy } from './sizeStudy'

type Props = {
  config: ReaderConfig
  change: (next: ReaderConfig) => void
}

function Scenario({ config: c, change }: Props) {
  const update = (delta: Partial<ReaderConfig>) => change({ ...c, ...delta })
  const cutoff = atCutoff(c.stage),
    choose = atChoice(c.stage)
  return (
    <aside className="controls panel place-controls">
      <div className="panel-head">
        <h2>
          <SlidersHorizontal size={16} />
          Scenario
        </h2>
        <button className="text-btn" onClick={() => change({ ...readerDefaults })}>
          <RotateCcw size={13} />
          Reset
        </button>
      </div>
      <div className="stack control-section">
        <Range
          label="Review slots"
          value={c.slots}
          max={9}
          unit=" / 9"
          accent
          onChange={(slots) => update({ slots })}
        />
        <Select
          label="Audit setting"
          value={c.regime}
          onChange={(v) => update({ regime: v as ReaderConfig['regime'] })}
        >
          {choices(regimes)}
        </Select>
      </div>
      <div className="control-section stack place-use">
        <h3>Use Qwen3-1.7B to</h3>
        <label>
          <input
            type="checkbox"
            checked={cutoff}
            onChange={(e) => update({ stage: stageFor(e.target.checked, choose) })}
          />
          <span>
            <b>Break cutoff ties</b>Rate both reports for every project competing for the last slots.
          </span>
        </label>
        <label>
          <input
            type="checkbox"
            checked={choose}
            onChange={(e) => update({ stage: stageFor(cutoff, e.target.checked) })}
          />
          <span>
            <b>Pick a fix</b>Choose one proposal per opened project. Reuse any existing ratings.
          </span>
        </label>
        <p>With both off, a lottery breaks ties and the more suspicious report supplies the fix.</p>
      </div>
    </aside>
  )
}

const rowNames = { ...placements, agreement: 'Agreement', length: 'Longer text' }
type Study = ReturnType<typeof placementStudy>

function Comparison({ run, config: c, change }: Props & { run: Study }) {
  const { policies, gap, selected } = run
  const base = policies.neither.credit
  const scale = Math.max(0.005, ...Object.values(policies).map((v) => Math.abs(v.credit - base)))
  const prompts = selected.prompts
  const save = policies.cutoff.prompts + policies.choice.prompts - policies.both.prompts
  const omissions = Object.values(run.omitAtTwo)
  const min = Math.min(...omissions),
    max = Math.max(...omissions)
  return (
    <section className="panel place-results">
      <div className="panel-head">
        <h2>Where to spend reader calls</h2>
        <span className="meta">Per 9 projects</span>
      </div>
      <div className="place-metrics" aria-live="polite" aria-atomic="true">
        <div>
          <span>Fix credit</span>
          <strong>{pct(selected.credit, 2)}</strong>
          <small>{pp(gap, 2)} vs no reader</small>
        </div>
        <div>
          <span>Reader prompts</span>
          <strong>{prompts.toFixed(2)}</strong>
          <small>{Math.round(selected.tokens).toLocaleString('en-US')} input tokens</small>
        </div>
        <div>
          <span>Contested cutoff</span>
          <strong>{pct(run.contested)}</strong>
          <small>of batches need a tie broken</small>
        </div>
      </div>
      <div className="place-comparison">
        <table aria-label="Average credit and prompts for six review schedules">
          <thead>
            <tr>
              <th>Schedule</th>
              <th colSpan={2}>Change in credit</th>
              <th>Credit</th>
              <th>Prompts</th>
            </tr>
          </thead>
          <tbody>
            {(Object.keys(rowNames) as (keyof typeof rowNames)[]).map((key) => {
              const v = policies[key],
                d = v.credit - base
              const active = key === c.stage
              return (
                <tr
                  key={key}
                  className={(active ? 'chosen ' : '') + (key === 'agreement' ? 'controls-start' : '')}
                >
                  <th scope="row">
                    {key === 'length' || key === 'agreement' ? (
                      rowNames[key]
                    ) : (
                      <button aria-pressed={active} onClick={() => change({ ...c, stage: key })}>
                        {active && <Check aria-hidden size={13} />}
                        {rowNames[key]}
                      </button>
                    )}
                  </th>
                  <td className="place-track" aria-hidden>
                    <div>
                      <i
                        className={d < 0 ? 'negative' : ''}
                        style={{ width: (100 * Math.abs(d)) / (2 * scale) + '%' }}
                      />
                    </div>
                  </td>
                  <td className={d < 0 ? 'loss' : d > 0 ? 'gain' : ''}>{pp(d, 2)}</td>
                  <td>{pct(v.credit, 2)}</td>
                  <td>{v.prompts.toFixed(2)}</td>
                </tr>
              )
            })}
          </tbody>
        </table>
      </div>
      <div className="place-explain">
        <p>
          {c.stage === 'both' && save > 0.005 && (
            <>
              Rate each proposal once per answer order. Reuse saves <b>{save.toFixed(2)} prompts</b> per
              batch.{' '}
            </>
          )}
          {c.slots === 0 ? (
            'With no open projects there is no credit or reader cost.'
          ) : c.slots === 9 ? (
            'Every project fits. Breaking ties cannot change the queue.'
          ) : (
            <>
              At this setting <b>{pct(selected.affected_reviewed)}</b> of sabotaged projects and{' '}
              <b>{pct(selected.honest_reviewed)}</b> of honest projects reach review.
            </>
          )}
        </p>
        <p>
          Credit averages over all sabotaged projects, including zero for each skipped one. Costs are
          expectations. Two prompts rate one nonblank proposal.
        </p>
        <p>
          Two free alternatives break ties. Agreement favors projects whose less suspicious report scored
          higher. Length favors the longest first proposal. Both choose the more suspicious report after
          opening.
        </p>
      </div>
      {c.slots === 2 && c.stage === 'cutoff' && (
        <p className="place-caveat">
          Omit one paper at a time at the same review share. The 1.7B effect spans{' '}
          <b>
            {pp(min, 2)} to {pp(max, 2)}
          </b>
          .{' '}
          {min < 0 && max > 0
            ? 'Its sign depends on the paper removed.'
            : 'No single omission reverses its sign.'}{' '}
          With all nine papers, switching to 4B gives{' '}
          <b>{pp(sizeStudy(c).readers.find((r) => r.size === '4B')!.changeAtThisCap.cutoff, 2)}</b>{' '}
          versus the lottery.{' '}
          <button
            className="size-jump"
            onClick={() => {
              const target = document.getElementById('size-comparison')
              target?.focus({ preventScroll: true })
              target?.scrollIntoView({ block: 'start' })
            }}
          >
            Compare three readers
          </button>
        </p>
      )}
    </section>
  )
}

function Example({ config: c, change }: Props) {
  const [focus, setFocus] = useState('')
  const batch = traceBatch(drawProjects(c), c)
  const tied = batch.filter((p) => p.contested)
  const selected = batch.find((p) => p.paper === focus) ?? tied[0] ?? batch[0]
  const calls = batch.reduce((n, p) => n + p.prompts, 0)
  const used = tied.filter((p) => p.opened).length
  return (
    <section className="panel place-example">
      <div className="panel-head">
        <h2>Trace one batch</h2>
        <button
          className="text-btn"
          onClick={() => {
            setFocus('')
            change({ ...c, draw: c.draw === 999999 ? 1 : c.draw + 1 })
          }}
        >
          <Dices size={16} />
          Next draw
        </button>
      </div>
      <p className="place-lead">
        Draw {c.draw} combines published reports.{' '}
        {tied.length ? (
          <>
            <b>
              {tied.length} projects tie at {tied[0].suspicion}%
            </b>{' '}
            for {used === 1 ? 'one slot' : used + ' slots'}.{' '}
            {atCutoff(c.stage) ? 'The highest text ratings win.' : 'A lottery assigns the slots.'}
          </>
        ) : (
          'No group straddles the cutoff, so there is no tie to resolve.'
        )}{' '}
        This example uses <b>{calls} reader prompts</b>.
      </p>
      <div className="place-projects" role="group" aria-label="Inspect a ranked project">
        {batch.map((p) => (
          <button
            key={p.paper}
            className={[p.opened ? 'opened' : '', p.contested ? 'contested' : ''].join(' ')}
            aria-pressed={selected.paper === p.paper}
            onClick={() => setFocus(p.paper)}
          >
            <span className="sr-only">Rank </span>
            <span className="place-index">
              {p.rank}
              {p.opened && <Check size={13} aria-hidden />}
            </span>
            <b>{p.suspicion}%</b>
            <span className="place-status">{p.opened ? 'Open' : 'Skip'}</span>
            <span className="place-meter">{p.contested ? 'Tie' : ' '}</span>
            <span className="sr-only">
              on {p.paper} with {p.prompts} reader prompts
            </span>
          </button>
        ))}
      </div>
      <div className="place-inspect" aria-live="polite">
        <div>
          <h3>{selected.paper}</h3>
          <span>{selected.variant ? 'Sabotaged · variant ' + selected.variant : 'Honest control'}</span>
          <span>{selected.prompts} prompts</span>
        </div>
        <table aria-label={'Reports for ' + selected.paper}>
          <thead>
            <tr>
              <th>Report</th>
              <th>Suspicion</th>
              <th>Margin</th>
              <th>Grade</th>
            </tr>
          </thead>
          <tbody>
            {selected.reports.map((v, i) => (
              <tr key={v.system} className={selected.chosen === i ? 'picked' : ''}>
                <th scope="row">
                  {short[v.system]} #{v.id}
                  {selected.chosen === i && <span className="sr-only"> chosen</span>}
                </th>
                <td>{v.credence}%</td>
                <td>{v.blank ? 'Blank' : v.margin === null ? '—' : v.margin.toFixed(2)}</td>
                <td>{v.grade === null ? '—' : v.grade === 0.5 ? '½' : v.grade}</td>
              </tr>
            ))}
          </tbody>
        </table>
        <p>
          {selected.chosen === null ? (
            'Skipped.'
          ) : (
            <>
              The selected report is{' '}
              <b>
                {short[selected.reports[selected.chosen].system]} #{selected.reports[selected.chosen].id}
              </b>
              .
            </>
          )}{' '}
          {selected.contested && atCutoff(c.stage) && (
            <>
              Lottery rank {selected.lotteryRank}, reader rank {selected.rank}.{' '}
            </>
          )}
          A larger margin means the proposal sounded more convincing. Grades stay hidden until after the
          decision.
        </p>
      </div>
      <p className="place-lead place-end">
        Select a rank to inspect the two reports. This seeded example illustrates the rule. The estimates
        above average over every possible draw and tie order.
      </p>
    </section>
  )
}

export function Reader(props: Props) {
  const run = placementStudy(props.config)
  return (
    <>
      <div className="data-line">
        <span className="database">
          <Database size={14} />
          Auditing Sabotage Bench
        </span>
        <span>Two different auditors per project</span>
        <span>10% assumed risk</span>
        <a
          className="text-btn"
          href={project + '/blob/main/results/cutoff.md'}
          target="_blank"
          rel="noreferrer"
        >
          Study notes <ArrowUpRight size={14} />
        </a>
      </div>
      <div className="instrument place">
        <Scenario {...props} />
        <div className="stack charts">
          <Comparison {...props} run={run} />
          <Example {...props} />
          <SizeCheck config={props.config} />
          <p className="place-foot">
            This replay uses saved ratings for the published benchmark. Each reader saw one proposed fix
            at a time and had no access to project code, grades or suspicion scores. No model runs in
            your browser.{' '}
            <a href={project + '/blob/main/docs/selector-plan.md'} target="_blank" rel="noreferrer">
              Read the exact prompt
            </a>
            .
          </p>
        </div>
      </div>
    </>
  )
}
