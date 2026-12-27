import { pages } from './settings'

const types = { 'practice.html': 'text/html;charset=utf-8', 'brief.pdf': 'application/pdf' }
type FileName = keyof typeof types
const cache = new Map<FileName, string>()

// The inline module runs after the file payload has been parsed. Reuse the
// URLs across view changes. Browsers release them when the tab is unloaded.
export function resource(name: FileName) {
  const cached = cache.get(name)
  if (cached) return cached
  const raw = document.getElementById('offline-files')?.textContent
  const base64: string | undefined = raw ? JSON.parse(raw)[name] : undefined
  if (!base64) return pages + name
  const bytes = Uint8Array.from(atob(base64), (s) => s.charCodeAt(0))
  const url = URL.createObjectURL(new Blob([bytes], { type: types[name] }))
  cache.set(name, url)
  return url
}
