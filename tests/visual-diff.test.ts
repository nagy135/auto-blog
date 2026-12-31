import assert from 'node:assert/strict'
import { test } from 'node:test'
import { renderVisualDiff, words, type Snapshot } from '../scripts/visual-diff.ts'
import { parseUpdates } from '../src/lib/parse.ts'

const picture = (name: string) =>
  `media:\n  - src: ${name}.webp\n    alt: Shot ${name}\n    width: 10\n    height: 10\n`

function snapshot(posts: Record<string, [front: string, body: string]>): Snapshot {
  const files: Record<string, string> = {
    '2026-01-09/update.md':
      '---\ntitle: Week\nfrom: "2026-01-02T00:00:00.000Z"\nuntil: "2026-01-09T00:00:00.000Z"\n---\n\nIntro.\n',
  }
  const bodies = new Map([['2026-01-09/update', 'Intro.']])
  Object.entries(posts).forEach(([slug, [front, body]], index) => {
    files[`2026-01-09/${slug}.md`] = `---\nproject: Project ${slug}\norder: ${index + 1}\n${front}---\n\n${body}\n`
    bodies.set(`2026-01-09/${slug}`, body)
  })
  return { updates: parseUpdates(files), bodies, lastUpdatedAt: '2026-01-09T00:00:00.000Z' }
}

const render = (before: Snapshot, after: Snapshot, replaced: string[] = []) =>
  renderVisualDiff({ before, after, mediaRoot: '/media', replaced: new Set(replaced), code: 'abc' })

test('marks words that were added and removed', () => {
  assert.equal(words('one two three', 'one 2 three'), 'one <del>two</del><ins>2</ins> three')
  assert.equal(words('', '<b>'), '<ins>&lt;b&gt;</ins>')
})

test('shows new, changed and removed posts and skips unchanged ones', () => {
  const before = snapshot({ same: ['', 'Same.'], edit: [picture('old'), 'It was slow.'], gone: ['', 'Bye.'] })
  const after = snapshot({ same: ['', 'Same.'], edit: [picture('fresh'), 'It was fast.'], add: ['', 'Hello.'] })
  const html = render(before, after)
  assert.match(html, /1 new, 1 changed, 1 removed/)
  assert.match(html, /<del>slow\.<\/del><ins>fast\.<\/ins>/)
  assert.match(html, /<del>Bye\.<\/del>/)
  assert.match(html, /<p>Hello\.<\/p>/)
  assert.match(html, /New<\/span> Shot fresh/)
  assert.match(html, /Removed<\/span> Shot old/)
  assert.doesNotMatch(html, /Project same/)
})

test('reports a picture replaced under the same name', () => {
  const content = snapshot({ edit: [picture('shot'), 'Text.'] })
  assert.match(render(content, content, ['2026-01-09/shot.webp']), /Changed<\/span> Shot shot/)
  assert.match(render(content, content), /No changes to the posts/)
})
