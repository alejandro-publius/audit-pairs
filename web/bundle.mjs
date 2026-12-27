// Bake a version that works directly from disk. No service worker or network requests.
import { readFileSync, writeFileSync } from 'node:fs'
const read = (filename) => readFileSync('dist/' + filename, 'utf-8')
const html = read('index.html')
  .replace(
    /<link rel="stylesheet"[^>]*href="([^"]+)"[^>]*>/g,
    (_, href) => '<style>' + read(href) + '</style>',
  )
  .replace(
    /<script type="module"[^>]*src="([^"]+)"[^>]*><\/script>/g,
    (_, src) => '<script type="module">' + read(src).replace(/<\/script/gi, '<\\/script') + '</script>',
  )
if (
  html.includes('./assets/') ||
  !html.includes('<style>') ||
  !html.includes('<script type="module">')
) {
  throw new Error('Incomplete offline bundle')
}
// The synthetic round and the brief also work from one file on disk. Keep
// user uploads and private benchmark exercise packets out of this allowlist.
const attachments = ['practice.html']
if (process.argv.includes('--with-brief')) attachments.push('brief.pdf')
const files = Object.fromEntries(
  attachments.map((name) => [name, readFileSync('dist/' + name).toString('base64')]),
)
const close = html.lastIndexOf('</body>')
if (close < 0) throw new Error('Invalid document')
const assets =
  '<script id="offline-files" type="application/json">' + JSON.stringify(files) + '</script>'
writeFileSync('dist/audit-pairs.html', html.slice(0, close) + assets + html.slice(close))
