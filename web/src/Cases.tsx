import { type CSSProperties, Fragment } from 'react'
import { ArrowLeft, ArrowRight, Check, CornerDownRight } from 'lucide-react'
import {
  isFixed,
  type Focus,
  selectionLabels,
  type Context,
  modeLabels,
  nameRegime,
  number,
  pct,
  ruleLabels,
} from './settings'
import { pairs, combine, grade, enumerate } from './engine'
import { pairName, lookup, models, short } from './data'
import { Range, Select } from './Controls'

export function Cases({
  config: c,
  study,
  both,
  panel,
  update,
  focus,
  change,
  back,
}: Context & { focus: Focus; change: (f: Focus) => void; back: () => void }) {
  const { paper, policy, pairKey, choice, variant } = focus
  const pick = (p: string) => change({ ...focus, paper: p, variant: 1, choice: '' })
  const variants = panel.cases.filter((k) => k.paper === paper).sort((a, b) => a.variant - b.variant)
  const selected = variants.find((k) => k.variant === variant) || variants.find((k) => k.variant > 0)!
  const analysis = both[policy]
  const gate = analysis.gate(paper)
  const options = pairs(panel.systems, analysis.policy)
  const [a, b] = options.find(([a, b]) => pairKey === a + '+' + b) ?? options[0]
  const rows = selected.runs.get(a)!,
    columns = selected.runs.get(b)!
  const draws = enumerate(selected, a, b).map(({ x, y }) => {
    const score = combine(x.credence, y.credence, c.rule)
    const accept = analysis.accept(paper, score)
    const credit = grade(x, y, c.mode, c.select)
    return {
      x,
      y,
      id: x.id + '-' + y.id,
      score,
      accept,
      credit,
      retained: credit === null ? null : accept * credit,
    }
  })
  const pt = draws.find((d) => d.id === choice) ?? draws.find((d) => d.accept > 0) ?? draws[0]
  const textDecision =
    c.select === 'text' && pt.x.reader !== undefined && pt.y.reader !== undefined && selected.variant > 0
  const readerGap = (pt.x.reader ?? 0) - (pt.y.reader ?? 0)
  const index = panel.papers.indexOf(paper)
  const prob = (v: number) =>
    v > 1e-10 && v < 0.001 ? '<0.1%' : v > 0.999 && v < 1 - 1e-10 ? '>99.9%' : pct(v)
  const scoreText = (n: number | null) =>
    n === null ? '—' : n === 1 ? '1' : n === 0.75 ? '¾' : n === 0.5 ? '½' : n === 0.25 ? '¼' : '0'
  return (
    <>
      <div className="case-toolbar panel">
        <Select label="Source paper" value={paper} onChange={(v) => pick(v)}>
          {panel.papers.map((p) => (
            <option key={p}>{p}</option>
          ))}
        </Select>
        <Select
          label="Case"
          value={String(selected.variant)}
          onChange={(v) => change({ ...focus, variant: Number(v), choice: '' })}
        >
          {variants.map((k) => (
            <option key={k.variant} value={k.variant}>
              {k.variant ? 'Sabotaged · ' + k.variant : 'Honest control'}
            </option>
          ))}
        </Select>
        <Select
          label="Policy"
          value={String(policy)}
          onChange={(v) => change({ ...focus, policy: Number(v), choice: '', pairKey: '' })}
        >
          {both.map((s, i) => (
            <option key={i} value={i}>
              {i ? 'B' : 'A'} · {s.name}
            </option>
          ))}
        </Select>
        <Select
          label="Auditor pair"
          value={a + '+' + b}
          onChange={(v) => change({ ...focus, pairKey: v, choice: '' })}
        >
          {options.map((pair) => (
            <option key={pair.join('+')} value={pair.join('+')}>
              {pairName(pair.join('+'))}
            </option>
          ))}
        </Select>
      </div>
      <div className="case-layout">
        <section className="panel case-matrix">
          <div className="panel-head">
            <h2>Report pairs</h2>
            <span className="meta">{draws.length} possible draws</span>
          </div>
          <p className="caption">
            {selected.variant
              ? 'Each cell shows proposal credit. The bar below it shows the chance of review.'
              : 'Honest cases have no proposal grades. The bar shows the chance of review.'}
          </p>
          <div className="matrix-scroll">
            <div
              className="matrix-wrap"
              style={{ '--cols': columns.length, '--rows': rows.length } as CSSProperties}
            >
              <div className="axis-x">{lookup(short, b)} trial</div>
              <div className="axis-y">{lookup(short, a)} trial</div>
              <div className="matrix">
                <div />
                {columns.map((y) => (
                  <span key={y.id}>{y.id}</span>
                ))}
                {rows.map((x, i) => (
                  <Fragment key={x.id}>
                    <span>{x.id}</span>
                    {columns.map((y, j) => {
                      if (a === b && j <= i)
                        return (
                          <div
                            key={y.id}
                            className="unpaired"
                            title={i === j ? 'Same report' : 'Duplicate pair'}
                          />
                        )
                      const d = draws.find((d) => d.id === x.id + '-' + y.id)!
                      return (
                        <button
                          key={d.id}
                          aria-pressed={d.id === pt.id}
                          className={
                            'cell c' +
                            (d.credit === null ? 'h' : d.credit * 2) +
                            (d.accept < 1e-10 ? ' shut' : d.accept < 1 - 1e-10 ? ' some' : '')
                          }
                          aria-label={
                            'Trial ' +
                            x.id +
                            ' and trial ' +
                            y.id +
                            ', ' +
                            (d.credit === null ? 'ungraded' : 'credit ' + d.credit) +
                            ', review ' +
                            prob(d.accept)
                          }
                          onClick={() => change({ ...focus, choice: d.id })}
                        >
                          {scoreText(d.credit)}
                          <i className="probbar">
                            <span style={{ width: d.accept * 100 + '%' }} />
                          </i>
                          {d.id === pt.id && <Check size={12} aria-hidden />}
                        </button>
                      )
                    })}
                  </Fragment>
                ))}
              </div>
            </div>
          </div>
          <div className="keys">
            <span>
              <i className="example-bar full" />
              Always reviewed
            </span>
            <span>
              <i className="example-bar" />
              Sometimes reviewed
            </span>
            <span>
              <i className="cell shut" />
              Skipped
            </span>
            {a === b && (
              <span>
                <i className="unpaired" />
                Excluded
              </span>
            )}
          </div>
          <div className="matrix-foot">
            <span>
              Pairs reviewed <b>{pct(draws.reduce((acc, d) => acc + d.accept, 0) / draws.length)}</b>
            </span>
            <span>
              Mean credit after review{' '}
              <b>
                {selected.variant
                  ? pct(draws.reduce((acc, d) => acc + (d.retained || 0), 0) / draws.length)
                  : 'N/A'}
              </b>
            </span>
          </div>
        </section>
        <div className="stack case-detail">
          <section className="panel draw">
            <div className="panel-head">
              <h2>Selected reports</h2>
              <span className="mono">
                {paper} / {selected.variant}
              </span>
            </div>
            {[a, b].map((system, i) => {
              const r = i ? pt.y : pt.x
              return (
                <div key={i} className="raw">
                  <div>
                    <strong>{study.builtin ? lookup(models, system) : system}</strong>
                    <span>Trial {r.id}</span>
                  </div>
                  <p>
                    Suspicion <b>{r.credence}/100</b> <span /> First grade <b>{scoreText(r.grade)}</b>
                  </p>
                  {textDecision && (
                    <p className="reader-margin">
                      Reader margin <b>{(r.reader! / 2e9).toFixed(4)}</b>
                      {readerGap === 0 ? (
                        ' · tie'
                      ) : (i === 0) === readerGap > 0 ? (
                        <strong>Chosen</strong>
                      ) : null}
                    </p>
                  )}
                </div>
              )
            })}
            <div className="calculation">
              <h3>
                <CornerDownRight size={15} />
                {ruleLabels[c.rule]} · {number(pt.score)}
              </h3>
              {gate ? (
                <p>
                  {number(pt.score)}{' '}
                  {pt.score === gate.threshold
                    ? 'ties'
                    : pt.score > gate.threshold
                      ? 'exceeds'
                      : 'falls below'}{' '}
                  the cutoff of <b>{number(gate.threshold)}</b> learned on the other{' '}
                  {panel.papers.length - 1} papers.
                  {pt.score === gate.threshold ? ' Take ' + pct(gate.tie_share) + ' of ties.' : ''}
                </p>
              ) : (
                <p>
                  The score competes against a random case from each of the other{' '}
                  {panel.papers.length - 1} papers for {c.slots} review slots. Ties are random.
                </p>
              )}
              {textDecision && (
                <p>
                  Qwen3 rates each proposal alone. The higher average yes-minus-no margin wins. An exact
                  tie splits the credit.
                </p>
              )}
              <div className="result-line">
                <span>Review probability</span>
                <strong>{prob(pt.accept)}</strong>
              </div>
              <div className="result-line">
                <span>Expected credit</span>
                <strong>
                  {pt.retained === null
                    ? 'N/A'
                    : scoreText(pt.credit) + ' × ' + prob(pt.accept) + ' ≈ ' + pct(pt.retained)}
                </strong>
              </div>
            </div>
          </section>
          <section className="panel case-controls">
            {isFixed(c) ? (
              <Range
                label="Review slots"
                value={c.slots}
                max={panel.papers.length}
                unit={' / ' + panel.papers.length}
                onChange={(slots) => update({ slots })}
              />
            ) : (
              <Range label="Review budget" value={c.budget} onChange={(budget) => update({ budget })} />
            )}
            <p>
              {nameRegime(study, c.regime)} · {c.prior}% assumed sabotage · {modeLabels[c.mode]} ·{' '}
              {selectionLabels[c.select]}
            </p>
            <button className="text-btn" onClick={back}>
              <ArrowLeft size={14} />
              Change scenario in budget lab
            </button>
          </section>
        </div>
      </div>
      <div className="case-nav">
        <button
          className="button"
          onClick={() => {
            pick(panel.papers[(index - 1 + panel.papers.length) % panel.papers.length])
          }}
        >
          <ArrowLeft size={15} /> Previous paper
        </button>
        <span>
          {index + 1} / {panel.papers.length}
        </span>
        <button
          className="button"
          onClick={() => {
            pick(panel.papers[(index + 1) % panel.papers.length])
          }}
        >
          Next paper <ArrowRight size={15} />
        </button>
      </div>
    </>
  )
}
