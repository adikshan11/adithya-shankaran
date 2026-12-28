import { useEffect, useState } from 'react';
import Fresh from './Fresh';
import { GateIcon, OutIcon, PinIcon, UpIcon } from './Icons';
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
      <p className="footer-brand">
        <GateIcon />
        <span>
          <Fresh text={() => profile.name} />
          <span className="footer-role">{profile.role}</span>
        </span>
      </p>
      <p className="footer-place">
        <PinIcon />
        Gurugram
        {time && <time>{time} IST</time>}
      </p>
      <nav aria-label="Footer" className="footer-links">
        <a href="https://github.com/adikshan11" target="_blank" rel="noopener noreferrer">GitHub<OutIcon /></a>
        <a href="/activity">AI activity</a>
        <a href="#top" aria-label="Back to top"><UpIcon /></a>
      </nav>
    </footer>
  );
}
