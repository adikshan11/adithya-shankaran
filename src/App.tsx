import Footer from './components/Footer';
import Experience from './components/Experience';
import ActivityTeaser from './components/ActivityTeaser';
import AiUsage from './components/AiUsage';
import Navigation from './components/Navigation';
import PianoKeys from './components/PianoKeys';
import PianoRoom from './components/PianoRoom';
import Pipeline from './components/Pipeline';
import Principles from './components/Principles';
import Projects from './components/Projects';
import Rich from './components/Rich';
import SectionHeading from './components/SectionHeading';
import SocialLinks from './components/SocialLinks';
import StatusBoard from './components/StatusBoard';
import Toolkit from './components/Toolkit';
import { profile } from './content';
import CasePage from './pages/CasePage';
import LabPage from './pages/LabPage';
import type { Route } from './routes';

export default function App({ path = '/' }: { path?: Route }) {
  return (
    <>
      <a href="#top" className="sr-only focus:not-sr-only focus:fixed focus:top-2 focus:left-2 focus:z-[60]">
        Skip to content
      </a>
      <Navigation path={path} />
      <main id="top" className="segment mx-auto max-w-[76rem] px-5 pt-28">
        {path === '/lab' && <LabPage />}
        {path === '/activity' && <AiUsage />}
        {path === '/case/stuck-jobs' && <CasePage />}
        {path === '/' && (
          <>
        <section aria-labelledby="name-heading" className="hero">
          <div className="hero-title">
            <p className="text-base font-medium text-accent">{profile.role} at {profile.company}</p>
            <h1 id="name-heading" className="headline">
              {profile.headline.map((part) => (
                <span key={part}>{part}</span>
              ))}
            </h1>
          </div>
          <Pipeline />
          <div className="hero-body">
          {profile.intro.map((paragraph, index) => (
            <p key={paragraph} className={`relative leading-relaxed text-muted ${index === 0 ? 'mt-4 text-lg' : 'mt-3'}`}>
              <Rich text={paragraph} slots={{ piano: <PianoKeys /> }} />
            </p>
          ))}
          <div className="mt-6 flex flex-wrap items-center gap-3">
            <a href="/Adithya_Shankaran_Resume.pdf" className="liquid">
              <span className="liquid-water" aria-hidden="true" />
              <span className="liquid-label">Resume</span>
            </a>
            <SocialLinks />
          </div>
          <StatusBoard />
          </div>
        </section>

        <Experience />
        <Principles />
        <Projects />
        <ActivityTeaser />
        <Toolkit />
        <PianoRoom />

        <section id="contact" aria-labelledby="contact-heading" className="py-8">
          <SectionHeading id="contact-heading" mark="meet" title="Let’s connect" />
          <p className="mt-3 text-muted">Open to data engineering and data platform roles: on-site, hybrid or remote. Email reaches me fastest.</p>
          <ul className="mt-6 flex flex-wrap gap-3">
            {profile.socials.map((social) => (
              <li key={social.label}>
                <a
                  href={social.href}
                  target={social.href.startsWith('http') ? '_blank' : undefined}
                  rel={social.href.startsWith('http') ? 'noopener noreferrer' : undefined}
                  className="pill"
                >
                  <span className="font-semibold">{social.label}</span>
                  <span className="text-muted">{social.handle}</span>
                </a>
              </li>
            ))}
          </ul>
        </section>
          </>
        )}
      </main>
      <Footer />
    </>
  );
}
