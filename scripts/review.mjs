// Writes .draft/review.html: a screenshot of the built home page and the complete text diff.
import { existsSync, readFileSync, statSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { chromium } from 'playwright-core'

const root = join(import.meta.dirname, '..')
const site = join(root, 'dist/client')
const shot = join(root, '.draft/page.jpg')

const browser = await chromium.launch({ channel: 'chrome' })
try {
  const page = await browser.newPage({ viewport: { width: 1280, height: 900 } })
  await page.route('**/*', (route) => {
    let file = join(site, decodeURIComponent(new URL(route.request().url()).pathname))
    if (existsSync(file) && statSync(file).isDirectory()) file = join(file, 'index.html')
    return existsSync(file) ? route.fulfill({ path: file }) : route.fulfill({ status: 404, body: '' })
  })
  await page.goto('http://draft.invalid/')
  const broken = await page.evaluate(async () => {
    const pictures = [...document.images]
    for (const picture of pictures) picture.loading = 'eager'
    await Promise.all(pictures.map((picture) => picture.decode().catch(() => {})))
    return pictures.filter((picture) => !picture.naturalWidth).map((picture) => picture.src)
  })
  if (broken.length > 0) throw new Error(`Pictures that don't load:\n${broken.join('\n')}`)
  await page.screenshot({ path: shot, fullPage: true, type: 'jpeg', quality: 70 })
} finally {
  await browser.close()
}

const escape = (text) => text.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
const kind = (line) => {
  if (/^(diff|index|new file|deleted file|---|\+\+\+|@@)/.test(line)) return 'meta'
  return line.startsWith('+') ? 'add' : line.startsWith('-') ? 'del' : 'same'
}
const lines = readFileSync(join(root, '.draft/content.diff'), 'utf8').trimEnd().split('\n')
const diff = lines.map((line) => `<div class="${kind(line)}">${escape(line) || ' '}</div>`).join('')

writeFileSync(
  join(root, '.draft/review.html'),
  `<!doctype html><html lang="en"><head><meta charset="utf-8"><title>Blog draft</title><style>
h2 { margin: 0 0 8px; font-size: 16px; } h2 + div { margin-bottom: 24px; }
.box { max-height: 900px; overflow: auto; border: 1px solid var(--border); border-radius: var(--radius); }
img { display: block; width: 100%; }
.diff { padding: 12px 0; font: 12px/1.6 var(--font-mono); background: var(--code-background); }
.diff div { padding: 0 12px; white-space: pre-wrap; overflow-wrap: anywhere; }
.add { background: color-mix(in srgb, var(--success) 14%, transparent); }
.del { background: color-mix(in srgb, var(--destructive) 14%, transparent); }
.meta { color: var(--muted-foreground); }
</style></head><body>
<h2>Page</h2><div class="box" tabindex="0"><img src="${shot}" alt="Screenshot of the drafted home page"></div>
<h2>Diff</h2><div class="box diff" tabindex="0">${diff}</div>
</body></html>
`,
)
