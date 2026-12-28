import { useEffect, useState } from 'react';
import Fresh from './Fresh';
import { profile } from '../content';

const clock = () => new Intl.DateTimeFormat('en-IN', { hour: 'numeric', minute: '2-digit', hour12: true, timeZone: 'Asia/Kolkata' }).format(new Date());

export default function Footer() {
  // Filled in after load: a time written at build would be wrong.
  const [time, setTime] = useState('');
  useEffect(() => {
    setTime(clock());
    const tick = setInterval(() => setTime(clock()), 15_000);
    return () => clearInterval(tick);
  }, []);

  return (
    <footer className="segment site-footer mx-auto max-w-[76rem] px-5">
      <span className="footer-name"><Fresh text={() => `© ${new Date().getFullYear()} ${profile.name}`} /></span>
      <span className="footer-time">Gurugram{time && <> · <time>{time} IST</time></>}</span>
      <nav aria-label="Footer" className="footer-links">
        <a href="/lab">Lab</a>
        <a href="/activity">Activity</a>
        <a href="/case/stuck-jobs">Case study</a>
        <a href="https://github.com/adikshan11" target="_blank" rel="noopener noreferrer">GitHub</a>
        <a href="/Adithya_Shankaran_Resume.pdf">Résumé</a>
        <a href="#top" className="footer-top" aria-label="Back to top">
          <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 19V5M6 11l6-6 6 6" /></svg>
        </a>
      </nav>
    </footer>
  );
}
