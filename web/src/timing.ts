// Evaluate a hypothetical improvement in proposal choice. The endpoints
// come from exact rank calculations, including the fixed subset size.
import data from '../../results/timing.json'

export const systems = {
  mix: 'Mix auditors',
  repeat: 'Repeat one',
  'gemini+gemini': 'Gemini twice',
} as const
export const regimes = { full: 'Experiments allowed', limited: 'No experiments' } as const
export type TimingConfig = {
  regime: keyof typeof regimes
  policy: keyof typeof systems
  recover: number
}
export const timingDefaults: TimingConfig = { regime: 'full', policy: 'mix', recover: 0 }

export function readTiming(hash: string): TimingConfig {
  if (!/^#?timing(?:\?|$)/.test(hash)) return { ...timingDefaults }
  const params = new URLSearchParams(hash.split('?')[1])
  const s = params.get('policy')
  const v = params.get('recover') || ''
  return {
    regime: params.get('regime') === 'limited' ? 'limited' : 'full',
    policy: s && Object.hasOwn(systems, s) ? (s as TimingConfig['policy']) : 'mix',
    recover: /^(?:\d{1,2}|100)$/.test(v) ? Number(v) : 0,
  }
}
export function timingLink(c: TimingConfig) {
  const params = new URLSearchParams()
  if (c.regime !== 'full') params.set('regime', c.regime)
  if (c.policy !== 'mix') params.set('policy', c.policy)
  if (c.recover) params.set('recover', String(c.recover))
  return '#timing' + (params.size ? '?' + params : '')
}

type Point = (typeof data)['full']['mix']['best']['late']
export function compareTiming(c: TimingConfig) {
  const { suspicion, best, break_even } = data[c.regime][c.policy]
  const q = c.recover / 100
  const blend = (a: number, b: number) => (q === 1 ? b : a + q * (b - a))
  const point = (x: Point, y: Point) => ({
    honest: x.honest,
    sabotaged: x.sabotaged,
    first_only: x.first_only,
    retained: blend(x.retained, y.retained),
    routing_gain: x.routing_gain,
    choice_gain: blend(x.choice_gain, y.choice_gain),
  })
  const early = suspicion.early.map((v, m) => point(v, best.early[m]))
  const wait = point(suspicion.late, best.late)
  let omit: { paper: string; gap: number }[] = []
  if (c.policy === 'mix') {
    const a: Record<string, number> = data[c.regime].mix.suspicion.omit_gap
    const b: Record<string, number> = data[c.regime].mix.best.omit_gap
    omit = Object.keys(a).map((paper) => ({ paper, gap: blend(a[paper], b[paper]) }))
  }
  return {
    assumptions: { ...c, projects: 9, slots: 2, prevalence: 0.1, rank: 'max', ties: 'uniform' },
    wait,
    advance: early[2],
    gap: blend(suspicion.gap, best.gap),
    endpoints: [suspicion.gap, best.gap] as const,
    break_even,
    omit,
    early,
  }
}
export type TimingResult = ReturnType<typeof compareTiming>
