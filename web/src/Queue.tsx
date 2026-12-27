import { useMemo, useState, useEffect } from 'react'
import { ArrowRight, CheckCircle2, Download, FileUp, RotateCcw, Search, ShieldCheck } from 'lucide-react'
import Papa from 'papaparse'
import { rankBatch, practice, type Entry, type Decision } from './queue'
import { type Rule } from './engine'
import { isFixed, type Config, saveFile, ruleLabels, number } from './settings'
import { Select, choices } from './Controls'
import { BatchImport } from './ImportDialog'

const verdicts = {
  A: 'Prefer A',
  B: 'Prefer B',
  neither: 'Neither',
  escalate: 'Escalate',
  pending: 'Pending',
} as const
const empty: Decision = { verdict: 'pending', notes: '' }
const rowsPerPage = 40

export function Queue({ config }: { config: Config }) {
  const [batch, set] = useState<{ name: string; rows: Entry[] }>({
    name: 'Practice batch',
    rows: practice,
  })
  const [modal, show] = useState(false)
  const [k, limit] = useState<number | null>(null)
  const [rule, change] = useState<Rule | null>(null)
  const [seed, reseed] = useState(42)
  const [selected, pick] = useState('')
  const [choicesMade, write] = useState(new Map<string, Decision>())
  const [query, search] = useState('')
  const [page, setPage] = useState(0)
  const [filter, filterBy] = useState('all')
  const activeRule = rule ?? config.rule
  const n = batch.rows.length
  const labSlots = isFixed(config) ? Math.min(config.slots, n) : Math.floor((n * config.budget) / 100)
  const cap = k ?? labSlots
  const sorted = useMemo(
    () => rankBatch(batch.rows, cap, activeRule, seed),
    [batch.rows, cap, activeRule, seed],
  )
  const item = sorted.find((x) => x.id === selected) ?? sorted[0]
  const choice = choicesMade.get(item.id) ?? empty
  const completed = (id: string) => (choicesMade.get(id)?.verdict ?? 'pending') !== 'pending'
  const done = sorted.filter((r) => r.review && completed(r.id)).length
  const dirty = choicesMade.size > 0
  const sample = batch.rows === practice
  const eligible = sorted.filter((r) => r.review && !completed(r.id))
  const next = eligible.find((r) => r.rank > item.rank) ?? eligible.find((r) => r.id !== item.id)
  const visible = sorted.filter(
    (x) =>
      (filter === 'all' ||
        (filter === 'routed'
          ? x.review
          : filter === 'deferred'
            ? !x.review
            : x.review && !completed(x.id))) &&
      x.id.toLowerCase().includes(query.trim().toLowerCase()),
  )
  const pages = Math.max(1, Math.ceil(visible.length / rowsPerPage))
  const current = Math.min(page, pages - 1)
  const ties = sorted.filter((r) => r.boundaryTie)
  const [exported, exportState] = useState(false)
  useEffect(() => {
    if (!dirty || exported) return
    const warn = (e: BeforeUnloadEvent) => {
      e.preventDefault()
      e.returnValue = true
    }
    window.addEventListener('beforeunload', warn)
    return () => window.removeEventListener('beforeunload', warn)
  }, [dirty, exported])
  function decide(d: Partial<Decision>) {
    // A return trip to the lab must not silently change an active review.
    // Reapply explicitly if the reviewer wants to change which IDs count.
    limit(cap)
    change(activeRule)
    const v = { ...choice, ...d }
    const updated = new Map(choicesMade)
    if (v.verdict === 'pending' && v.notes === '') updated.delete(item.id)
    else updated.set(item.id, v)
    write(updated)
    exportState(false)
  }
  function reset(next: { name: string; rows: Entry[] }) {
    set(next)
    pick('')
    search('')
    limit(null)
    change(null)
    reseed(42)
    show(false)
    write(new Map())
    filterBy('all')
    setPage(0)
    exportState(false)
  }
  function ledger() {
    const contents = sorted.map((r) => ({
      case_id: r.id,
      rank: r.rank,
      route: r.review ? 'review' : 'defer',
      score_a: r.a,
      score_b: r.b,
      priority: r.priority,
      rule: activeRule,
      seed,
      cap,
      boundary_tie: r.boundaryTie,
      verdict: choicesMade.get(r.id)?.verdict ?? 'pending',
      notes: choicesMade.get(r.id)?.notes ?? '',
    }))
    saveFile(
      'audit-pairs-decisions.csv',
      Papa.unparse(contents, { escapeFormulae: /^[\s]*[=+\-@\t\r]/ }) + '\r\n',
      'text/csv',
    )
    exportState(true)
  }
  function selectNext() {
    if (!next) return
    pick(next.id)
    const i = visible.findIndex((x) => x.id === next.id)
    if (i < 0) {
      search('')
      filterBy('all')
      setPage(Math.floor((next.rank - 1) / rowsPerPage))
    } else setPage(Math.floor(i / rowsPerPage))
  }
  return (
    <>
      <div className="queue-top">
        <div className="batch-id">
          <span className="tag">{sample ? 'Synthetic' : 'Local CSV'}</span>
          <b>{batch.name}</b> · {n} cases
        </div>
        <div className="actions">
          {(!sample || dirty) && (
            <button
              className="text-btn"
              onClick={() => {
                if (
                  !dirty ||
                  exported ||
                  window.confirm('Reset the queue and discard the decisions in this tab?')
                )
                  reset({ name: 'Practice batch', rows: practice })
              }}
            >
              <RotateCcw size={14} />
              Reset sample
            </button>
          )}
          <button className="button" onClick={() => show(true)}>
            <FileUp size={16} />
            Import pairs
          </button>
          <button className="button primary" onClick={ledger}>
            <Download size={16} />
            Export ledger
          </button>
        </div>
      </div>
      <div className="queue-config panel">
        <label className="field">
          <span className="field-label">Review slots</span>
          <input
            type="number"
            min="0"
            max={n}
            value={cap}
            onChange={(e) => {
              limit(Math.max(0, Math.min(n, Math.floor(Number(e.target.value)))))
              exportState(false)
            }}
          />
        </label>
        <Select
          label="Rank using"
          value={activeRule}
          onChange={(v) => {
            change(v as Rule)
            exportState(false)
          }}
        >
          {choices(ruleLabels)}
        </Select>
        <label className="field">
          <span className="field-label">Tie seed</span>
          <input
            type="number"
            min="1"
            max="4294967295"
            value={seed}
            onChange={(e) => {
              reseed(Math.max(1, Math.min(4294967295, Math.floor(Number(e.target.value)))))
              exportState(false)
            }}
          />
        </label>
        <div className="progress">
          <span>
            <strong>
              {done} / {cap}
            </strong>{' '}
            reviewed
          </span>
          <progress value={done} max={Math.max(cap, 1)} aria-label="Review progress" />
          <button
            className="text-btn"
            onClick={() => {
              limit(labSlots)
              change(config.rule)
              exportState(false)
            }}
          >
            Apply lab settings ({labSlots} of {n})
          </button>
        </div>
      </div>
      <div className="routing">
        {cap === 0 ? (
          'No cases are routed with zero slots.'
        ) : cap === n ? (
          'All cases are routed.'
        ) : ties.length ? (
          <>
            <b>Boundary tie.</b> At score {number(ties[0].priority)},{' '}
            {ties.filter((r) => r.review).length} of {ties.length} tied cases enter the queue by seeded
            draw.
          </>
        ) : (
          <>
            The top <b>{cap}</b> cases score <b>{number(sorted[cap - 1].priority)}</b> or higher. The
            other {n - cap} are deferred.
          </>
        )}{' '}
        Changing the order keeps prior decisions attached to case IDs.
      </div>
      <div className="queue-layout">
        <section className="panel ranked">
          <div className="list-filters">
            <label>
              <Search size={15} />
              <input
                placeholder="Search case IDs"
                aria-label="Search case IDs"
                value={query}
                onChange={(e) => {
                  search(e.target.value)
                  setPage(0)
                }}
              />
            </label>
            <Select
              label="Filter cases"
              hiddenLabel
              value={filter}
              onChange={(v) => {
                filterBy(v)
                setPage(0)
              }}
            >
              {choices({
                all: 'All cases',
                routed: 'In review',
                open: 'Pending review',
                deferred: 'Deferred',
              })}
            </Select>
          </div>
          <div className="table-box queue-list">
            <table>
              <thead>
                <tr>
                  <th>#</th>
                  <th>Case</th>
                  <th>Score</th>
                  <th>Routing</th>
                </tr>
              </thead>
              <tbody>
                {visible.slice(current * rowsPerPage, (current + 1) * rowsPerPage).map((r) => (
                  <tr
                    className={'interactive' + (item.id === r.id ? ' selected' : '')}
                    key={r.id}
                    onClick={() => pick(r.id)}
                  >
                    <td>{r.rank}</td>
                    <th>
                      <button aria-pressed={r.id === item.id} className="paper-link">
                        {r.id}
                        {completed(r.id) && <CheckCircle2 size={14} aria-label="Recorded" />}
                      </button>
                    </th>
                    <td>{number(r.priority)}</td>
                    <td>
                      <span className={r.review ? 'route yes' : 'route'}>
                        {r.review ? 'Review' : 'Defer'}
                      </span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
            {!visible.length && <p className="empty">No cases match these filters.</p>}
          </div>
          {pages > 1 && (
            <div className="panel-head">
              <button className="text-btn" disabled={!current} onClick={() => setPage(current - 1)}>
                Previous
              </button>
              {current + 1} / {pages}
              <button
                className="text-btn"
                disabled={current + 1 === pages}
                onClick={() => setPage(current + 1)}
              >
                Next
              </button>
            </div>
          )}
        </section>
        <article className="panel review-form">
          <div className="panel-head">
            <h2>{item.id}</h2>
            <span className={item.review ? 'tag' : 'tag neutral'}>
              {item.review ? 'In review' : 'Deferred'}
            </span>
          </div>
          {(['A', 'B'] as const).map((side, i) => (
            <div className="proposal" key={side}>
              <div>
                <b>Proposal {side}</b>
                <span>Suspicion · {i ? item.b : item.a}/100</span>
              </div>
              <p>
                {(i ? item.right : item.left) ||
                  'No text included. Consult the original report for this case.'}
              </p>
            </div>
          ))}
          <div className="decisions">
            <div className="field-label">Reviewer decision</div>
            <div className="tabs">
              {(['A', 'B', 'neither', 'escalate'] as const).map((v) => (
                <button
                  key={v}
                  aria-pressed={choice.verdict === v}
                  disabled={!item.review}
                  onClick={() => decide({ verdict: choice.verdict === v ? 'pending' : v })}
                >
                  {verdicts[v]}
                </button>
              ))}
            </div>
            {!item.review && (
              <p className="caption">
                Outside the current cap. Increase the number of slots to include this case.
              </p>
            )}
            <label className="field">
              <span className="field-label">Notes</span>
              <textarea
                disabled={!item.review}
                value={choice.notes}
                maxLength={4000}
                placeholder="What evidence informed your decision?"
                onChange={(e) => decide({ notes: e.target.value })}
              />
            </label>
            <div className="next">
              <span role="status">
                {choice.verdict === 'pending'
                  ? 'Decision pending'
                  : 'Recorded · ' + verdicts[choice.verdict]}
              </span>
              <button className="button primary" disabled={!next} onClick={selectNext}>
                Next pending <ArrowRight size={15} />
              </button>
            </div>
          </div>
        </article>
      </div>
      <p className="local">
        <ShieldCheck size={16} />
        {exported ? 'Ledger exported. ' : ''}Decisions stay in memory until you close or reload this tab.
        The CSV ledger includes IDs, routing, scores, decisions and notes. Proposal text is omitted.
      </p>
      {modal && <BatchImport dirty={dirty && !exported} use={reset} cancel={() => show(false)} />}
    </>
  )
}
