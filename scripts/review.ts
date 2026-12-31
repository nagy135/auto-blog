// Writes .draft/review.html, the visual diff of the draft, and .draft/page.jpg, a screenshot of the built home page.
import { execFileSync } from 'node:child_process'
import { existsSync, readdirSync, readFileSync, statSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { chromium } from 'playwright-core'
import { parseUpdates } from '../src/lib/parse.ts'
import { renderVisualDiff, type Snapshot } from './visual-diff.ts'

const root = join(import.meta.dirname, '..')
const site = join(root, 'dist/client')
const posts = 'content/updates'
const git = (...args: string[]) => execFileSync('git', args, { cwd: root, encoding: 'utf8' })
const list = (output: string) => output.split('\0').filter(Boolean)

const snapshot = (names: string[], read: (path: string) => string): Snapshot => {
  const files = Object.fromEntries(
    names.filter((name) => name.endsWith('.md')).map((name) => [name, read(`${posts}/${name}`)]),
  )
  const bodies = Object.entries(files).map(([name, source]) => {
    return [name.replace(/\.md$/, ''), source.replace(/^---\n[\s\S]*?\n---\n/, '').trim()] as const
  })
  const state = JSON.parse(read('content/state.json')) as { lastUpdatedAt: string | null }
  return { updates: parseUpdates(files), bodies: new Map(bodies), lastUpdatedAt: state.lastUpdatedAt }
}

const committed = list(git('ls-tree', '-r', '-z', '--name-only', 'HEAD', '--', posts)).map((path) =>
  path.slice(posts.length + 1),
)
const html = renderVisualDiff({
  before: snapshot(committed, (path) => git('show', `HEAD:${path}`)),
  after: snapshot(readdirSync(join(root, posts), { recursive: true, encoding: 'utf8' }), (path) =>
    readFileSync(join(root, path), 'utf8'),
  ),
  mediaRoot: join(root, 'public/media'),
  replaced: new Set(
    list(git('diff', '-z', '--name-only', '--diff-filter=M', 'HEAD', '--', 'public/media')).map((path) =>
      path.slice('public/media/'.length),
    ),
  ),
  code: execFileSync('bash', [join(root, 'scripts/draft-digest.sh')], { encoding: 'utf8' }).trim(),
})
writeFileSync(join(root, '.draft/review.html'), html)

const browser = await chromium.launch({ channel: 'chrome' })
try {
  // Without JavaScript the page doesn't load older updates, so the screenshot shows only the latest.
  const page = await browser.newPage({ viewport: { width: 1280, height: 900 }, javaScriptEnabled: false })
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
  await page.screenshot({ path: join(root, '.draft/page.jpg'), fullPage: true, type: 'jpeg', quality: 70 })
} finally {
  await browser.close()
}
