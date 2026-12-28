import { useEffect, useState } from 'react';

/* The work in one picture: order, shop and support systems flow through Dataproc, a quality check and BigQuery into
   reports. A visitor can run it: a healthy load, bad data stopped at the check, or a job that hits its time limit. */
const sources = ['OMS', 'Hybris', 'Shopify', 'Zendesk'];
const centre = (i: number) => 50 + i * 100;
const feed = (i: number) => `M${centre(i)} 46C${centre(i)} 122 200 92 200 170`;
const toCheck = 'M200 208V240';
const toStore = 'M200 278V322';
const toReports = 'M200 460V506';
/* A superellipse, the same corner family as the cards. */
const vessel = 'M200 322C300 322 320 332 320 391S300 460 200 460 80 450 80 391 100 322 200 322Z';
const wave = 'M0 378q30-14 60 0t60 0t60 0t60 0t60 0t60 0t60 0t60 0V480H0Z';

/* Steps: 1 extract, 2 process, 3 check, 4 load. A failing run stops at its own step. */
const scenarios = {
  healthy: { label: 'Healthy load', stops: 4, result: 'Loaded. Reports are up to date.' },
  bad: { label: 'Bad data', stops: 3, result: 'Quality check failed. Nothing loaded.' },
  stuck: { label: 'Stuck job', stops: 2, result: 'Time limit hit. Job failed and alerted.' },
} as const;
type Scenario = keyof typeof scenarios;
const running = ['Extracting', 'Processing', 'Checking quality', 'Loading'];
const STEP_MS = 900;

function Pipe({ d, on = true, delay = 0 }: { d: string; on?: boolean; delay?: number }) {
  return (
    <>
      <path className="pipe" d={d} />
      <path className={on ? 'pipe-flow' : 'pipe-flow is-off'} d={d} pathLength={100} style={{ animationDelay: `${delay}s` }} />
    </>
  );
}

function Node({ x, y, width, label, state = '' }: { x: number; y: number; width: number; label: string; state?: string }) {
  return (
    <g className={state}>
      <rect className="node" x={x - width / 2} y={y} width={width} height="38" rx="19" />
      <text x={x} y={y + 25}>{label}</text>
    </g>
  );
}

export default function Pipeline() {
  const [run, setRun] = useState<{ scenario: Scenario; step: number; id: number } | null>(null);
  const stops = run ? scenarios[run.scenario].stops : 4;
  const done = run !== null && run.step > stops;

  useEffect(() => {
    if (!run || done) return;
    // A stuck job stays longer on its last step while the time limit fills.
    const wait = run.scenario === 'stuck' && run.step === stops ? STEP_MS * 2 : STEP_MS;
    const timer = setTimeout(() => setRun({ ...run, step: run.step + 1 }), wait);
    return () => clearTimeout(timer);
  }, [run, done, stops]);

  const start = (scenario: Scenario) => {
    const calm = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
    setRun({ scenario, step: calm ? scenarios[scenario].stops + 1 : 1, id: (run?.id ?? 0) + 1 });
  };

  const reached = (step: number) => !run || (run.step >= step && stops >= step);
  const failed = done && run.scenario !== 'healthy';
  const state = (step: number) => {
    if (!run) return '';
    if (failed && step === stops) return 'is-failed';
    return reached(step) ? 'is-on' : 'is-idle';
  };

  return (
    <div className="lab">
      <svg className={failed ? 'pipeline is-stopped' : 'pipeline'} viewBox="0 0 400 548" role="img" aria-label={`${sources.join(', ')} flow through Dataproc and a quality check into BigQuery, then into sales and demand reports`}>
        {sources.map((name, i) => (
          <g key={name} className="source">
            <Pipe d={feed(i)} delay={-i * 0.55} />
            <Node x={centre(i)} y={8} width={92} label={name} />
          </g>
        ))}
        <Pipe d={toCheck} on={reached(3)} />
        <Node x={200} y={170} width={128} label="Dataproc" state={state(2)} />
        {run?.scenario === 'stuck' && run.step >= 2 && <rect key={run.id} className={failed ? 'limit is-failed' : 'limit'} x="128" y="162" width="144" height="54" rx="27" pathLength={100} />}
        <Pipe d={toStore} on={reached(4)} delay={-0.6} />
        <Node x={200} y={240} width={168} label="Quality check" state={state(3)} />
        <g className={state(4)}>
          <clipPath id="vessel">
            <path d={vessel} />
          </clipPath>
          <path className="node" d={vessel} />
          <g clipPath="url(#vessel)">
            <path className="water" d={wave} />
          </g>
          <text className="store" x="200" y="422">BigQuery</text>
          <path className="rim" d={vessel} />
        </g>
        <Pipe d={toReports} on={reached(4)} delay={-1} />
        <Node x={200} y={506} width={248} label="Sales and demand reports" state={state(4)} />
      </svg>
      <div className="lab-controls" role="group" aria-label="Run the pipeline">
        {(Object.keys(scenarios) as Scenario[]).map((key) => (
          <button key={key} type="button" className="pill" aria-pressed={run?.scenario === key} onClick={() => start(key)}>
            {scenarios[key].label}
          </button>
        ))}
      </div>
      <p className={failed ? 'lab-status is-failed' : 'lab-status'} aria-live="polite">
        {!run ? 'Simulation: pick a run.' : done ? scenarios[run.scenario].result : `${running[run.step - 1]}…`}
      </p>
    </div>
  );
}
