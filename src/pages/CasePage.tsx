/* The stuck job work, told from the record: figures match the résumé. The client is not named. */
const steps = [
  { name: 'Detect', text: 'Batches stopped at the 4-hour Dataproc limit were still reported as successful.' },
  { name: 'Size', text: 'Each job got its own time limit, sized from its worst recent runs.' },
  { name: 'Fail', text: 'A job that runs past its limit now fails and raises an alert.' },
  { name: 'Name', text: 'In the shared Vertex AI pipeline framework, the alert names the task that failed.' },
];

export default function CasePage() {
  return (
    <article className="case py-8">
      <h1 className="page-title">Stuck jobs that reported success</h1>
      <h2>Problem</h2>
      <p>A batch could run to the 4-hour limit, be stopped, and still show as successful. Nobody was told the data had not arrived.</p>
      <h2>What I did</h2>
      <ol className="case-steps">
        {steps.map((step) => (
          <li key={step.name} className="card p-5">
            <h3>{step.name}</h3>
            <p>{step.text}</p>
          </li>
        ))}
      </ol>
      <h2>Trade-off</h2>
      <p>One flat limit would be simpler. A limit per job takes more work to size, but a tight flat limit stops healthy slow jobs and a loose one delays the alert.</p>
      <h2>Result</h2>
      <dl className="usage-stats">
        <div><dt>DAGs with a time limit</dt><dd>600+</dd></div>
        <div><dt>Framework tasks with their own limit</dt><dd>59</dd></div>
        <div><dt>E-commerce pipelines covered by those tasks</dt><dd>25</dd></div>
      </dl>
      <p className="page-next"><a className="pill" href="/lab">Try it in the lab</a></p>
    </article>
  );
}
