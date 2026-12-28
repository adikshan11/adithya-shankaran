import { useState } from 'react';
import { experience, tenure } from '../content';
import { XebiaMark } from './Icons';
import Fresh from './Fresh';
import SectionHeading from './SectionHeading';

const SHOWN = 3;

export default function Experience() {
  const [open, setOpen] = useState<string[]>([]);

  return (
    <section id="experience" aria-labelledby="experience-heading" className="pt-14 pb-8">
      <SectionHeading id="experience-heading" mark="orbit" title="Experience" />
      <article className="mt-8">
        <div className="flex items-start gap-4">
          <XebiaMark className="size-12 shrink-0" />
          <div>
            <h3 className="text-lg font-semibold">{experience.company}</h3>
            <p className="text-sm">
              <Fresh text={() => `${experience.title} · ${tenure(experience.start).split(' · ')[1]}`} />
            </p>
            <p className="text-xs text-muted">{experience.location}</p>
          </div>
        </div>
        <ol className="mt-8 space-y-12">
          {experience.roles.map((role) => (
            <li key={role.title} className="role">
              <div className="role-head">
                <h4 className="text-xl leading-snug font-semibold">{role.title}</h4>
                <p className="mt-1 text-[13px] text-muted">{role.context}</p>
                <p className="text-[13px] text-muted"><Fresh text={() => tenure(role.start, role.end)} /></p>
                <ul className="mt-3 flex flex-wrap gap-1.5" aria-label="Stack">
                  {role.stack.map((item) => <li key={item} className="chip">{item}</li>)}
                </ul>
              </div>
              <ul className={open.includes(role.title) ? 'points is-open' : 'points'}>
                {role.points.map((point) => (
                  <li key={point.topic}>
                    <strong className="font-semibold text-ink">{point.topic}</strong>: {point.text}
                  </li>
                ))}
              </ul>
              {role.points.length > SHOWN && (
                <button
                  type="button"
                  className="pill points-more"
                  aria-expanded={open.includes(role.title)}
                  onClick={() => setOpen((all) => (all.includes(role.title) ? all.filter((title) => title !== role.title) : [...all, role.title]))}
                >
                  {open.includes(role.title) ? 'Show less' : `Show all ${role.points.length}`}
                </button>
              )}
            </li>
          ))}
        </ol>
      </article>
    </section>
  );
}
