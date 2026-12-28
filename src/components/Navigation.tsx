import { useRef } from 'react';
import GlassFilter, { useLens } from './GlassFilter';
import ThemeToggle from './ThemeToggle';

export default function Navigation({ path }: { path: string }) {
  const home = path === '/';
  const link = 'rounded-full px-3 py-1.5 font-medium text-ink/80 transition hover:bg-accent-soft hover:text-accent';
  const current = 'aria-[current=page]:underline aria-[current=page]:decoration-corona aria-[current=page]:decoration-2 aria-[current=page]:underline-offset-8';
  const bar = useRef<HTMLDivElement>(null);
  const lens = useLens(bar);

  return (
    <header className="segment site-header fixed inset-x-0 z-50">
      <GlassFilter lens={lens} />
      <div ref={bar} data-lens={lens ? '' : undefined} className="glass mx-auto flex max-w-[calc(76rem-2.5rem)] items-center justify-between rounded-[1.75rem] py-2 pr-2 pl-5 sm:pl-6">
        <a href={home ? '#top' : '/'} aria-label="Adithya Shankaran" className="font-display text-base font-semibold tracking-tight whitespace-nowrap sm:text-xl">
          Adithya<span className="max-sm:sr-only"> Shankaran</span>
        </a>
        <div className="flex items-center gap-1 text-sm">
          <a href="/lab" aria-current={path === '/lab' ? 'page' : undefined} className={`${link} ${current}`}>Lab</a>
          <a href="/activity" aria-current={path === '/activity' ? 'page' : undefined} className={`${link} ${current}`}>Activity</a>
          <a href={home ? '#principles' : '/#principles'} className={`${link} hidden md:block`}>How I build</a>
          <a href={home ? '#contact' : '/#contact'} className={`${link} hidden md:block`}>Let’s connect</a>
          <a href="/Adithya_Shankaran_Resume.pdf" className={`${link} hidden sm:block`}>Resume</a>
          <ThemeToggle />
        </div>
      </div>
    </header>
  );
}
