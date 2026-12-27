import { useMemo, useEffect, useRef } from 'react'
import { ChevronDown } from 'lucide-react'
import { stressTest, type sharpBounds } from './dependence'
import { pct, pp, project, nameRegime, selectionLabels, type Context } from './settings'

function scenario(x: ReturnType<typeof sharpBounds>['min']) {
  const { low, high, prob_high: p } = x
  if (p === 0 || p === 1) return (p === 0 ? low : high) + ' in every batch'
  return low + ' in ' + pct(1 - p) + ' of batches, ' + high + ' in ' + pct(p) + ' of batches'
}

export function Dependence({ config: c, panel, study, both: [a, b], update }: Context) {
  const open = c.stress === 'open'
  const start = useRef<HTMLDivElement>(null)
  const test = useMemo(() => (open ? stressTest(panel, c) : null), [open, panel, c])
  useEffect(() => {
    if (open && start.current && start.current.getBoundingClientRect().bottom > window.innerHeight)
      start.current.scrollIntoView({ block: 'start' })
  }, [open])
  const independent = a.mean.retained - b.mean.retained
  const max = test ? Math.max(0.001, ...test.by_count.map((row) => Math.abs(row.gap))) : 1
  return (
    <div className="panel stress" ref={start}>
      <button
        className="panel-head"
        aria-expanded={open}
        aria-controls="cluster-check"
        onClick={() => update({ stress: open ? 'closed' : 'open' })}
      >
        <span>What if problems cluster?</span>
        <span className="stress-indicator">
          {open ? 'Hide' : 'Test the assumption'} <ChevronDown size={16} />
        </span>
      </button>
      <div id="cluster-check" hidden={!open}>
        {test && (
          <>
            <div className="stress-copy">
              <span className="meta">
                {nameRegime(study, c.regime)} · {c.slots} of {panel.papers.length} reviewed ·{' '}
                {selectionLabels[c.select]}
              </span>
              <p>
                Keep the same <b>{c.prior}% risk per project</b>. Allow problems to arrive together. How
                far can the fix credit gap (A − B) move?
              </p>
              <p>
                <b className="a">A · {a.name}</b> &nbsp; <b className="b">B · {b.name}</b>
              </p>
              <div className="contrast">
                <div>
                  <span>Independent</span>
                  <strong>{pp(independent, 2)}</strong>
                </div>
                <div>
                  <span>Smallest gap</span>
                  <strong>{pp(test.bounds.min.gap, 2)}</strong>
                </div>
                <div>
                  <span>Largest gap</span>
                  <strong>{pp(test.bounds.max.gap, 2)}</strong>
                </div>
              </div>
              <p>
                <b>
                  {test.bounds.min.gap < -1e-8 && test.bounds.max.gap > 1e-8
                    ? 'Clustering can change the leader.'
                    : Math.abs(test.bounds.max.gap - test.bounds.min.gap) < 1e-8
                      ? 'Clustering leaves this gap unchanged.'
                      : 'The lead cannot reverse in this model.'}
                </b>{' '}
                These bounds show how much the answer depends on the batch assumptions.
              </p>
            </div>
            <div className="table-box">
              <table aria-label="Fix credit given the number of sabotaged cases">
                <thead>
                  <tr>
                    <th>Cases affected</th>
                    <th className="a">A</th>
                    <th className="b">B</th>
                    <th className="hide-s">Gap around zero</th>
                    <th>A − B</th>
                  </tr>
                </thead>
                <tbody>
                  {test.by_count.map((row) => (
                    <tr key={row.count}>
                      <th>
                        {row.count} of {panel.papers.length}
                      </th>
                      <td>{pct(row.a)}</td>
                      <td>{pct(row.b)}</td>
                      <td className="hide-s bar-cell">
                        <div className="bar">
                          <i
                            className={row.gap >= 0 ? 'a' : 'b'}
                            style={{
                              width: Math.abs(row.gap / max) * 50 + '%',
                              left: 50 + Math.min(0, row.gap / max) * 50 + '%',
                            }}
                          />
                        </div>
                      </td>
                      <td>{pp(row.gap, 2)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <div className="stress-copy">
              <p>
                Each row holds the number of affected projects fixed and averages over all subsets of
                that size. The bounds combine rows to keep the overall rate at {c.prior}%. Batches with
                no sabotage use review time, but add no affected cases.
              </p>
              <p>
                <b>One way to reach each bound</b>
              </p>
              <ul>
                <li>Smallest gap with {scenario(test.bounds.min)}.</li>
                <li>Largest gap with {scenario(test.bounds.max)}.</li>
              </ul>
              <a href={project + '/blob/main/docs/dependence.md'} target="_blank" rel="noreferrer">
                Calculation and assumptions
              </a>
            </div>
          </>
        )}
      </div>
    </div>
  )
}
