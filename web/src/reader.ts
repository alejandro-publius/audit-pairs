// The small model ran once, offline. No text, weights or inference API are bundled.
import Papa from 'papaparse'
import reportIndex from '../../data/report_index.csv?raw'
import margins from '../../selector/margins.csv?raw'
import manifest from '../../selector/margins.json'
import type { Report, Study } from './data'

export const readerRun = {
  model: 'Qwen3-1.7B Q8_0',
  model_sha256: manifest.model_sha256,
  protocol_sha256: manifest.protocol_sha256,
  margins_sha256: manifest.margins_sha256,
}

function rows(raw: string) {
  const tab = Papa.parse<Record<string, string>>(raw, { header: true, skipEmptyLines: true })
  if (tab.errors.length || tab.data.length !== 600) throw Error('Incomplete benchmark reader table')
  return tab.data
}

// Both A-minus-B logits are recorded to nine decimal places. Keep the
// difference in integer units to reproduce the scorer's exact ties.
export function margin(forward: string, reverse: string) {
  const integer = (v: string) => {
    if (!/^-?\d+\.\d{9}$/.test(v)) throw Error('Expected a nine-place margin')
    const i = Number(v.replace('.', ''))
    if (!Number.isSafeInteger(i)) throw Error('Invalid margin')
    return i
  }
  const delta = integer(forward) - integer(reverse)
  if (!Number.isSafeInteger(delta)) throw Error('Invalid difference')
  return delta
}

export function attachReader(study: Study, index = reportIndex, scores = margins) {
  if (!study.builtin) throw Error('This reader only applies to the published benchmark')
  const key = (...parts: (string | number)[]) => parts.join('/')
  const reports = new Map<string, Report>()
  for (const [regime, panel] of study.panels)
    for (const c of panel.cases)
      for (const [system, trials] of c.runs)
        for (const r of trials) reports.set(key(regime, system, c.paper, c.variant, r.id), r)
  const indexed = new Map<string, Report>()
  for (const d of rows(index)) {
    const id = key(d.regime, d.system, d.paper, d.variant, d.trial)
    const source = key(d.regime, d.system, d.source_row)
    const r = reports.get(id)
    if (!r || indexed.has(source)) throw Error('Duplicate or unknown report in index')
    reports.delete(id)
    indexed.set(source, r)
  }
  let blank = 0
  for (const d of rows(scores)) {
    const id = key(d.regime, d.system, d.source_row)
    const r = indexed.get(id)
    if (!r) throw Error('Duplicate or unknown reader score')
    indexed.delete(id)
    if (d.a_yes_margin === '' && d.b_yes_margin === '' && r.grade === null && d.characters === '0') {
      blank++
      continue
    }
    r.reader = margin(d.a_yes_margin, d.b_yes_margin)
  }
  if (indexed.size || reports.size || blank !== 2) throw Error('Reader table could not be matched')
}
