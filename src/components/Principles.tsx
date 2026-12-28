import { useEffect, useRef } from 'react';
import { metrics, principles } from '../content';
import Rich from './Rich';
import SectionHeading from './SectionHeading';

export default function Principles() {
  const rail = useRef<HTMLDivElement>(null);
  const slider = useRef<HTMLInputElement>(null);
  const room = () => rail.current!.scrollWidth - rail.current!.clientWidth;
  // Cards snap into place when swiped or wheeled. While the slider drives, they must not: snapping pulls the thumb
  // away from the pointer.
  const snap = (on: boolean) => () => void rail.current!.toggleAttribute('data-free', !on);

  // the side with more cards to scroll to fades out, so a cut card reads as "more this way"
  const fade = () => {
    const row = rail.current!;
    row.toggleAttribute('data-before', row.scrollLeft > 1);
    row.toggleAttribute('data-after', row.scrollLeft < room() - 1);
  };
  useEffect(() => {
    fade();
    if (typeof ResizeObserver === 'undefined') return;
    const sized = new ResizeObserver(fade);
    sized.observe(rail.current!);
    return () => sized.disconnect();
  }, []);

  return (
    <section id="principles" aria-labelledby="principles-heading" className="py-8">
      <SectionHeading id="principles-heading" mark="mirror" title="How I build" />
      <p className="mt-3 text-muted">Six rules I work by, each with the work it came from.</p>
      <dl className="metrics">
        {metrics.map((metric) => (
          <div key={metric.value}>
            <dt className="sr-only">{metric.label}</dt>
            <dd className="font-display text-[31px] font-semibold tracking-tight">{metric.value}</dd>
            <dd className="mt-1 text-[13px] leading-snug text-muted">{metric.label}</dd>
          </div>
        ))}
      </dl>
      <div
        ref={rail}
        className="rail"
        role="group"
        aria-label="How I build"
        tabIndex={0}
        onPointerDown={snap(true)}
        onWheel={snap(true)}
        onKeyDown={snap(true)}
        onScroll={() => {
          fade();
          // while the slider drives, it leads: writing the rounded scroll position back would nudge the thumb
          if (!rail.current!.hasAttribute('data-free')) slider.current!.value = String(room() ? (rail.current!.scrollLeft / room()) * 100 : 0);
        }}
      >
        {principles.map((principle) => (
          <article key={principle.title} className="card p-6">
            <h3 className="font-display text-base font-semibold">{principle.title}</h3>
            <p className="mt-1 text-[13px] font-medium text-accent">{principle.kind}</p>
            <p className="mt-3 text-sm leading-relaxed text-muted"><Rich text={principle.text} /></p>
          </article>
        ))}
      </div>
      <input
        ref={slider}
        type="range"
        className="slider"
        min="0"
        max="100"
        step="any"
        defaultValue="0"
        aria-label="Scroll the rules"
        onPointerDown={snap(false)}
        onKeyDown={(event) => {
          // "any" steps make the arrow keys crawl, so they move a card's worth
          const way = { ArrowRight: 1, ArrowUp: 1, ArrowLeft: -1, ArrowDown: -1 }[event.key];
          if (!way) return;
          event.preventDefault();
          snap(false)();
          event.currentTarget.value = String(Number(event.currentTarget.value) + way * 10);
          rail.current!.scrollTo({ left: (Number(event.currentTarget.value) / 100) * room(), behavior: 'instant' });
        }}
        onChange={(event) => rail.current!.scrollTo({ left: (Number(event.target.value) / 100) * room(), behavior: 'instant' })}
      />
    </section>
  );
}
