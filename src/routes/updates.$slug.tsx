import { createFileRoute, notFound } from '@tanstack/react-router'
import { UpdateArticle } from '../components/update'
import { updates } from '../lib/content'

export const Route = createFileRoute('/updates/$slug')({
  loader: ({ params }) => {
    const update = updates.find((candidate) => candidate.slug === params.slug)
    if (!update) throw notFound()
    return update
  },
  component: UpdatePage,
})

function UpdatePage() {
  const update = Route.useLoaderData()
  return (
    <main className="page">
      <title>{`${update.title} – auto blog`}</title>
      <UpdateArticle update={update} />
    </main>
  )
}
