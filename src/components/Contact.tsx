import { OutIcon } from './Icons';
import { profile } from '../content';

const [email, linkedin] = profile.socials;

export default function Contact() {
  return (
    <section id="contact" aria-labelledby="contact-heading" className="contact py-8">
      <div>
        <h2 id="contact-heading" className="contact-title">Let’s analyze data together.</h2>
        <p className="mt-4 text-muted">Open to data engineering and data platform roles: on-site, hybrid or remote. Email reaches me fastest.</p>
        <div className="mt-6 flex flex-wrap gap-3">
          <a className="pill is-filled" href={email.href}>Email me<OutIcon /></a>
          <a className="pill" href={linkedin.href} target="_blank" rel="noopener noreferrer">LinkedIn<OutIcon /></a>
        </div>
      </div>
      <a className="card resume-card" href="/Adithya_Shankaran_Resume.pdf">
        <span className="resume-title">Résumé</span>
        <span className="text-muted">Experience, projects and skills on one page.</span>
        <span className="resume-open">Open PDF<OutIcon /></span>
      </a>
    </section>
  );
}
