import type { Media, Project, Update } from '../src/lib/parse.ts'

export type Snapshot = {
  updates: Update[]
  /** Markdown text by `<date>/<name>`, without front matter. */
  bodies: Map<string, string>
  lastUpdatedAt: string | null
}
type Status = 'new' | 'changed' | 'removed'
type Options = { before: Snapshot; after: Snapshot; mediaRoot: string; replaced: Set<string>; code: string }

const escape = (text: string) =>
  text.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;')
const time = (at: string | null) =>
  at
    ? new Intl.DateTimeFormat('en-GB', { dateStyle: 'medium', timeStyle: 'short', timeZone: 'Europe/Berlin' }).format(
        new Date(at),
      )
    : 'never'

/** Word-level diff as HTML, from the longest common subsequence. */
export function words(before: string, after: string): string {
  const a = before.match(/\s+|\S+/g) ?? []
  const b = after.match(/\s+|\S+/g) ?? []
  const size = Array.from({ length: a.length + 1 }, () => new Array<number>(b.length + 1).fill(0))
  for (let i = a.length - 1; i >= 0; i--)
    for (let j = b.length - 1; j >= 0; j--)
      size[i]![j] = a[i] === b[j] ? size[i + 1]![j + 1]! + 1 : Math.max(size[i + 1]![j]!, size[i]![j + 1]!)

  const runs: { tag: '' | 'del' | 'ins'; text: string }[] = []
  const push = (tag: '' | 'del' | 'ins', text: string) => {
    const last = runs.at(-1)
    if (last?.tag === tag) last.text += text
    else runs.push({ tag, text })
  }
  let i = 0
  let j = 0
  while (i < a.length || j < b.length) {
    if (i < a.length && j < b.length && a[i] === b[j]) {
      push('', a[i++]!)
      j++
    } else if (j >= b.length || (i < a.length && size[i + 1]![j]! >= size[i]![j + 1]!)) push('del', a[i++]!)
    else push('ins', b[j++]!)
  }
  return runs.map(({ tag, text }) => (tag ? `<${tag}>${escape(text)}</${tag}>` : escape(text))).join('')
}

const badge = (status: Status) => `<span class="badge ${status}">${status[0]!.toUpperCase()}${status.slice(1)}</span>`

function field(name: string, before: string | undefined, after: string | undefined) {
  if (before === after) return after ? `<p class="field">${name}: ${escape(after)}</p>` : ''
  return `<p class="field">${name}: ${before ? `<del>${escape(before)}</del> ` : ''}${after ? `<ins>${escape(after)}</ins>` : ''}</p>`
}

function text(key: string, old: string | undefined, html: string | undefined, { before, after }: Options) {
  if (old === undefined) return `<div class="prose">${html ?? ''}</div>`
  const now = after.bodies.get(key)
  return `<div class="prose source">${words(before.bodies.get(key) ?? '', now ?? '')}</div>`
}

function pictures(date: string, before: Media[], after: Media[], { mediaRoot, replaced }: Options, compare: boolean) {
  const all = [...after, ...before.filter((old) => !after.some((item) => item.src === old.src))]
  if (all.length === 0) return '<p class="none">No pictures</p>'
  const figures = all.map((item) => {
    const old = before.find((other) => other.src === item.src)
    const kept = after.includes(item)
    const status: Status | undefined = !kept
      ? 'removed'
      : !old
        ? 'new'
        : replaced.has(`${date}/${item.src}`)
          ? 'changed'
          : undefined
    const video = item.src.endsWith('.mp4')
    const source = `${mediaRoot}/${date}/${item.src.replace(/mp4$/, 'webp')}`
    const alt = kept && old && old.alt !== item.alt ? words(old.alt, item.alt) : escape(item.alt)
    return `<figure>${kept ? `<img src="${escape(source)}" alt="">` : ''}<figcaption>${
      compare && status ? `${badge(status)} ` : ''
    }${video ? '<strong>Video.</strong> ' : ''}${alt}</figcaption></figure>`
  })
  return `<div class="pictures">${figures.join('')}</div>`
}

function post(date: string, slug: string, old: Project | undefined, now: Project | undefined, options: Options) {
  const key = `${date}/${slug}`
  const touched = [...(old?.media ?? []), ...(now?.media ?? [])].some(({ src }) =>
    options.replaced.has(`${date}/${src}`),
  )
  if (old && now && !touched && JSON.stringify(old) === JSON.stringify(now)) return ''
  const status: Status = !old ? 'new' : !now ? 'removed' : 'changed'
  const project = (now ?? old)!
  const title = old && now && old.project !== now.project ? words(old.project, now.project) : escape(project.project)
  const order = old && now && old.order !== now.order ? field('Position', `${old.order}`, `${now.order}`) : ''
  const links =
    field('Site', old ? old.site : now?.site, now?.site) + field('Source', old ? old.repo : now?.repo, now?.repo)
  return `<section class="post ${status}"><h3>${badge(status)} ${title}</h3><div class="columns"><div>${
    status === 'removed'
      ? `<div class="prose source"><del>${escape(options.before.bodies.get(key) ?? '')}</del></div>`
      : text(key, old && options.before.bodies.get(key), project.html, options)
  }${links}${order}</div>${pictures(date, old?.media ?? [], now?.media ?? [], options, status === 'changed')}</div></section>`
}

/** The draft compared with the last commit, as a page for `html_render`. */
export function renderVisualDiff(options: Options): string {
  const { before, after, code } = options
  const dates = [...new Set([...after.updates, ...before.updates].map(({ slug }) => slug))]
  const count = { new: 0, changed: 0, removed: 0 }
  const updates = dates.map((date) => {
    const old = before.updates.find(({ slug }) => slug === date)
    const now = after.updates.find(({ slug }) => slug === date)
    const slugs = [...new Set([...(now?.projects ?? []), ...(old?.projects ?? [])].map(({ slug }) => slug))]
    const posts = slugs
      .map((slug) => {
        const find = (update?: Update) => update?.projects.find((project) => project.slug === slug)
        return post(date, slug, find(old), find(now), options)
      })
      .filter(Boolean)
    for (const html of posts) count[/class="post (\w+)"/.exec(html)![1] as Status]++
    const key = `${date}/update`
    const same = old && now && old.title === now.title && before.bodies.get(key) === after.bodies.get(key)
    const period = (update?: Update) => update && `${time(update.from)} to ${time(update.until)}`
    if (posts.length === 0 && same && period(old) === period(now)) return ''
    const update = (now ?? old)!
    const head = `<header><h2>${!old ? `${badge('new')} ` : !now ? `${badge('removed')} ` : ''}${
      old && now ? words(old.title, now.title) : escape(update.title)
    }</h2>${field('Period', old ? period(old) : period(now), period(now))}${
      now ? text(key, old && before.bodies.get(key), now.html, options) : ''
    }</header>`
    return head + posts.join('')
  })
  const total = (['new', 'changed', 'removed'] as const).filter((status) => count[status] > 0)
  const body = updates.join('') || '<p>No changes to the posts.</p>'
  return `<!doctype html><html lang="en"><head><meta charset="utf-8"><title>Blog draft</title><style>
* { box-sizing: border-box; }
body { font-size: 14px; line-height: 1.55; }
h2, h3, p, figure { margin: 0; }
h2 { font-size: 22px; line-height: 1.25; }
h3 { font-size: 17px; line-height: 1.3; }
.summary { display: flex; flex-wrap: wrap; gap: 6px 20px; margin-bottom: 24px; color: var(--muted-foreground); }
.summary strong { color: var(--foreground); }
header { margin-bottom: 8px; }
.post { margin-top: 24px; padding-left: 14px; border-left: 3px solid var(--mark); }
.new { --mark: var(--success); } .changed { --mark: var(--warning); } .removed { --mark: var(--destructive); }
.badge { display: inline-block; padding: 0 7px; border-radius: 99px; font: 600 12px/20px var(--font-sans); vertical-align: 2px;
  background: color-mix(in srgb, var(--mark) 18%, transparent); }
.columns { display: grid; gap: 14px 20px; margin-top: 8px; }
.prose { margin-top: 6px; } .prose p + p { margin-top: 8px; } .source { white-space: pre-wrap; overflow-wrap: anywhere; }
.field, .none { margin-top: 6px; color: var(--muted-foreground); overflow-wrap: anywhere; }
.pictures { display: grid; grid-template-columns: 1fr 1fr; gap: 10px; align-content: start; }
.pictures figure:first-child { grid-column: 1 / -1; }
img { display: block; width: 100%; max-height: 260px; object-fit: contain; object-position: left top; border-radius: 4px; }
figcaption { margin-top: 4px; font-size: 12px; line-height: 1.4; color: var(--muted-foreground); }
ins { text-decoration: none; background: color-mix(in srgb, var(--success) 24%, transparent); }
del { background: color-mix(in srgb, var(--destructive) 24%, transparent); }
@media (min-width: 600px) { .columns { grid-template-columns: 1fr 1fr; } }
</style></head><body>
<div class="summary"><span><strong>${total.map((status) => `${count[status]} ${status}`).join(', ') || 'No'}</strong> posts</span>
<span>Last updated: ${
    before.lastUpdatedAt === after.lastUpdatedAt
      ? time(after.lastUpdatedAt)
      : `<del>${time(before.lastUpdatedAt)}</del> <ins>${time(after.lastUpdatedAt)}</ins>`
  }</span><span>Approval code: <strong>${escape(code)}</strong></span></div>
${body}
</body></html>
`
}
