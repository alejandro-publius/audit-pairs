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
writeFileSync('dist/audit-pairs.html', html)
