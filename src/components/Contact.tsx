import { OutIcon, PageIcon } from './Icons';
import { profile } from '../content';

const [email, linkedin] = profile.socials;

export default function Contact() {
  return (
    <section id="contact" aria-labelledby="contact-heading" className="contact py-8">
      <div>
        <h2 id="contact-heading" className="contact-title">Let’s build reliable data systems.</h2>
        <p className="mt-4 text-muted">Open to data engineering and data platform roles: on-site, hybrid or remote. Email reaches me fastest.</p>
        <div className="mt-6 flex flex-wrap gap-3">
          <a className="pill is-filled" href={email.href}>Email me<OutIcon /></a>
          <a className="pill" href={linkedin.href} target="_blank" rel="noopener noreferrer">LinkedIn<OutIcon /></a>
        </div>
      </div>
      <a className="resume-card" href="/Adithya_Shankaran_Resume.pdf">
        <PageIcon />
        <span className="resume-title">Résumé</span>
        <span className="text-muted">Experience, projects and skills.</span>
        <span className="resume-foot">
          <span className="resume-open">View résumé<OutIcon /></span>
          <span className="resume-note">PDF, 1 page</span>
        </span>
      </a>
    </section>
  );
}
