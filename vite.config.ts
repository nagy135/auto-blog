import { defineConfig } from 'vite'
import { tanstackStart } from '@tanstack/react-start/plugin/vite'
import viteReact from '@vitejs/plugin-react'

export default defineConfig({
  plugins: [
    tanstackStart({
      // Every page is written to dist/client as HTML, so nginx can serve it without Node.
      prerender: {
        enabled: true,
        crawlLinks: true,
        failOnError: true,
        // Pictures link to themselves. Crawling those links would overwrite the files with text.
        // Links to a project lead to a page that is already written.
        filter: ({ path }) => !path.startsWith('/media/') && !path.includes('#'),
      },
    }),
    viteReact(),
  ],
})
