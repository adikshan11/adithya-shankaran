import Fresh from './Fresh';
import { profile } from '../content';

export default function Footer() {
  return (
    <footer className="segment site-footer mx-auto max-w-[76rem] px-5">
      <p><Fresh text={() => `© ${new Date().getFullYear()} ${profile.name}`} /></p>
      <a href="/activity">AI activity</a>
    </footer>
  );
}
