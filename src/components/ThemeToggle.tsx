import { useEffect, useState, type MouseEvent } from 'react';
import { flushSync } from 'react-dom';

type Theme = 'light' | 'dark';

function initialTheme(): Theme {
  if (typeof document === 'undefined') return 'light';
  const set = document.documentElement.dataset.theme;
  if (set === 'light' || set === 'dark') return set;
  return window.matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light';
}

export default function ThemeToggle() {
  const [theme, setTheme] = useState<Theme>('light');
  const [ready, setReady] = useState(false);
  const [turned, setTurned] = useState(false);

  useEffect(() => {
    setTheme(initialTheme());
    setReady(true);
  }, []);

  useEffect(() => {
    if (!ready) return;
    document.documentElement.dataset.theme = theme;
    document.querySelector('meta[name="theme-color"]')?.setAttribute('content', theme === 'dark' ? '#081a20' : '#edf3f1');
  }, [theme, ready]);

  function toggle(event: MouseEvent<HTMLButtonElement>) {
    const next = theme === 'dark' ? 'light' : 'dark';
    const apply = () => {
      setTheme(next);
      setTurned(true);
      document.documentElement.dataset.theme = next;
    };
    try {
      localStorage.setItem('theme', next);
    } catch {}
    // Where the browser can, the new theme spreads out from the button like a shadow crossing the page.
    if (!document.startViewTransition || matchMedia('(prefers-reduced-motion: reduce)').matches) return apply();
    const box = event.currentTarget.getBoundingClientRect();
    document.documentElement.style.setProperty('--from-x', `${box.left + box.width / 2}px`);
    document.documentElement.style.setProperty('--from-y', `${box.top + box.height / 2}px`);
    document.startViewTransition(() => flushSync(apply));
  }

  return (
    <button type="button" aria-label="Dark theme" aria-pressed={theme === 'dark'} onClick={toggle} className="eclipse" data-turned={turned || undefined}>
      <svg viewBox="0 0 32 32" aria-hidden="true">
        <mask id="eclipse-mask">
          <rect width="32" height="32" fill="#fff" />
          <circle className="eclipse-cut" cx="16" cy="16" r="8" fill="#000" />
        </mask>
        <circle className="eclipse-corona" cx="16" cy="16" r="11" />
        <circle className="eclipse-disc" cx="16" cy="16" r="8.5" mask="url(#eclipse-mask)" />
      </svg>
    </button>
  );
}
