import { Marked } from 'marked'
import { parse as parseYaml } from 'yaml'
import { z } from 'zod'

const instant = z.iso.datetime({ offset: true })

const updateMeta = z.strictObject({ title: z.string().min(1), from: instant, until: instant })

const mediaItem = z.strictObject({
  src: z.string().regex(/^[a-z0-9-]+\.(webp|mp4)$/),
  alt: z.string().min(1),
  width: z.int().positive(),
  height: z.int().positive(),
})

const projectMeta = z.strictObject({
  project: z.string().min(1),
  order: z.int().positive(),
  repo: z.url({ protocol: /^https$/ }).optional(),
  site: z.url({ protocol: /^https$/ }).optional(),
  media: z.array(mediaItem).default([]),
})

export type Media = z.infer<typeof mediaItem>
export type Project = z.infer<typeof projectMeta> & { slug: string; html: string }
export type Update = z.infer<typeof updateMeta> & { slug: string; html: string; projects: Project[] }

const escapeHtml = (text: string) =>
  text.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;')

// Posts are plain Markdown. Raw HTML in a post shows as text.
const markdown = new Marked({ renderer: { html: ({ text }) => escapeHtml(text) } })

function split(file: string, source: string) {
  const match = /^---\n([\s\S]*?)\n---\n([\s\S]*)$/.exec(source)
  if (!match) throw new Error(`${file}: missing front matter`)
  return { meta: parseYaml(match[1]!) as unknown, html: markdown.parse(match[2]!, { async: false }) }
}

function check<T>(file: string, schema: z.ZodType<T>, value: unknown): T {
  const result = schema.safeParse(value)
  if (!result.success) throw new Error(`${file}: ${z.prettifyError(result.error)}`)
  return result.data
}

/** Builds updates, newest first, from files named `<date>/update.md` and `<date>/<project>.md`. */
export function parseUpdates(files: Record<string, string>): Update[] {
  const updates = new Map<string, Update>()
  const projects = new Map<string, Project[]>()

  for (const [file, source] of Object.entries(files)) {
    const path = /([^/]+)\/([^/]+)\.md$/.exec(file)
    if (!path) throw new Error(`${file}: expected <date>/<name>.md`)
    const [, date, name] = path as unknown as [string, string, string]
    if (!/^\d{4}-\d{2}-\d{2}(-\d+)?$/.test(date)) throw new Error(`${file}: folder must be a date`)
    const { meta, html } = split(file, source)
    if (name === 'update') {
      updates.set(date, { ...check(file, updateMeta, meta), slug: date, html, projects: [] })
    } else {
      const list = projects.get(date) ?? []
      list.push({ ...check(file, projectMeta, meta), slug: name, html })
      projects.set(date, list)
    }
  }

  for (const [date, list] of projects) {
    const update = updates.get(date)
    if (!update) throw new Error(`${date}: missing update.md`)
    update.projects = list.sort((a, b) => a.order - b.order)
  }
  return [...updates.values()].sort((a, b) => b.until.localeCompare(a.until))
}
