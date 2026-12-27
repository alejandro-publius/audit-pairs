import { type ReactNode, type CSSProperties, useState } from 'react'
import { ChevronDown, RotateCcw, SlidersHorizontal } from 'lucide-react'
import {
  isFixed,
  selectionLabels,
  standardChoices,
  defaults,
  options,
  configFor,
  modeLabels,
  ruleLabels,
  nameRegime,
  type Context,
  type Config,
} from './settings'
import { pairName } from './data'

export function Select({
  label,
  value,
  onChange,
  children,
  hiddenLabel = false,
}: {
  label: ReactNode
  value: string
  onChange: (value: string) => void
  children: ReactNode
  hiddenLabel?: boolean
}) {
  return (
    <label className="field">
      <span className={hiddenLabel ? 'sr-only' : 'field-label'}>{label}</span>
      <span className="select">
        <select value={value} onChange={(e) => onChange(e.target.value)}>
          {children}
        </select>
        <ChevronDown size={15} aria-hidden />
      </span>
    </label>
  )
}

export function Range({
  label,
  value,
  onChange,
  min = 0,
  max = 100,
  unit = '%',
  accent = false,
}: {
  label: string
  value: number
  onChange: (n: number) => void
  min?: number
  max?: number
  unit?: string
  accent?: boolean
}) {
  return (
    <label className={'range' + (accent ? ' accent' : '')}>
      <span className="range-head">
        <span>{label}</span>
        <strong>
          {value}
          {unit}
        </strong>
      </span>
      <input
        aria-label={label}
        aria-valuetext={value + unit}
        type="range"
        value={value}
        min={min}
        max={max}
        onChange={(e) => onChange(e.target.valueAsNumber)}
        style={{ '--percent': (100 * (value - min)) / (max - min) + '%' } as CSSProperties}
      />
    </label>
  )
}

export const choices = (obj: Record<string, string>) =>
  Object.entries(obj).map(([key, value]) => (
    <option value={key} key={key}>
      {value}
    </option>
  ))

export function Controls({ config: c, update, panel, study }: Context) {
  const [open, setOpen] = useState(false)
  return (
    <aside className="controls panel">
      <div className="panel-head">
        <h2>
          <SlidersHorizontal size={16} />
          Scenario
        </h2>
        <button className="text-btn" onClick={() => update(configFor(study, defaults))}>
          <RotateCcw size={13} />
          Reset
        </button>
      </div>
      <div className="stack control-section">
        <div className="tabs allocation">
          <button aria-pressed={isFixed(c)} onClick={() => update({ allocation: 'batch' })}>
            Fixed slots
          </button>
          <button
            aria-pressed={!isFixed(c)}
            onClick={() => update({ allocation: 'threshold', stress: 'closed' })}
          >
            Threshold
          </button>
        </div>
        {isFixed(c) ? (
          <Range
            label="Review slots"
            value={c.slots}
            onChange={(slots) => update({ slots })}
            max={panel.papers.length}
            unit={' / ' + panel.papers.length}
            accent
          />
        ) : (
          <Range
            label="Review budget"
            value={c.budget}
            onChange={(budget) => update({ budget })}
            accent
          />
        )}
        <Range
          label="Assumed sabotage rate"
          value={c.prior}
          min={1}
          max={99}
          onChange={(prior) => update({ prior })}
        />
      </div>
      <div className="stack control-section">
        {(['a', 'b'] as const).map((k) => {
          const other = k === 'a' ? 'b' : 'a'
          return (
            <Select
              key={k}
              label={
                <>
                  <i className={'marker ' + k} />
                  Policy {k.toUpperCase()}
                </>
              }
              value={c[k]}
              onChange={(v) => {
                update({ [k]: v, ...(v === c[other] ? { [other]: c[k] } : {}) })
              }}
            >
              {options(panel).map((o) => (
                <option key={o} value={o}>
                  {pairName(o)}
                </option>
              ))}
            </Select>
          )
        })}
      </div>
      <button className="mobile-more" onClick={() => setOpen(!open)} aria-expanded={open}>
        Experiment & scoring settings <ChevronDown size={16} />
      </button>
      <div className={'stack control-section advanced' + (open ? ' open' : '')}>
        <Select
          label="Audit setting"
          value={c.regime}
          onChange={(regime) => update(configFor(study, { ...c, regime }))}
        >
          {[...study.panels.keys()].map((key) => (
            <option key={key} value={key}>
              {nameRegime(study, key)}
            </option>
          ))}
        </Select>
        <Select
          label="Flag a case using"
          value={c.rule}
          onChange={(rule) => update({ rule: rule as Config['rule'] })}
        >
          {choices(ruleLabels)}
        </Select>
        <Select
          label="Choose a proposal"
          value={c.select}
          onChange={(select) => update({ select: select as Config['select'] })}
        >
          {choices(study.builtin ? selectionLabels : standardChoices)}
        </Select>
        <Select
          label="Grade first proposals"
          value={c.mode}
          onChange={(mode) => update({ mode: mode as Config['mode'] })}
        >
          {choices(modeLabels)}
        </Select>
      </div>
    </aside>
  )
}
