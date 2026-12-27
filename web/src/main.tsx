import { createRoot } from 'react-dom/client'
import { useEffect, useState } from 'react'
import { ArrowUpRight, Check, Database, Download, FileUp, Link2, RotateCcw } from 'lucide-react'
import '@fontsource/instrument-serif/latin-400-italic.css'
import '@fontsource/ibm-plex-mono/latin-500.css'
import './styles.css'
import { benchmark, type Study } from './data'
import {
  defaultFocus,
  focusFromLink,
  configFor,
  exportRun,
  fromLink,
  project,
  sections,
  saveFile,
  toLink,
  useAnalysis,
  type Config,
  type Context,
  type Section,
} from './settings'
import { resource } from './resources'
import { Reader } from './Reader'
import { readPlacement, placementLink, placementExport } from './placement'
import { Timing } from './Timing'
import { compareTiming, readTiming, timingLink } from './timing'
import { Lab } from './Lab'
import { Cases } from './Cases'
import { Queue } from './Queue'
import { Methods } from './Methods'
import { ScoreImport } from './ImportDialog'

function Logo() {
  return (
    <svg width="38" height="35" viewBox="0 0 38 35" fill="none" aria-hidden="true">
      <defs>
        <pattern
          id="hachure"
          width="3.3"
          height="3.3"
          patternUnits="userSpaceOnUse"
          patternTransform="rotate(30)"
        >
          <rect width="1.7" height="3.3" fill="#6445ae" />
        </pattern>
        <clipPath id="lens">
          <circle cx="13" cy="17.5" r="11.8" />
        </clipPath>
      </defs>
      <circle cx="24.6" cy="17.5" r="11.8" stroke="var(--ink)" strokeWidth="2.15" fill="#f3dcc7" />
      <circle cx="13" cy="17.5" r="11.8" stroke="var(--ink)" strokeWidth="2.15" fill="#e3dbff" />
      <circle
        cx="24.6"
        cy="17.5"
        r="11.8"
        stroke="var(--ink)"
        strokeWidth="2.15"
        fill="url(#hachure)"
        clipPath="url(#lens)"
      />
    </svg>
  )
}
const descriptions = {
  lab: 'How much fix credit survives when you can only review a fraction of cases?',
  reader: 'Should a small model decide which project to open or which fix to choose?',
  timing: 'With 11 reports and two review slots, when should a project get a second audit?',
  cases: 'Trace a paper’s score to the two reports that produced it.',
  queue: 'Choose how many cases to open. Inspect each proposal and record a decision.',
  method: 'How the benchmark, paired replay and review queue fit together.',
}
const titles = {
  lab: (
    <>
      Review <em>budget</em>
    </>
  ),
  reader: (
    <>
      A second <em>reader</em>
    </>
  ),
  timing: (
    <>
      Second <em>opinions</em>
    </>
  ),
  cases: (
    <>
      Case <em>explorer</em>
    </>
  ),
  queue: (
    <>
      Review <em>queue</em>
    </>
  ),
  method: (
    <>
      Study <em>methods</em>
    </>
  ),
}
const initial = fromLink(location.hash)
function App() {
  const [reader, setReader] = useState(() => readPlacement(location.hash))
  const [timing, setTiming] = useState(() => readTiming(location.hash))
  const [section, navigate] = useState<Section>(initial.section)
  const [config, configure] = useState(
    initial.section === 'timing' || initial.section === 'reader' ? fromLink('').config : initial.config,
  )
  const [study, replace] = useState(benchmark)
  const [focus, select] = useState(() => focusFromLink(location.hash))
  const [upload, show] = useState(false)
  const [copied, setCopied] = useState(false)
  const [error, message] = useState('')
  const panel = study.panels.get(config.regime)!
  const a = useAnalysis(panel, config.a, config),
    b = useAnalysis(panel, config.b, config)
  const context: Context = {
    config,
    study,
    panel,
    both: [a, b],
    update: (delta) => configure((prev) => ({ ...prev, ...delta })),
  }
  const isStudy = section === 'lab' || section === 'cases'
  function use(s: Study, settings: Config = config) {
    const next = configFor(s, settings)
    replace(s)
    configure(next)
    show(false)
    select(s.builtin ? defaultFocus : { ...defaultFocus, paper: s.panels.get(next.regime)!.papers[0] })
  }
  function go(section: Section) {
    navigate(section)
    message('')
    window.scrollTo({ top: 0, behavior: 'instant' })
    document.getElementById('main')?.focus({ preventScroll: true })
  }
  useEffect(() => {
    document.title = sections[section] + ' · Audit Pairs'
    if (location.protocol !== 'file:') {
      history.replaceState(
        null,
        '',
        section === 'timing'
          ? timingLink(timing)
          : section === 'reader'
            ? placementLink(reader)
            : toLink(section, config, study.builtin, focus),
      )
    }
  }, [section, config, study, focus, timing, reader])
  useEffect(() => {
    function switchView() {
      const { config, section } = fromLink(location.hash)
      if (section === 'timing') setTiming(readTiming(location.hash))
      else if (section === 'reader') setReader(readPlacement(location.hash))
      else if (study.builtin) {
        configure(config)
        select(focusFromLink(location.hash))
      }
      go(section)
    }
    window.addEventListener('hashchange', switchView)
    return () => window.removeEventListener('hashchange', switchView)
  }, [study.builtin])
  async function share() {
    try {
      await navigator.clipboard.writeText(location.href)
      setCopied(true)
      setTimeout(() => setCopied(false), 1800)
    } catch {
      message('Select the address bar and copy its URL to share this scenario.')
    }
  }
  return (
    <>
      <a
        href="#main"
        className="skip"
        onClick={(e) => {
          e.preventDefault()
          document.getElementById('main')?.focus()
        }}
      >
        Skip to content
      </a>
      <header>
        <div className="shell topbar">
          <button className="brand" onClick={() => go('lab')}>
            <Logo />
            Audit Pairs
          </button>
          <nav aria-label="Workspace">
            {(Object.keys(sections) as Section[]).map((s) => (
              <button
                key={s}
                aria-label={sections[s]}
                aria-current={section === s ? 'page' : undefined}
                onClick={() => go(s)}
              >
                <span className="long-label">{sections[s]}</span>
                <span className="short-label">
                  {s === 'queue' ? 'Queue' : s === 'cases' ? 'Cases' : s === 'lab' ? 'Lab' : sections[s]}
                </span>
              </button>
            ))}
          </nav>
          <a className="source" href={project} target="_blank" rel="noreferrer">
            GitHub
            <ArrowUpRight size={16} />
          </a>
        </div>
      </header>
      <main className="shell" id="main" tabIndex={-1}>
        <div className="title-row">
          <div>
            <h1>{titles[section]}</h1>
            <p>{descriptions[section]}</p>
          </div>
          {(isStudy || section === 'timing' || section === 'reader') && (
            <div className="actions">
              {(study.builtin || section === 'timing' || section === 'reader') &&
                location.protocol !== 'file:' && (
                  <button
                    className="button icon"
                    title="Copy scenario link"
                    aria-label={copied ? 'Link copied' : 'Copy scenario link'}
                    onClick={share}
                  >
                    {copied ? <Check size={16} /> : <Link2 size={16} />}
                  </button>
                )}
              {section === 'reader' ? (
                <button
                  className="button primary"
                  onClick={() =>
                    saveFile(
                      'audit-pairs-reader.json',
                      JSON.stringify(
                        {
                          ...placementExport(reader),
                          source: project + '/blob/main/results/cutoff.json',
                        },
                        null,
                        2,
                      ) + '\n',
                      'application/json',
                    )
                  }
                >
                  <Download size={16} /> Export comparison
                </button>
              ) : section === 'timing' ? (
                <button
                  className="button primary"
                  onClick={() =>
                    saveFile(
                      'audit-pairs-timing.json',
                      JSON.stringify(
                        {
                          data: project + '/blob/main/results/timing.json',
                          units: 'All rates, credit and gaps are fractions. recover is a percent.',
                          ...compareTiming(timing),
                        },
                        null,
                        2,
                      ) + '\n',
                      'application/json',
                    )
                  }
                >
                  <Download size={16} /> Export comparison
                </button>
              ) : (
                <>
                  <button className="button" onClick={() => show(true)}>
                    <FileUp size={16} />
                    Import scores
                  </button>
                  <button
                    className="button primary"
                    onClick={() =>
                      exportRun(study, config, [a, b], section === 'cases' ? focus : undefined).catch(
                        () => message('Run export requires HTTPS or the offline file.'),
                      )
                    }
                  >
                    <Download size={16} />
                    Export run
                  </button>
                </>
              )}
            </div>
          )}
        </div>
        {error && (
          <div role="alert" className="problem">
            {error}
          </div>
        )}
        {isStudy && (
          <div className="data-line">
            <span className="database">
              <Database size={14} />
              {study.name}
            </span>
            <span>{panel.papers.length} papers</span>
            <span>{panel.systems.length} systems</span>
            <span>{panel.count} reports in setting</span>
            {!study.builtin ? (
              <button className="text-btn" onClick={() => use(benchmark)}>
                <RotateCcw size={13} />
                Restore benchmark
              </button>
            ) : (
              <button className="text-btn" onClick={() => go('method')}>
                How it works <ArrowUpRight size={14} />
              </button>
            )}
          </div>
        )}
        {section === 'reader' && <Reader config={reader} change={setReader} />}
        {section === 'timing' && <Timing config={timing} change={setTiming} />}
        {section === 'lab' && (
          <Lab
            {...context}
            inspect={(p) => {
              select({ ...defaultFocus, paper: p })
              go('cases')
            }}
            onQueue={() => go('queue')}
          />
        )}
        {section === 'cases' && (
          <Cases
            {...context}
            focus={
              panel.papers.includes(focus.paper) ? focus : { ...defaultFocus, paper: panel.papers[0] }
            }
            change={select}
            back={() => go('lab')}
          />
        )}
        <div hidden={section !== 'queue'}>
          <Queue config={config} />
        </div>
        {section === 'method' && (
          <Methods
            example={(c) => {
              use(benchmark, c)
              go('lab')
            }}
          />
        )}
      </main>
      <footer>
        <div className="shell footer-row">
          <span>
            Audit Pairs <span className="dot">·</span> Independent study by{' '}
            <a href="https://github.com/alejandro-publius">Alex</a>
          </span>
          <div>
            <span>Runs locally</span>
            {location.protocol === 'file:' ? (
              <span>Offline copy</span>
            ) : (
              <a href="./audit-pairs.html" download="audit-pairs.html">
                Offline copy <Download size={13} />
              </a>
            )}
            <a href={resource('brief.pdf')} target="_blank" rel="noreferrer">
              Research brief (PDF) <ArrowUpRight size={13} />
            </a>
          </div>
        </div>
      </footer>
      {upload && (
        <ScoreImport reader={config.select === 'text'} use={(v) => use(v)} cancel={() => show(false)} />
      )}
    </>
  )
}
createRoot(document.getElementById('root')!).render(<App />)
