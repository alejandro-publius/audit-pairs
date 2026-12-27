import { useLayoutEffect, useRef, useState, type PointerEvent } from 'react'
import { ArrowUpRight, Database, RotateCcw, SlidersHorizontal } from 'lucide-react'
import { choices, Range, Select } from './Controls'
import { pct, pp, project } from './settings'
import {
  compareTiming,
  regimes,
  systems,
  timingDefaults,
  type TimingConfig,
  type TimingResult,
} from './timing'
import './timing.css'

function CreditPlot({ run, set }: { run: TimingResult; set: (n: number) => void }) {
  const ref = useRef<SVGSVGElement>(null)
  const [width, resize] = useState(640)
  useLayoutEffect(() => {
    const observer = new ResizeObserver((entries) =>
      resize(Math.max(220, Math.round(entries[0].contentRect.width))),
    )
    observer.observe(ref.current!)
    return () => observer.disconnect()
  }, [])
  const narrow = width < 500
  const x0 = 40,
    x1 = width - 22,
    y0 = 34,
    y1 = narrow ? 205 : 228
  const [lo, hi] = run.endpoints
  const recover = run.assumptions.recover
  // A common vertical scale makes every setting directly comparable.
  const x = (q: number) => x0 + ((x1 - x0) * q) / 100
  const y = (value: number) => y1 - ((value + 0.01) / 0.04) * (y1 - y0)
  const cursor = x(recover)
  const label = Math.max(x0 + 14, Math.min(x1 - 14, cursor))
  function update(e: PointerEvent<SVGSVGElement>) {
    const box = e.currentTarget.getBoundingClientRect()
    const px = ((e.clientX - box.left) * width) / box.width
    set(Math.max(0, Math.min(100, Math.round((100 * (px - x0)) / (x1 - x0)))))
  }
  return (
    <div className="time-plot">
      <svg
        ref={ref}
        width="100%"
        height={y1 + 55}
        viewBox={['0', '0', width, y1 + 55].join(' ')}
        role="img"
        aria-label={
          'Wait minus advance in percentage points. From ' +
          pp(lo, 2) +
          ' at 0% recovery to ' +
          pp(hi, 2) +
          ' at 100%.'
        }
        onPointerDown={(e) => {
          e.currentTarget.setPointerCapture(e.pointerId)
          update(e)
        }}
        onPointerMove={(e) => {
          if (e.currentTarget.hasPointerCapture(e.pointerId)) update(e)
        }}
      >
        <rect x={x0} y={y0} width={x1 - x0} height={y(0) - y0} fill="#f9f7fd" />
        <rect x={x0} y={y(0)} width={x1 - x0} height={y1 - y(0)} fill="#fcf6f0" />
        {(narrow ? [0, 25, 50, 75, 100] : [0, 10, 20, 30, 40, 50, 60, 70, 80, 90, 100]).map((q) => (
          <g key={q}>
            <path d={'M' + x(q) + ' ' + y0 + ' V' + y1} stroke="#e2dedc" strokeDasharray="2 4" />
            <text x={x(q)} y={y1 + 19} textAnchor="middle">
              {q}%
            </text>
          </g>
        ))}
        {[-1, 0, 1, 2, 3].map((t) => (
          <g key={t}>
            <line x1={x0} x2={x1} y1={y(t / 100)} y2={y(t / 100)} stroke={t ? '#e6e1dd' : '#726879'} />
            <text x={x0 - 8} y={y(t / 100) + 4} textAnchor="end">
              {t > 0 ? '+' : ''}
              {t}
            </text>
          </g>
        ))}
        <text x={x0 + 9} y={y0 + 17} className="time-win">
          Favors waiting
        </text>
        <text x={x1 - 9} y={y1 - 9} textAnchor="end" className="time-loss">
          Favors early
        </text>
        <line x1={x0} y1={y(lo)} x2={x1} y2={y(hi)} stroke="var(--ink)" strokeWidth="2.4" />
        {run.break_even !== null && (
          <circle
            cx={x(run.break_even * 100)}
            cy={y(0)}
            r={4.25}
            fill="white"
            stroke="var(--ink)"
            strokeWidth="1.8"
          />
        )}
        <line x1={cursor} y1={y0 - 5} x2={cursor} y2={y1} stroke="#887c91" strokeDasharray="4 3" />
        <rect x={label - 22} y="2" width={44} height={22} rx="4" fill="var(--ink)" />
        <text x={label} y="17" textAnchor="middle" className="time-flag">
          {recover}%
        </text>
        <circle
          cx={cursor}
          cy={y(run.gap)}
          r={5.5}
          fill={run.gap < 0 ? 'var(--b)' : 'var(--a)'}
          stroke="white"
          strokeWidth={1.5}
        />
        <text x={(x0 + x1) / 2} y={y1 + 45} textAnchor="middle">
          Missed credit recovered
        </text>
      </svg>
    </div>
  )
}

function Sensitivity({ run }: { run: TimingResult }) {
  const switched = run.omit.filter((x) => x.gap * run.gap < 0)
  const highest = Math.max(0.01, ...run.omit.map((v) => Math.abs(v.gap)))
  return (
    <section className="panel time-omit">
      <div className="panel-head">
        <h2>Does one paper change the answer?</h2>
        <span className="meta">8 cases · 2 slots</span>
      </div>
      <p className="caption">
        Recompute the entire ranking without each paper. Each smaller batch still has two second opinions
        and two review slots.
      </p>
      <div className="time-summary">
        {switched.length ? (
          <>
            Leaving out <b>{switched.map((x) => x.paper).join(', ')}</b> reverses the lead at this
            setting.
          </>
        ) : (
          <>
            The lead survives every single omission at this setting. The nine papers can still share
            biases.
          </>
        )}
      </div>
      <div className="time-rows">
        <div className="time-row headings">
          <span>Omitted</span>
          <div>
            <span>Favors early</span>
            <span>Favors waiting</span>
          </div>
          <span>Gap</span>
        </div>
        {run.omit.map(({ paper, gap }) => (
          <div key={paper} className="time-row">
            <span>{paper}</span>
            <div className="time-track" aria-hidden="true">
              <i
                style={{
                  left: (gap < 0 ? 50 + (50 * gap) / highest : 50) + '%',
                  width: (50 * Math.abs(gap)) / highest + '%',
                  background: gap < 0 ? 'var(--b)' : 'var(--a)',
                }}
              />
            </div>
            <span>{pp(gap, 2)}</span>
          </div>
        ))}
      </div>
    </section>
  )
}

function Mechanism({ run }: { run: TimingResult }) {
  const [more, expand] = useState(false)
  const budgets = [
    { name: 'First report only', n: 9, point: run.early[0] },
    { name: 'Assign in advance', n: 11, point: run.advance },
    { name: 'Wait for triage', n: 11, point: run.wait },
    { name: 'Two for every project', n: 18, point: run.early[9] },
  ]
  return (
    <section className="panel time-mechanism">
      <div className="panel-head">
        <h2>What changes when you buy another report?</h2>
      </div>
      <p className="caption">
        Start with nine reports. First change which projects reach review, keeping the first proposal.
        Then allow the reviewer to choose between proposals. The two effects add up to the change in fix
        credit.
      </p>
      <div className="time-budget">
        <div className="time-line headings">
          <b>Plan</b>
          <span>Reports</span>
          <span>Sabotaged reviewed</span>
          <span>Routing effect</span>
          <span>Choice effect</span>
          <span>Fix credit</span>
        </div>
        {budgets.map(({ name, n, point }) => (
          <div key={name} className={'time-line' + (n === 11 ? ' highlighted' : '')}>
            <b>{name}</b>
            <span data-label="Reports">{n}</span>
            <span data-label="Affected seen">{pct(point.sabotaged)}</span>
            <span data-label="Routing">{pp(point.routing_gain, 2)}</span>
            <span data-label="Choice">{pp(point.choice_gain, 2)}</span>
            <span data-label="Credit">{pct(point.retained, 2)}</span>
          </div>
        ))}
      </div>
      <button className="text-btn time-expand" aria-expanded={more} onClick={() => expand(!more)}>
        {more ? 'Hide extra report counts' : 'See every advance budget from 9 to 18 reports'}{' '}
        <span aria-hidden>{more ? '−' : '+'}</span>
      </button>
      {more && (
        <table aria-label="Advance allocation by budget">
          <thead>
            <tr>
              <th>Reports</th>
              <th>Second opinions</th>
              <th>Sabotaged reviewed</th>
              <th>Fix credit</th>
            </tr>
          </thead>
          <tbody>
            {run.early.map((p, i) => (
              <tr key={i}>
                <th>{9 + i}</th>
                <td>{i}</td>
                <td>{pct(p.sabotaged)}</td>
                <td>{pct(p.retained, 2)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
    </section>
  )
}

export function Timing({
  config,
  change,
}: {
  config: TimingConfig
  change: (next: TimingConfig) => void
}) {
  const run = compareTiming(config)
  const update = (delta: Partial<TimingConfig>) => change({ ...config, ...delta })
  const set = (recover: number) => update({ recover })
  const cross = run.break_even === null ? null : run.break_even * 100
  return (
    <>
      <div className="data-line">
        <span className="database">
          <Database size={14} />
          Auditing Sabotage Bench
        </span>
        <span>9 projects</span>
        <span>2 review slots</span>
        <span>10% assumed risk per project</span>
        <a
          className="text-btn"
          href={project + '/blob/main/results/timing.md'}
          target="_blank"
          rel="noreferrer"
        >
          Study notes <ArrowUpRight size={14} />
        </a>
      </div>
      <div className="instrument time-layout">
        <aside className="controls panel">
          <div className="panel-head">
            <h2>
              <SlidersHorizontal size={16} />
              Scenario
            </h2>
            <button className="text-btn" onClick={() => change({ ...timingDefaults })}>
              <RotateCcw size={13} />
              Reset
            </button>
          </div>
          <div className="stack control-section">
            <Select
              label="Audit setting"
              value={config.regime}
              onChange={(v) => update({ regime: v as TimingConfig['regime'] })}
            >
              {choices(regimes)}
            </Select>
            <Select
              label="Auditor rule"
              value={config.policy}
              onChange={(v) => update({ policy: v as TimingConfig['policy'] })}
            >
              {choices(systems)}
            </Select>
            <p className="time-note">
              {config.policy === 'mix'
                ? 'Draw a first auditor at random. A second opinion comes from a different system.'
                : config.policy === 'repeat'
                  ? 'Draw one auditor at random per project. Use a distinct run for the second opinion.'
                  : 'Commission every report from Gemini 3.1 Pro. Use distinct runs for the same project.'}
            </p>
          </div>
          <div className="stack control-section">
            <Range label="Missed credit recovered" accent value={config.recover} onChange={set} />
            <div className="tabs time-presets">
              {[0, 25, 50, 100].map((v) => (
                <button key={v} aria-pressed={v === config.recover} onClick={() => set(v)}>
                  {v}%
                </button>
              ))}
            </div>
            <p className="time-note">
              <b>0%</b> takes the more suspicious report. <b>100%</b> always finds the better proposal.
              In between, recover this fraction of missed credit in both plans.
            </p>
            <p className="time-note">
              This is a hypothetical improvement in choice. Human accuracy is unknown.
            </p>
          </div>
        </aside>
        <div className="stack">
          <section className="panel time-focus">
            <div className="panel-head">
              <h2>Two ways to spend 11 reports</h2>
              <span className="meta">Fix credit</span>
            </div>
            <div className="time-cards" aria-live="polite">
              <div>
                <h3 className="time-win">Wait for triage</h3>
                <strong>{pct(run.wait.retained, 2)}</strong>
                <p>
                  Rank on the first reports. Ask for a second opinion on each of the two selected
                  projects.
                </p>
              </div>
              <div>
                <h3 className="time-loss">Assign in advance</h3>
                <strong>{pct(run.advance.retained, 2)}</strong>
                <p>
                  Give two random projects a second audit. Rank all nine by their highest available
                  score.
                </p>
              </div>
            </div>
            <div className="time-delta">
              <b>Wait − advance</b>{' '}
              <strong className={run.gap < 0 ? 'time-loss' : 'time-win'}>{pp(run.gap, 2)}</strong>
              <span>Percentage points</span>
            </div>
            <CreditPlot run={run} set={set} />
            <div className="time-explain">
              {cross !== null ? (
                <>
                  <span>
                    The ranking switches at <b>{cross.toFixed(1)}%</b> recovery.
                  </span>
                  <button
                    className="text-btn"
                    onClick={() => set(config.recover > cross ? Math.floor(cross) : Math.ceil(cross))}
                  >
                    Try {config.recover > cross ? Math.floor(cross) : Math.ceil(cross)}%
                  </button>
                </>
              ) : (
                <span>
                  {run.gap > 0 ? 'Waiting leads' : 'Advance assignment leads'} at every recovery level in
                  this setting.
                </span>
              )}
            </div>
            <p className="time-def">
              Each project independently has a 10% chance of sabotage. Affected projects earn the grade
              of one chosen suggestion, or zero if skipped. Review slots go to the two highest scores.
              Ties are random. Equal report counts can mean different costs or delays.
            </p>
          </section>
          <Mechanism run={run} />
          {config.policy === 'mix' ? (
            <Sensitivity run={run} />
          ) : (
            <p className="caption">
              Paper omission checks are available for{' '}
              <button className="text-btn" onClick={() => update({ policy: 'mix' })}>
                Mix auditors
              </button>
              .
            </p>
          )}
        </div>
      </div>
    </>
  )
}
