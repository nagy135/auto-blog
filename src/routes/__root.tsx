import { Link, Outlet, Scripts, createRootRoute } from '@tanstack/react-router'
import { formatTime, lastUpdatedAt } from '../lib/content'
import gabarito from '@fontsource-variable/gabarito/files/gabarito-latin-wght-normal.woff2?url'
import styles from '../styles.css?url'

export const Route = createRootRoute({
  component: Root,
  notFoundComponent: () => (
    <main className="page">
      <title>Page not found – auto blog</title>
      <h1>Page not found</h1>
      <p>
        <Link to="/">See all updates</Link>
      </p>
    </main>
  ),
})

function Root() {
  return (
    <html lang="en">
      <head>
        <meta charSet="utf-8" />
        <meta name="viewport" content="width=device-width, initial-scale=1" />
        <meta name="description" content="What Viktor has been building, written up from his coding threads." />
        <meta name="color-scheme" content="light dark" />
        <link rel="preload" href={gabarito} as="font" type="font/woff2" crossOrigin="anonymous" />
        <link rel="stylesheet" href={styles} />
        <link rel="icon" href="/icon.svg" type="image/svg+xml" />
      </head>
      <body>
        <header className="yoke">
          <Link to="/" className="wordmark" aria-label="auto blog, all updates">
            <svg viewBox="0 0 640 150" aria-hidden="true">
              <text x="6" y="112">
                auto blog
              </text>
            </svg>
          </Link>
          <p>
            What Viktor has been building, written up from his coding threads.
            {lastUpdatedAt && (
              <>
                {' '}
                Last updated <time dateTime={lastUpdatedAt}>{formatTime(lastUpdatedAt)}</time>.
              </>
            )}
          </p>
        </header>
        <Outlet />
        {/* Published pages are plain HTML without React, so <HeadContent> and its script preloads are left out too.
            Scripts only run hot reload during development. */}
        {import.meta.env.DEV && <Scripts />}
      </body>
    </html>
  )
}
