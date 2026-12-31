import assert from 'node:assert/strict'
import { existsSync, readdirSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { test } from 'node:test'
import { parseUpdates } from '../src/lib/parse.ts'

const root = join(import.meta.dirname, '..')

function readContent() {
  const files: Record<string, string> = {}
  for (const name of readdirSync(join(root, 'content/updates'), { recursive: true, encoding: 'utf8' })) {
    if (name.endsWith('.md')) files[name] = readFileSync(join(root, 'content/updates', name), 'utf8')
  }
  return files
}

const update = (until: string) => `---\ntitle: T\nfrom: "2026-01-01T00:00:00.000Z"\nuntil: "${until}"\n---\n\nHi.\n`

test('sorts updates newest first and projects by order', () => {
  const updates = parseUpdates({
    '2026-01-02/update.md': update('2026-01-02T00:00:00.000Z'),
    '2026-01-09/update.md': update('2026-01-09T00:00:00.000Z'),
    '2026-01-09/b.md': '---\nproject: B\norder: 2\n---\n\nText.\n',
    '2026-01-09/a.md': '---\nproject: A\norder: 1\n---\n\nText.\n',
  })
  assert.deepEqual(
    updates.map((u) => [u.slug, u.projects.map((p) => p.slug)]),
    [
      ['2026-01-09', ['a', 'b']],
      ['2026-01-02', []],
    ],
  )
})

test('shows raw HTML as text', () => {
  const [parsed] = parseUpdates({
    '2026-01-02/update.md': update('2026-01-02T00:00:00.000Z') + '\n<script>alert(1)</script>\n\nA <b>tag</b>.\n',
  })
  assert.doesNotMatch(parsed!.html, /<script|<b>/)
})

test('rejects unknown front matter', () => {
  assert.throws(() => parseUpdates({ '2026-01-02/a.md': '---\nproject: A\norder: 1\nthread: x\n---\n\nText.\n' }))
})

test('published content is valid, every picture exists and none is unused', () => {
  const updates = parseUpdates(readContent())
  const used = new Set<string>()
  for (const { slug, projects } of updates) {
    for (const { src } of projects.flatMap((project) => project.media)) {
      used.add(join(slug, src)).add(join(slug, src.replace(/mp4$/, 'webp')))
    }
  }
  const media = join(root, 'public/media')
  for (const file of used) assert.ok(existsSync(join(media, file)), `missing public/media/${file}`)
  if (!existsSync(media)) return
  for (const file of readdirSync(media, { recursive: true, encoding: 'utf8' })) {
    if (/\.(webp|mp4)$/.test(file)) assert.ok(used.has(file), `unused public/media/${file}`)
  }
})
