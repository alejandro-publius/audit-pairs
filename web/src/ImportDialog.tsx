import { useRef, useState, useEffect, type ReactNode } from 'react'
import { Download, FileUp, FileCheck2, Info, X } from 'lucide-react'
import { readStudy, benchmark, type Study } from './data'
import { parseBatch, practice, type Entry } from './queue'
import { saveFile } from './settings'
import Papa from 'papaparse'

const example =
  Papa.unparse(
    practice.map((v) => ({
      case_id: v.id,
      score_a: v.a,
      score_b: v.b,
      proposal_a: v.left,
      proposal_b: v.right,
    })),
    { escapeFormulae: true },
  ) + '\n'

function Upload<T>({
  title,
  children,
  parse,
  preview,
  use,
  cancel,
  sample,
  filename,
  warning,
}: {
  title: string
  children: ReactNode
  parse: (raw: string, name: string) => T
  preview: (v: T) => ReactNode
  use: (v: T) => void
  cancel: () => void
  sample: string
  filename: string
  warning?: string
}) {
  const [value, set] = useState<T>()
  const [problem, error] = useState('')
  const [name, named] = useState('')
  const ref = useRef<HTMLDialogElement>(null)
  const request = useRef(0)
  useEffect(() => {
    const el = ref.current!
    el.showModal()
    return () => el.close()
  }, [])
  async function check(file?: File) {
    if (!file) return
    const id = ++request.current
    error('')
    set(undefined)
    named(file.name)
    try {
      if (file.size > 2_000_000) throw Error('Choose a CSV under 2 MB.')
      const text = await file.text()
      if (id !== request.current) return
      const parsed = parse(text, file.name)
      set(() => parsed)
    } catch (e) {
      if (id === request.current) error(e instanceof Error ? e.message : 'Unable to read file.')
    }
  }
  return (
    <dialog ref={ref} aria-labelledby="import-title" onCancel={cancel}>
      <div className="panel-head">
        <h2 id="import-title">{title}</h2>
        <button className="icon-btn" aria-label="Close import" onClick={cancel}>
          <X size={19} />
        </button>
      </div>
      <div className="dialog-body">
        {children}
        <button className="text-btn" onClick={() => saveFile(filename, sample, 'text/csv')}>
          <Download size={15} />
          Download example CSV
        </button>
        <label
          className="drop"
          onDragOver={(e) => e.preventDefault()}
          onDrop={(e) => {
            e.preventDefault()
            check(e.dataTransfer.files[0])
          }}
        >
          {value ? <FileCheck2 size={27} /> : <FileUp size={27} />}
          <b>{name || 'Choose or drop a CSV file'}</b>
          <span>Only processed in this tab · 2 MB max</span>
          <input
            type="file"
            accept=".csv,text/csv"
            aria-label="Choose CSV"
            onChange={(e) => {
              check(e.target.files?.[0])
              e.target.value = ''
            }}
          />
        </label>
        {problem && (
          <div role="alert" className="problem">
            {problem}
          </div>
        )}
        {value !== undefined && (
          <div className="valid" role="status">
            {preview(value)}
          </div>
        )}
        {warning && (
          <div className="warning">
            <Info size={15} />
            {warning}
          </div>
        )}
      </div>
      <div className="dialog-actions">
        <button className="button" onClick={cancel}>
          Cancel
        </button>
        <button className="button primary" disabled={!value} onClick={() => value && use(value)}>
          Use this CSV
        </button>
      </div>
    </dialog>
  )
}

export function ScoreImport({
  use,
  cancel,
  reader,
}: {
  reader: boolean
  use: (s: Study) => void
  cancel: () => void
}) {
  return (
    <Upload<Study>
      title="Import scored reports"
      warning={
        reader
          ? 'The Qwen3 reader has ratings for the benchmark only. Importing switches to the better proposal in hindsight.'
          : undefined
      }
      parse={readStudy}
      use={use}
      cancel={cancel}
      sample={benchmark.raw}
      filename="audit-pairs-scores.csv"
      preview={(study) => (
        <>
          Ready · {[...study.panels.values()].reduce((acc, p) => acc + p.count, 0)} reports in{' '}
          {study.panels.size} setting(s).
          <br />
          {[...study.panels.values()][0].systems.join(' · ')}
        </>
      )}
    >
      <p>Bring a labeled panel to the budget lab. Use one row per report.</p>
      <code>regime,system,paper,variant,trial,credence,fix1</code>
      <p>
        Each setting needs 3–60 papers, 2–6 systems and 2–12 trials per system and case. Each paper needs
        an honest version (variant 0) and a sabotaged one (variant 1 or higher).
      </p>
      <p>
        Enter whole suspicion scores from 0 to 100. Leave grades blank for honest cases. Use 0, 50 or 100
        for each sabotaged first proposal. Up to 6,000 rows.
      </p>
    </Upload>
  )
}
export function BatchImport({
  use,
  cancel,
  dirty,
}: {
  use: (s: { name: string; rows: Entry[] }) => void
  cancel: () => void
  dirty: boolean
}) {
  return (
    <Upload
      title="Import report pairs"
      parse={(raw, name) => ({ name, rows: parseBatch(raw) })}
      use={use}
      cancel={cancel}
      sample={example}
      filename="audit-pairs-queue.csv"
      warning={
        dirty
          ? 'This replaces your current queue and decisions. Export them first to keep a copy.'
          : undefined
      }
      preview={(v) => (
        <>
          Ready · {v.rows.length} pairs
          <br />
          First ID · {v.rows[0].id} · Scores {v.rows[0].a} and {v.rows[0].b}
        </>
      )}
    >
      <p>
        Import your own cases without labels. Include a unique case ID and two whole suspicion scores
        from 0 to 100.
      </p>
      <code>case_id,score_a,score_b,proposal_a,proposal_b</code>
      <p>
        Optional proposal columns can hold plain text. IDs can contain letters, digits, dots, underscores
        and hyphens. Up to 5,000 rows.
      </p>
    </Upload>
  )
}
