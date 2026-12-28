import Pipeline from '../components/Pipeline';

export default function LabPage() {
  return (
    <section aria-labelledby="lab-heading" className="py-8">
      <h1 id="lab-heading" className="page-title">Would you load this data?</h1>
      <Pipeline lab />
      <p className="page-next"><a className="pill" href="/case/stuck-jobs">The stuck job case study</a></p>
    </section>
  );
}
