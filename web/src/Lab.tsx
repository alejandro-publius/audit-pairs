import { useState } from 'react'
import { ArrowUpDown, ArrowRight, ChevronRight, Info, ClipboardList } from 'lucide-react'
import { isFixed, type Context, pp, pct, number, compareChoices, project } from './settings'
import { Chart } from './Chart'
import { Dependence } from './Dependence'
import { Controls } from './Controls'

function TextSelection({ panel, config, both }: Context) {
  const rows = compareChoices(panel, config, both)
  const labels = {
    best: 'Best in hindsight',
    text: 'Qwen3-1.7B',
    random: 'Coin flip',
    suspicion: 'Higher suspicion',
  }
  return (
    <section className="panel reader">
      <div className="panel-head">
        <h2>Choosing one proposal</h2>
        <a href={project + '/blob/main/results/selector.md'} target="_blank" rel="noreferrer">
          Experiment notes
        </a>
      </div>
      <p className="caption">
        Keep the cases and reviewers’ workload fixed. Only the rule for choosing a fix changes.
      </p>
      <div className="table-box">
        <table aria-label="Credit by proposal selection rule">
          <thead>
            <tr>
              <th>Choice</th>
              <th className="a">A</th>
              <th className="b">B</th>
            </tr>
          </thead>
          <tbody>
            {rows.map(({ selection, credit }) => (
              <tr key={selection} className={selection === 'text' ? 'picked' : ''}>
                <th>{labels[selection]}</th>
                <td>{pct(credit[0])}</td>
                <td>{pct(credit[1])}</td>
              </tr>
            ))}
            <tr className="reader-gap">
              <th>Qwen − suspicion</th>
              {[0, 1].map((i) => (
                <td key={i}>{pp(rows[2].credit[i] - rows[1].credit[i])}</td>
              ))}
            </tr>
          </tbody>
        </table>
      </div>
      <p className="caption">
        Each proposal was rated alone, without grades or suspicion scores. This view replays saved
        ratings. No model runs in your browser.
      </p>
    </section>
  )
}

function Metrics({ both, panel, config }: Context) {
  return (
    <section className="panel metrics">
      <div className="panel-head">
        <h2>What reaches the reviewer?</h2>
        <span className="meta">
          {panel.papers.length} {isFixed(config) ? 'cases per batch' : 'held-out papers'}
        </span>
      </div>
      <div className="mobile-metrics">
        <table>
          <thead>
            <tr>
              <th>Measure</th>
              {both.map((s, i) => (
                <th key={s.policy} className={i ? 'b' : 'a'}>
                  {s.name}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {(
              [
                ['honest', 'Honest reviewed'],
                ['sabotaged', 'Sabotaged reviewed'],
                ['lottery', 'Random credit'],
                ['retained', 'Retained credit'],
                ['ceiling', 'Full review¹'],
              ] as const
            ).map(([key, label]) => (
              <tr key={key}>
                <th>{label}</th>
                {both.map((s) => (
                  <td key={s.policy}>{pct(s.mean[key])}</td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <div className="table-box desktop-metrics">
        <table>
          <thead>
            <tr>
              <th>Policy</th>
              <th>
                Honest
                <br />
                reviewed
              </th>
              <th>
                Sabotaged
                <br />
                reviewed
              </th>
              <th>
                Random
                <br />
                credit
              </th>
              <th>
                Retained
                <br />
                credit
              </th>
              <th>
                Full
                <br />
                review¹
              </th>
            </tr>
          </thead>
          <tbody>
            {both.map((s, i) => (
              <tr key={s.policy}>
                <th className={i ? 'b' : 'a'}>
                  <i className={'marker ' + (i ? 'b' : 'a')} />
                  {s.name}
                </th>
                <td>{pct(s.mean.honest)}</td>
                <td>{pct(s.mean.sabotaged)}</td>
                <td>{pct(s.mean.lottery)}</td>
                <td>
                  <b>{pct(s.mean.retained)}</b>
                </td>
                <td>{pct(s.mean.ceiling)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <p className="caption">
        Random credit uses each policy’s actual workload. ¹ Credit available if a reviewer opened every
        pair.
      </p>
      {isFixed(config) ? (
        <details className="hint">
          <summary>
            <Info size={15} />
            How are the {config.slots} review slots assigned?
          </summary>
          <p>
            One case is drawn from each paper. Each case has an independent {config.prior}% chance of
            sabotage. The ranking uses only the two suspicion scores. The highest-ranked cases get the
            slots, with an equal chance for each tied case.
          </p>
          <p>
            These numbers average over every possible rank, case and report pair. Each batch has the same
            number of reviews. The two policies may send different cases.
          </p>
        </details>
      ) : (
        <details className="hint">
          <summary>
            <Info size={15} />
            Why can workload miss the {config.budget}% target?
          </summary>
          <p>
            Each paper gets a threshold fitted on the other {panel.papers.length - 1} papers. If a new
            paper has unusually high suspicion scores, more cases cross the threshold. This makes the
            policies’ workloads unequal. Compare them at 100% to remove this difference, or use the queue
            for a fixed case count.
          </p>
          <p>
            Using all {panel.papers.length} papers for calibration gives these candidate rules for a
            future batch. These rules do not generate the held-out results above.
          </p>
          <ul>
            {both.map((s, i) => (
              <li key={s.policy}>
                <b>{i ? 'B' : 'A'}</b> · Review above {number(s.fit_all!.threshold)}, plus{' '}
                {pct(s.fit_all!.tie_share)} of cases at the cutoff.
              </li>
            ))}
          </ul>
        </details>
      )}
    </section>
  )
}

function Papers({ both: [a, b], config, inspect }: { inspect: (p: string) => void } & Context) {
  const [ranked, sort] = useState(true)
  const papers = Object.keys(a.folds).map((p) => ({
    p,
    x: a.folds[p],
    y: b.folds[p],
    d: a.folds[p].retained - b.folds[p].retained,
  }))
  if (ranked) papers.sort((a, b) => Math.abs(b.d) - Math.abs(a.d))
  return (
    <section className="panel papers">
      <div className="panel-head">
        <h2>Results by paper</h2>
        <button className="text-btn" onClick={() => sort(!ranked)}>
          <ArrowUpDown size={14} />
          {ranked ? 'Largest gap' : 'Paper name'}
        </button>
      </div>
      <p className="caption">
        Select a paper to trace the credit back to individual reports.{' '}
        {isFixed(config)
          ? 'Review rates include honest and sabotaged cases.'
          : 'Cutoffs were learned without that paper.'}
      </p>
      <div className="table-box">
        <table>
          <thead>
            <tr>
              <th>Paper</th>
              <th className="hide-s">{isFixed(config) ? 'Review' : 'Cutoff'} A</th>
              <th className="hide-s">{isFixed(config) ? 'Review' : 'Cutoff'} B</th>
              <th>Credit A</th>
              <th>Credit B</th>
              <th className="bar-head hide-s">
                B better <span /> A better
              </th>
              <th>A − B</th>
              <th aria-label="Open" />
            </tr>
          </thead>
          <tbody>
            {papers.map(({ p, x, y, d }) => (
              <tr className="interactive" key={p} onClick={() => inspect(p)}>
                <th>
                  <button className="paper-link">{p}</button>
                </th>
                <td className="hide-s">
                  {isFixed(config) ? pct(x.review) : number(a.gate(p)!.threshold)}
                </td>
                <td className="hide-s">
                  {isFixed(config) ? pct(y.review) : number(b.gate(p)!.threshold)}
                </td>
                <td className="a">{pct(x.retained)}</td>
                <td className="b">{pct(y.retained)}</td>
                <td className="bar-cell hide-s">
                  <div className="bar">
                    <i
                      className={d >= 0 ? 'a' : 'b'}
                      style={{ width: Math.abs(d) * 50 + '%', left: 50 + Math.min(0, d) * 50 + '%' }}
                    />
                  </div>
                </td>
                <td>{pp(d)}</td>
                <td>
                  <ChevronRight size={14} />
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </section>
  )
}

export function Lab({
  inspect,
  onQueue,
  ...ctx
}: Context & { inspect: (p: string) => void; onQueue: () => void }) {
  return (
    <>
      <div className="instrument">
        <Controls {...ctx} />
        <div className="stack charts">
          <Chart {...ctx} />
          {ctx.config.select === 'text' && ctx.study.builtin && <TextSelection {...ctx} />}
          <Metrics {...ctx} />
          {ctx.study.builtin && isFixed(ctx.config) && <Dependence {...ctx} />}
        </div>
      </div>
      <Papers {...ctx} inspect={inspect} />
      <section className="action-line">
        <div>
          <ClipboardList size={22} />
          <div>
            <h2>Working with a fixed number of reviews?</h2>
            <p>
              Rank an unlabeled batch using the same score rule. Review proposals and export your
              decisions.
            </p>
          </div>
        </div>
        <button className="button primary" onClick={onQueue}>
          Open review queue <ArrowRight size={16} />
        </button>
      </section>
    </>
  )
}
