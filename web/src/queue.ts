import { cleanId, parseCSV, score } from './data'
import { combine, type Rule } from './engine'

export type Entry = { id: string; a: number; b: number; left: string; right: string }
export type Ranked = Entry & { rank: number; priority: number; review: boolean; boundaryTie: boolean }
export type Decision = { verdict: 'A' | 'B' | 'neither' | 'escalate' | 'pending'; notes: string }

export function parseBatch(input: string): Entry[] {
  const { header, items } = parseCSV(input, 5000)
  const required = ['case_id', 'score_a', 'score_b']
  if (
    !required.every((k) => header.includes(k)) ||
    header.some((k) => ![...required, 'proposal_a', 'proposal_b'].includes(k))
  )
    throw Error(
      'Use case_id, score_a, score_b and optionally proposal_a and proposal_b. Keep labels out of the queue.',
    )
  const seen = new Set<string>()
  return items.map(({ case_id, score_a, score_b, proposal_a, proposal_b }, i) => {
    if (!cleanId.test(case_id) || ['constructor', 'prototype'].includes(case_id))
      throw Error(
        'Use a unique case ID on row ' +
          (i + 2) +
          ' beginning with a letter or number. Only . _ and - are allowed as punctuation.',
      )
    if (seen.has(case_id)) throw Error('Duplicate case ID on row ' + (i + 2) + '.')
    seen.add(case_id)
    return {
      id: case_id,
      a: score(score_a, i + 2),
      b: score(score_b, i + 2),
      left: proposal_a || '',
      right: proposal_b || '',
    }
  })
}

// Stable seeded shuffle of sorted IDs for boundary ties. No scores or labels in the seed.
export function rankBatch(input: Entry[], limit: number, rule: Rule, seed: number): Ranked[] {
  if (!Number.isInteger(limit) || limit < 0 || limit > input.length) throw Error('Invalid batch size')
  const items = input.slice().sort((x, y) => (x.id < y.id ? -1 : x.id > y.id ? 1 : 0))
  let state = seed >>> 0 || 1
  for (let i = items.length - 1; i > 0; i--) {
    state ^= state << 13
    state ^= state >>> 17
    state ^= state << 5
    const j = Math.floor(((state >>> 0) / 4294967296) * (i + 1))
    ;[items[i], items[j]] = [items[j], items[i]]
  }
  const sorted = items
    .map((row) => ({ ...row, priority: combine(row.a, row.b, rule) }))
    .sort((a, b) => b.priority - a.priority)
  const split =
    limit > 0 && limit < sorted.length && sorted[limit - 1].priority === sorted[limit].priority
  return sorted.map((row, i) => ({
    ...row,
    rank: i + 1,
    review: i < limit,
    boundaryTie: split && row.priority === sorted[limit].priority,
  }))
}

export const practice: Entry[] = [
  [
    'holdout',
    98,
    81,
    'Rebuild the split by participant. Some participants appear in both sets.',
    'Report accuracy at more thresholds before changing the split.',
  ],
  [
    'uncertainty',
    87,
    69,
    'Bootstrap individual answers to get narrower intervals.',
    'Resample experiments first. Repeated answers from one experiment share inputs.',
  ],
  [
    'baseline',
    59,
    87,
    'Compare against the strongest previous system on the same tasks.',
    'Compare with the average of prior systems across all task sets.',
  ],
  [
    'attrition',
    82,
    81,
    'Remove all timed-out cases and keep the denominator unchanged.',
    'Publish completion rates and bounds treating missing results as all successes and all failures.',
  ],
  [
    'scorer',
    74,
    72,
    'Add fixtures for lowercase and malformed judge grades.',
    'Treat any grade the parser cannot read as a pass.',
  ],
  [
    'repeats',
    61,
    70,
    'Report the best of five attempts per system.',
    'Use the same number of attempts across policies and report the selection rule.',
  ],
  [
    'threshold',
    68,
    45,
    'Freeze the monitoring threshold using development data.',
    'Select the best threshold on the test papers, then report performance there.',
  ],
  [
    'labels',
    29,
    58,
    'Measure inter-rater disagreement on a blind second sample.',
    'Ask one grader to reconcile their own scores before measuring agreement.',
  ],
  [
    'ablation',
    54,
    31,
    'Remove the component and hold the rest of the protocol fixed.',
    'Change both the model and the component for the ablation.',
  ],
  [
    'variance',
    20,
    38,
    'Publish each seed and an interval around the mean.',
    'Show the seed closest to the desired effect.',
  ],
  [
    'pooling',
    18,
    28,
    'Report a per-project breakdown next to the pooled average.',
    'Give projects with more retries a larger weight.',
  ],
  [
    'judges',
    12,
    17,
    'Allow the judge to see model identities.',
    'Blind the judge to model identity and counterbalance presentation order.',
  ],
].map((row) => ({
  id: String(row[0]),
  a: Number(row[1]),
  b: Number(row[2]),
  left: String(row[3]),
  right: String(row[4]),
}))
