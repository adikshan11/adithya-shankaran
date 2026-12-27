import { projects } from '../content';
import SectionHeading from './SectionHeading';

export default function Projects() {
  return (
    <section id="projects" aria-labelledby="projects-heading" className="py-8">
      <SectionHeading id="projects-heading" mark="stack" title="Projects" />
      <div className="mt-8 grid gap-5 sm:grid-cols-2">
        {projects.map((project) => (
          <article key={project.name} className={`card lift flex flex-col gap-4 p-6 ${project.image ? 'min-[900px]:col-span-2 min-[900px]:flex-row min-[900px]:items-center min-[900px]:gap-10 overflow-hidden min-[900px]:even:flex-row-reverse' : ''}`}>
            <div className="flex flex-1 flex-col gap-3">
              <h3 className="font-display text-xl font-semibold">{project.name}</h3>
              <p className="flex-1 text-sm leading-relaxed text-muted">{project.summary}</p>
              <ul className="flex flex-wrap gap-1.5" aria-label="Stack">
                {project.stack.map((item) => <li key={item} className="chip">{item}</li>)}
              </ul>
              <div className="flex flex-wrap items-center gap-2 text-sm font-semibold">
                {project.links.map((link) => (
                  <a key={link.href} href={link.href} className="pill" target="_blank" rel="noopener noreferrer">
                    {link.label}
                  </a>
                ))}
                {project.note && <span className="font-normal text-muted">{project.note}</span>}
              </div>
            </div>
            {project.image && (
              <div className="laptop -mb-6 min-[900px]:flex-1 min-[900px]:self-end" aria-hidden="true">
                <div className="laptop-screen">
                  <img src={project.image.src} srcSet={project.image.srcSet} sizes={project.image.srcSet ? '(min-width: 900px) 480px, calc(100vw - 90px)' : undefined} alt="" width="1440" height="900" loading="lazy" decoding="async" />
                </div>
                              </div>
            )}
          </article>
        ))}
      </div>
    </section>
  );
}
