import state from '../../content/state.json'
import { parseUpdates } from './parse.ts'

export const updates = parseUpdates(
  import.meta.glob<string>('../../content/updates/*/*.md', { query: '?raw', import: 'default', eager: true }),
)

export const lastUpdatedAt: string | null = state.lastUpdatedAt

const zone = 'Europe/Berlin'
const day = new Intl.DateTimeFormat('en-GB', { dateStyle: 'long', timeZone: zone })
const dayTime = new Intl.DateTimeFormat('en-GB', { dateStyle: 'long', timeStyle: 'short', timeZone: zone })

export const formatTime = (at: string) => dayTime.format(new Date(at))
export const formatRange = (from: string, until: string) => day.formatRange(new Date(from), new Date(until))
