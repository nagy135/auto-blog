import { Link } from '@tanstack/react-router'
import { formatRange } from '../lib/content'
import type { Media, Project, Update } from '../lib/parse'

export function UpdateArticle({ update }: { update: Update }) {
  return (
    <article>
      <header className="intro">
        <h1>
          <Link to="/updates/$slug/" params={{ slug: update.slug }}>
            {update.title}
          </Link>
        </h1>
        <p className="range">{formatRange(update.from, update.until)}</p>
        <div className="prose" dangerouslySetInnerHTML={{ __html: update.html }} />
      </header>
      {update.projects.map((project) => (
        <ProjectSection key={project.slug} project={project} folder={update.slug} />
      ))}
    </article>
  )
}

function ProjectSection({ project, folder }: { project: Project; folder: string }) {
  return (
    <section id={project.slug} className={project.media.length > 0 ? 'project with-media' : 'project'}>
      <div className="words">
        <h2>
          {/* Points to the update's own page, because the home page moves on to the next update. */}
          <a href={`/updates/${folder}/#${project.slug}`}>{project.project}</a>
        </h2>
        <div className="prose" dangerouslySetInnerHTML={{ __html: project.html }} />
        {(project.site || project.repo) && (
          <p className="links">
            {project.site && <a href={project.site}>Open {project.project}</a>}
            {project.repo && <a href={project.repo}>Source on GitHub</a>}
          </p>
        )}
      </div>
      {project.media.length > 0 && (
        <div className="media">
          {project.media.map((item) => (
            <Figure key={item.src} item={item} folder={folder} />
          ))}
        </div>
      )}
    </section>
  )
}

function Figure({ item, folder }: { item: Media; folder: string }) {
  const src = `/media/${folder}/${item.src}`
  const size = { width: item.width, height: item.height }
  if (item.src.endsWith('.mp4')) {
    return (
      <video
        {...size}
        controls
        muted
        loop
        playsInline
        preload="none"
        poster={src.replace(/mp4$/, 'webp')}
        aria-label={item.alt}
      >
        <source src={src} type="video/mp4" />
      </video>
    )
  }
  return (
    <a href={src}>
      <img {...size} src={src} alt={item.alt} loading="lazy" />
    </a>
  )
}
