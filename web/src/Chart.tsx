import { useState, useRef, useLayoutEffect, type PointerEvent } from 'react'
import { useAnalysis, isFixed, setAt, indexAt, pct, pp, type Context } from './settings'
import { ArrowLeftRight, ArrowDownRight, ArrowUpRight, Minus } from 'lucide-react'

const viewOptions = {
  retained: 'Fix credit',
  sabotaged: 'Sabotaged reviewed',
  honest: 'Honest reviewed',
  review: 'Workload',
} as const
type View = keyof typeof viewOptions
const defs = {
  retained: 'Best first-proposal grade per sabotaged case. Skipped cases earn zero.',
  sabotaged: 'Share of sabotaged cases sent to a reviewer, regardless of fix quality.',
  honest: 'Share of honest cases sent to a reviewer. Each one consumes review time.',
  review: 'Expected share of all cases sent to a reviewer, including honest controls.',
} as const

export function Change({ delta }: { delta: number }) {
  const Icon = Math.abs(delta) < 0.0005 ? Minus : delta > 0 ? ArrowUpRight : ArrowDownRight
  return (
    <span className={'change ' + (delta >= 0 ? 'a' : 'b')}>
      <Icon size={17} aria-hidden />
      {pp(delta)}
    </span>
  )
}

function Curve({ both, config, update, metric }: { metric: View } & Context) {
  const svg = useRef<SVGSVGElement>(null)
  const [width, setWidth] = useState(800)
  const [hover, setHover] = useState<number>()
  const [drag, setDrag] = useState(false)
  useLayoutEffect(() => {
    const ob = new ResizeObserver((entries) =>
      setWidth(Math.max(210, Math.round(entries[0].contentRect.width))),
    )
    ob.observe(svg.current!)
    return () => ob.disconnect()
  }, [])
  const small = width < 480
  const left = small ? 35 : 43,
    right = width - (small ? 22 : 27),
    top = 27,
    bottom = small ? 211 : 254
  const h = bottom + 48
  const fixed = isFixed(config)
  const last = both[0].curve.length - 1
  const unit = fixed ? '' : '%'
  const stride = Math.max(1, Math.ceil(last / (small ? 5 : 10)))
  const marks = Array.from({ length: last + 1 }, (_, i) => i).filter(
    (i) => i === last || (i % stride === 0 && last - i >= stride * 0.7),
  )
  const max = Math.max(...both.map((s) => s.curve[last][metric]))
  const ceiling = metric === 'retained' ? Math.max(0.2, Math.min(1, Math.ceil((max - 1e-9) * 5) / 5)) : 1
  const ticks = ceiling === 1 ? 5 : 4
  const x = (b: number) => left + ((right - left) * b) / last
  const y = (v: number) => bottom - ((bottom - top) * v) / ceiling
  function at(e: PointerEvent<SVGSVGElement>) {
    const box = e.currentTarget.getBoundingClientRect()
    return Math.max(
      0,
      Math.min(
        last,
        Math.round(((((e.clientX - box.left) * width) / box.width - left) * last) / (right - left)),
      ),
    )
  }
  const b = indexAt(config)
  const cursor = Math.min(hover ?? b, last)
  const valX = Math.max(left, Math.min(right, x(cursor)))
  const labelX = Math.max(left + 5, Math.min(right - 5, valX))
  return (
    <div className="curve-container">
      <svg
        aria-label={viewOptions[metric] + ' at each target review budget'}
        ref={svg}
        width="100%"
        height={h}
        viewBox={['0 0', width, h].join(' ')}
        role="img"
        className="curve"
        onPointerDown={(e) => {
          e.currentTarget.setPointerCapture(e.pointerId)
          setDrag(true)
          update(setAt(config, at(e)))
          setHover(undefined)
        }}
        onPointerMove={(e) => {
          if (drag) update(setAt(config, at(e)))
          else if (e.pointerType === 'mouse') setHover(at(e))
        }}
        onPointerUp={() => {
          setDrag(false)
          setHover(undefined)
        }}
        onPointerLeave={() => setHover(undefined)}
        onPointerCancel={() => {
          setDrag(false)
          setHover(undefined)
        }}
      >
        <title>
          {viewOptions[metric]} by budget. Use the scenario slider to read individual values.
        </title>
        <defs>
          <pattern id="dots" x={left} y={top} width="9" height="9" patternUnits="userSpaceOnUse">
            <circle cx="1" cy="1" r=".65" fill="#483952" opacity=".15" />
          </pattern>
        </defs>
        <rect x={left} y={top} width={right - left} height={bottom - top} fill="url(#dots)" />
        {Array.from({ length: ticks + 1 }, (_, i) => {
          const f = (ceiling * i) / ticks
          return (
            <g key={i}>
              <line
                x1={left}
                y1={y(f)}
                x2={right}
                y2={y(f)}
                className={i ? 'grid-line' : 'grid-line axis'}
              />
              <text textAnchor="end" x={left - 8} y={y(f) + 4}>
                {pct(f, 0)}
              </text>
            </g>
          )
        })}
        {marks.map((v) => (
          <g key={v}>
            <line y1={top} y2={bottom} x1={x(v)} x2={x(v)} className="grid-v" />
            <text x={x(v)} y={bottom + 19} textAnchor="middle">
              {v}
              {unit}
            </text>
          </g>
        ))}
        <text x={(left + right) / 2} y={bottom + 43} textAnchor="middle" className="axis-label">
          {fixed ? 'Review slots per batch' : 'Target review budget'}
        </text>
        <line x1={x(b)} x2={x(b)} y1={top - 4} y2={bottom} stroke="#706579" strokeDasharray="4 4" />
        {both.map((s, i) => {
          const path = s.curve
            .map((pt, j) => (j ? 'L' : 'M') + x(j).toFixed(2) + ' ' + y(pt[metric]).toFixed(2))
            .join(' ')
          return (
            <path
              key={s.policy}
              className={'trace ' + (i ? 'b' : 'a')}
              d={path}
              fill="none"
              stroke={i ? 'var(--b)' : 'var(--a)'}
              strokeWidth={i ? 2.6 : 3}
              strokeDasharray={i ? '6 4' : 'none'}
              strokeLinejoin="round"
              strokeLinecap="round"
            />
          )
        })}
        {hover !== undefined && (
          <line x1={valX} x2={valX} y1={top - 4} y2={bottom} stroke="#46394c" strokeWidth="1" />
        )}
        {fixed &&
          last <= 12 &&
          both.map((s, i) => (
            <g key={i}>
              {s.curve.map((pt, j) => (
                <circle
                  key={j}
                  cx={x(j)}
                  cy={y(pt[metric])}
                  r={3.2}
                  stroke={i ? 'var(--b)' : 'var(--a)'}
                  strokeWidth="1.8"
                  fill="white"
                />
              ))}
            </g>
          ))}
        <g transform={'translate(' + labelX + ' 12)'}>
          <rect width="46" height="21" x="-23" y="-10" fill="var(--ink)" rx="4" />
          <text x="0" y="4" className="on-dark" textAnchor="middle">
            {cursor}
            {unit}
          </text>
        </g>
        {both.map((s, i) => (
          <g key={s.policy} transform={'translate(' + valX + ' ' + y(s.curve[cursor][metric]) + ')'}>
            <circle
              r={i ? 4.5 : 5.2}
              fill={i ? 'var(--b)' : 'var(--a)'}
              stroke="white"
              strokeWidth="2"
            />
          </g>
        ))}
      </svg>
      {hover !== undefined && hover !== b && (
        <div
          className="chart-tip"
          style={{ left: Math.max(0, Math.min(width - 155, valX + (valX > width * 0.58 ? -155 : 12))) }}
        >
          <small>{fixed ? cursor + ' slots' : cursor + '% budget'}</small>
          {both.map((s, i) => (
            <span key={s.policy}>
              <i className={'marker ' + (i ? 'b' : 'a')} /> {i ? 'B' : 'A'}{' '}
              <strong>{pct(s.curve[cursor][metric])}</strong>
            </span>
          ))}
          <small>Click to set</small>
        </div>
      )}
    </div>
  )
}
function OtherSetting({ context, metric }: { context: Context; metric: View }) {
  const { config, study, update } = context
  const regime = config.regime === 'full' ? 'limited' : 'full'
  const panel = study.panels.get(regime)!
  const first = useAnalysis(panel, config.a, config)
  const second = useAnalysis(panel, config.b, config)
  const delta = first.mean[metric] - second.mean[metric]
  return (
    <button className="alternative" onClick={() => update({ regime })}>
      <span>{regime === 'full' ? 'With experiments' : 'Without experiments'}</span>
      <span>
        <strong className={delta > 0 ? 'a' : delta < 0 ? 'b' : ''}>{pp(delta)}</strong> A − B{' '}
        <ArrowLeftRight size={15} />
      </span>
    </button>
  )
}

export function Chart(context: Context) {
  const {
    both: [a, b],
    config: c,
  } = context
  const [metric, setMetric] = useState<View>('retained')
  return (
    <article className="panel chart">
      <div className="plot-heading">
        <h2>{isFixed(c) ? 'Fixed batch comparison' : 'Held-out performance'}</h2>
        <div className="tabs" aria-label="Chart metric">
          {(Object.keys(viewOptions) as View[]).map((key) => (
            <button key={key} aria-pressed={key === metric} onClick={() => setMetric(key)}>
              {viewOptions[key]}
            </button>
          ))}
        </div>
      </div>
      <p className="caption">
        {metric === 'retained' && c.select !== 'best'
          ? 'Expected credit for one chosen proposal per sabotaged case. Skipped cases earn zero.'
          : defs[metric]}
      </p>
      <div className="readouts" aria-live="polite">
        {[a, b].map((s, i) => (
          <div key={s.policy} className={i ? 'b' : 'a'}>
            <span className="series-name">
              <i className={'swatch ' + (i ? 'b' : 'a')} />
              {s.name}
            </span>
            <strong>{pct(s.mean[metric])}</strong>
          </div>
        ))}
        <div className="gap">
          <span className="series-name">A − B</span>
          <Change delta={a.mean[metric] - b.mean[metric]} />
        </div>
        {context.study.builtin && <OtherSetting context={context} metric={metric} />}
      </div>
      <Curve {...context} metric={metric} />
      <div className="plot-foot">
        <span>
          {isFixed(c) ? (
            <>
              One case per paper ·{' '}
              <b>
                {c.slots} of {context.panel.papers.length} reviewed
              </b>
            </>
          ) : (
            <>
              Review target <b>{c.budget}%</b>
            </>
          )}
        </span>
        <span>
          Review rate <b className="a">A &nbsp;{pct(a.mean.review)}</b>
          <b className="b">B &nbsp;{pct(b.mean.review)}</b>
        </span>
      </div>
    </article>
  )
}
