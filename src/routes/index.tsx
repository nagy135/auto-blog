import { Link, createFileRoute } from '@tanstack/react-router'
import { UpdateArticle } from '../components/update'
import endless from '../endless.js?url&no-inline'
import { formatRange, updates } from '../lib/content'

export const Route = createFileRoute('/')({ component: Home })

function Home() {
  const [latest, ...earlier] = updates
  if (!latest) {
    return (
      <main className="page">
        <title>auto blog</title>
        <h1>No updates yet</h1>
        <p>The first one will cover the latest week of work.</p>
      </main>
    )
  }
  return (
    <main className="page">
      <title>auto blog</title>
      <UpdateArticle update={latest} />
      {earlier.length > 0 && (
        <section className="earlier">
          <h2>Earlier updates</h2>
          <ul>
            {earlier.map((update) => (
              <li key={update.slug}>
                <Link to="/updates/$slug/" params={{ slug: update.slug }}>
                  {update.title}
                </Link>
                <p className="range">{formatRange(update.from, update.until)}</p>
                <p>{update.projects.map((project) => project.project).join(', ')}</p>
              </li>
            ))}
          </ul>
        </section>
      )}
      {/* During development React rebuilds the page and would drop the updates this adds. */}
      {!import.meta.env.DEV && <script type="module" src={endless} />}
    </main>
  )
}
