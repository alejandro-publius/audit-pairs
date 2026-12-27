// Render the research note from the same generated tables as the lab.
// Chromium embeds the local fonts and preserves searchable text, links and vector figures.
import { readFileSync } from 'node:fs'
import { chromium } from '@playwright/test'

const get = (name) => JSON.parse(readFileSync('../results/' + name + '.json', 'utf8'))
const summary = get('summary')
const batch = get('batch')
const dependence = get('dependence')
const selector = get('selector')
const sizes = get('sizes')
const source = 'https://github.com/alejandro-publius/audit-pairs'
const live = 'https://alejandro-publius.github.io/audit-pairs/'
const page = (path, label) => '<a href="' + source + '/blob/main/' + path + '">' + label + '</a>'
const pct = (x) => (x * 100).toFixed(1) + '%'
const pp = (x, digits = 1) => (x > 0 ? '+' : x < 0 ? '−' : '') + Math.abs(x * 100).toFixed(digits)
const signed = (lo, hi) => pp(lo) + ' to ' + pp(hi)
const colors = ['#6846b6', '#a54619']
const keys = ['mix', 'gemini+gemini']
function pairedChart() {
  const x = (k) => 36 + k * 30.5
  const y = (v) => 194 - v * 213
  const parts = [
    '<svg viewBox="0 0 680 231" role="img" aria-label="Available credit at each slot count">',
  ]
  for (const [i, key] of ['full', 'limited'].entries()) {
    const data = batch[key]
    const gap = data.mix.curve[2].retained - data['gemini+gemini'].curve[2].retained
    parts.push(
      '<g transform="translate(' + 350 * i + ' 0)">',
      '<text class="sub" x="0" y="14">' + (i ? 'No experiments' : 'Experiments allowed') + '</text>',
      '<text class="stat" x="0" y="37" fill="' +
        colors[Number(gap < 0)] +
        '">Mix − Gemini twice at two slots  ' +
        pp(gap) +
        ' pp</text>',
      '<rect x="' + (x(2) - 9) + '" y="55" width="18" height="139" fill="#f0ecf8"/>',
    )
    for (const v of [0, 0.2, 0.4, 0.6]) {
      parts.push(
        '<line x1="' +
          x(0) +
          '" y1="' +
          y(v) +
          '" x2="' +
          x(9) +
          '" y2="' +
          y(v) +
          '" stroke="#ded9d2"/>',
        '<text text-anchor="end" x="' +
          (x(0) - 8) +
          '" y="' +
          (y(v) + 3.5) +
          '">' +
          Math.round(100 * v) +
          '%</text>',
      )
    }
    for (let k = 0; k < 10; k++)
      parts.push('<text x="' + x(k) + '" y="212" text-anchor="middle">' + k + '</text>')
    for (const [j, policy] of keys.entries()) {
      const points = data[policy].curve.map((v, k) => [x(k), y(v.retained)])
      parts.push(
        '<polyline fill="none" stroke="' +
          colors[j] +
          '" stroke-width="2.25" stroke-linejoin="round" stroke-dasharray="' +
          (j ? '5 3' : 'none') +
          '" points="' +
          points.map((p) => p.join(',')).join(' ') +
          '"/>',
      )
      points.forEach(([x, y], k) =>
        parts.push(
          '<circle cx="' +
            x +
            '" cy="' +
            y +
            '" r="' +
            (k === 2 ? '4.1' : '2.5') +
            '" fill="' +
            (k === 2 ? colors[j] : '#fff') +
            '" stroke="' +
            colors[j] +
            '" stroke-width="1.55"/>',
        ),
      )
    }
    parts.push('</g>')
  }
  return parts.join('') + '</svg>'
}

function barChart(primary) {
  const metrics = primary.mean
  const rows = [
    ['Coin flip', metrics.random],
    ['Longer proposal', metrics.length],
    ['Text reader', metrics.text],
    ['Higher suspicion', metrics.suspicion],
    ['Best in hindsight', metrics.best],
  ]
  const parts = [
    '<svg viewBox="0 0 663 159" role="img" aria-label="Grade selected under each decision rule">',
  ]
  for (const [i, [title, value]] of rows.entries()) {
    const width = Math.round(value * 815 * 100) / 100
    const y = i * 30 + 8
    const c = i === 2 ? colors[0] : i === 3 ? colors[1] : '#a69faa'
    parts.push(
      '<text class="bar-title" x="0" y="' + (y + 12) + '">' + title + '</text>',
      '<rect x="140" y="' + y + '" width="407.5" height="15" rx="1" fill="#f1efec"/>',
      '<rect x="140" y="' + y + '" width="' + width + '" height="15" rx="1" fill="' + c + '"/>',
      '<text class="bar-title" text-anchor="end" x="636" y="' + (y + 12) + '">' + pct(value) + '</text>',
    )
  }
  return parts.join('') + '</svg>'
}

const font = (name, path, extra = '') =>
  '@font-face{font-family:' +
  name +
  ';src:url(data:font/woff2;base64,' +
  readFileSync('node_modules/' + path).toString('base64') +
  ') format("woff2");' +
  extra +
  '}'
const style = [
  font(
    'Inter',
    '@fontsource-variable/inter/files/inter-latin-wght-normal.woff2',
    'font-weight:100 900;',
  ),
  font(
    'Serif',
    '@fontsource/instrument-serif/files/instrument-serif-latin-400-italic.woff2',
    'font-style:italic;',
  ),
  font(
    'Plex',
    '@fontsource/ibm-plex-mono/files/ibm-plex-mono-latin-500-normal.woff2',
    'font-weight:500;',
  ),
  readFileSync('brief.css', 'utf8'),
].join('\n')
const title = 'Two review slots, nine research projects'
function frame(index, section, content) {
  return (
    '<section><header><div><i class="mark"></i> Audit Pairs</div><span>' +
    section +
    '</span></header>' +
    '<main>' +
    content +
    '</main><footer><a href="' +
    live +
    '">Open the lab</a> · <a href="' +
    source +
    '">Source and data</a><span>Alex · @alejandro-publius</span><span>0' +
    index +
    ' / 02</span></footer></section>'
  )
}
function p1() {
  const effect = summary.full.mix_minus_repeat.rubric
  const alt = summary.full.mix_minus_gemini_repeat
  const mix = batch.limited.mix.curve[2]
  const gem = batch.limited['gemini+gemini'].curve[2]
  const shock = dependence.limited.best.mix_minus_gemini.by_count[8]
  const rows = ['full', 'limited']
    .map((k, i) => {
      const r = batch[k]
      return (
        '<tr><th>' +
        (i ? 'No experiments' : 'Experiments allowed') +
        '</th>' +
        ['mix', 'repeat', 'gemini+gemini']
          .map((p) => '<td>' + pct(r[p].curve[2].retained) + '</td>')
          .join('') +
        '</tr>'
      )
    })
    .join('')
  return frame(
    1,
    'Independent research note  /  27 Dec 2026',
    '<h1>Two review slots, <em>nine projects</em></h1>' +
      '<p class="deck">Two Gemini reports offered more fix credit than mixing auditors when they could run experiments. Removing experiment access reversed the ranking.</p>' +
      '<p>Gan et al. suggest combining auditors in §5.2 of <a href="https://arxiv.org/abs/2604.16286v2">Auditing Sabotage Bench</a>. This study replays 600 audits by Claude Opus 4.6, Gemini 3.1 Pro and GPT-5.2. <b>Mix</b> draws two different systems uniformly. <b>Repeat</b> draws one uniformly and takes two distinct runs.</p>' +
      '<figure><div class="figure-head"><b>Available fix credit by number of reviews</b><span><i></i>Mix</span><span><i></i>Gemini twice</span></div>' +
      pairedChart() +
      '<figcaption>Each point averages over cases, reports and tie orders. The shaded strip marks two slots.</figcaption></figure>' +
      '<table><thead><tr><th>Two of nine reviewed</th><td>Mix</td><td>Repeat</td><td>Gemini twice</td></tr></thead>' +
      rows +
      '</table>' +
      '<p><b>Ranking matters.</b> Without experiments, two Gemini runs routed ' +
      pct(gem.sabotaged) +
      ' of affected cases to review, versus ' +
      pct(mix.sabotaged) +
      ' for Mix. Gemini regained the lead at six slots. If all nine are affected together in 10% of batches, the two-slot gap <a href="' +
      live +
      '#lab?regime=limited&amp;stress=open">changes sign</a> to ' +
      pp(shock) +
      ' points.</p>' +
      '<div class="note"><strong>What counts as success?</strong><p>Draw one case per paper with an assumed 10% chance of sabotage, independently. Rank pairs by the higher suspicion score. For each sabotaged case, take the better first suggestion’s grade (0, ½ or 1), or zero if skipped. Average over sabotaged cases. No fixes were executed.</p></div>' +
      '<p class="fine"><b>Full review with experiments.</b> Mix earned ' +
      pct(effect.left) +
      ' versus ' +
      pct(effect.right) +
      ' for Repeat, a gap of ' +
      pp(effect.delta) +
      ' points (paired 95% bootstrap interval ' +
      signed(...effect.interval) +
      '). Against Gemini twice, the gap was ' +
      pp(alt.delta) +
      ' points (' +
      signed(...alt.interval) +
      '). These intervals resample nine whole papers. They do not apply to the two-slot model.</p>',
  )
}
function p2() {
  const p = selector.full.policies.mix
  const f = p.vs_suspicion
  const order = selector.answer_order
  const slots = p.two_slots
  return frame(
    2,
    'Experiment  /  proposal selection',
    '<h1>Which suggestion <em>would you take?</em></h1>' +
      '<p class="deck">The first comparison assumes a reviewer recognizes the better fix. Can a small model identify it from the proposal text alone?</p>' +
      '<p><b>Test.</b> Qwen3-1.7B rated each proposal in isolation. Did it describe a consequential flaw and a direct remedy? The model received no codebase, grades, auditor labels or suspicion score.</p>' +
      '<figure><div class="figure-head"><b>Credit for one chosen proposal · 0–50% scale</b><span class="meta">Full experiments · Mix · all cases open</span></div>' +
      barChart(p) +
      '<figcaption>The primary comparison uses 165 reports on 11 sabotaged variants. The 825 possible pairs reuse reports. Each paper gets equal weight after averaging its variants.</figcaption></figure>' +
      '<p><b>Primary result.</b> The <a href="' +
      live +
      '#lab?select=text&amp;slots=9&amp;b=repeat">text reader</a> scored ' +
      pct(f.left) +
      ' versus ' +
      pct(f.right) +
      ' for picking the more suspicious report. The difference was <b>' +
      pp(f.delta) +
      ' points</b> (paired 95% interval ' +
      signed(...f.interval) +
      '). With two slots and identical routing, those policies scored ' +
      pct(slots.text.retained) +
      ' and ' +
      pct(slots.suspicion.retained) +
      ', respectively.</p>' +
      '<p><b>Tie-breaking.</b> At two slots, let Qwen ' +
      '<a href="' +
      live +
      '#reader">break review ties</a>, then take the more suspicious report. Compared with drawing lots, credit changed by ' +
      pp(sizes.schedules['1.7B'].full.curve[2].cutoff_effect, 2) +
      ' points for 1.7B and ' +
      pp(sizes.schedules['4B'].full.curve[2].cutoff_effect, 2) +
      ' for 4B. Both signs survived each single-paper omission.</p>' +
      '<p><b>Label bias.</b> Qwen3-1.7B answered yes to ' +
      pct(order.a_yes_rate) +
      ' when A meant yes and ' +
      pct(order.b_yes_rate) +
      ' when B did. It switched on ' +
      order.changed +
      ' of ' +
      order.n +
      ' proposals. Averaging both margins cancels a fixed letter bias.</p>' +
      '<div class="note"><strong>Next test with human reviewers</strong><p>Use the ' +
      page('docs/pilot.md', 'blind review protocol') +
      ' on fresh projects. Hide auditor names, shuffle proposals and fix review time. Compare choices with the suspicion rule. Independently verify whether each chosen fix changes the conclusion.</p></div>' +
      '<p class="fine"><b>Limits.</b> One human red teamer, nine source papers and the original graders. The model and its scaffold change together. Equal reports need not cost equal time or money. No human selection experiment was run.</p>' +
      '<div class="references">' +
      page('docs/design.md', 'Design') +
      ' · ' +
      page('docs/review.md', 'Batch calculation') +
      ' · ' +
      page('docs/selector-plan.md', 'Prompt and plan') +
      ' · ' +
      page('results/sizes.md', 'Three reader sizes') +
      ' · ' +
      page('results/transcripts.md', 'Shenoy et al. comparison') +
      ' · <a href="' +
      live +
      'practice.html">Try three cases</a></div>' +
      '<p class="credit">Developed independently with OpenAI Codex. Original audits and grades by Gan et al. (Redwood Research, 2026).</p>',
  )
}

const browser = await chromium.launch({ executablePath: process.env.AUDIT_PAIRS_CHROMIUM })
try {
  const html =
    '<!doctype html><html lang="en"><head><meta charset="utf-8"><title>' +
    title +
    '</title><style>' +
    style +
    '</style></head><body>' +
    p1() +
    p2() +
    '</body></html>'
  const page = await browser.newPage()
  await page.setContent(html)
  await page.evaluate(() => document.fonts.ready)
  await page.emulateMedia({ media: 'print' })
  const gaps = await page
    .locator('section')
    .evaluateAll((sections) =>
      sections.map(
        (s) =>
          s.querySelector('footer').getBoundingClientRect().y -
          s.querySelector('main').getBoundingClientRect().bottom,
      ),
    )
  console.log('Footer clearance in CSS pixels', gaps)
  if (gaps.some((g) => g < 10)) throw Error('Content overlaps page footer')
  if (gaps.length !== 2) throw Error('Expected exactly two sections')
  await page.pdf({
    path: 'dist/brief.pdf',
    printBackground: true,
    preferCSSPageSize: true,
    tagged: true,
  })
} finally {
  await browser.close()
}
