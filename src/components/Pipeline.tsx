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

/* Steps: 1 extract, 2 process, 3 check, 4 load. A failing run stops at its own step and asks what to do. */
const scenarios = {
  healthy: { label: 'Healthy load', stops: 4, result: 'Loaded. Reports are up to date.' },
  bad: {
    label: 'Bad data',
    stops: 3,
    result: 'Quality check failed. Nothing loaded yet.',
    choices: [
      { label: 'Hold and fix', good: true, result: 'Bad rows fixed, then loaded. Reports are correct.' },
      { label: 'Load anyway', good: false, result: 'Bad rows are now in the reports.' },
    ],
  },
  stuck: {
    label: 'Stuck job',
    stops: 2,
    result: 'The job is still running.',
    choices: [
      { label: 'Fail it at its limit', good: true, result: 'Failed, alerted and re-run. Reports are up to date.' },
      { label: 'Leave it running', good: false, result: 'Stopped at 4 hours but shown as success. Reports are stale.' },
    ],
  },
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

type Run = { scenario: Scenario; step: number; id: number; choice?: number; log: string[] };

export default function Pipeline({ lab = false }: { lab?: boolean }) {
  const [run, setRun] = useState<Run | null>(null);
  const info = run && scenarios[run.scenario];
  const choice = info && 'choices' in info && run.choice !== undefined ? info.choices[run.choice] : null;
  // A good fix carries the run through to the reports; loading bad rows does too, but leaves them marked.
  const stops = !run ? 4 : choice && (choice.good || run.scenario === 'bad') ? 4 : scenarios[run.scenario].stops;
  const done = run !== null && run.step > stops;

  useEffect(() => {
    if (!run || done) return;
    const timer = setTimeout(() => {
      const next = run.step + 1;
      const line = next > stops ? (choice ? choice.result : scenarios[run.scenario].result) : running[next - 1];
      setRun({ ...run, step: next, log: [...run.log, line] });
    }, run.scenario === 'stuck' && run.step === 2 && !choice ? STEP_MS * 2 : STEP_MS);
    return () => clearTimeout(timer);
  }, [run, done, stops, choice]);

  const calm = () => window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
  const start = (scenario: Scenario) => {
    const last = scenarios[scenario].stops;
    const skipped = calm() ? [...running.slice(0, last), scenarios[scenario].result] : [running[0]];
    setRun({ scenario, step: calm() ? last + 1 : 1, id: (run?.id ?? 0) + 1, log: skipped });
  };
  const decide = (index: number) => {
    if (!run || !info || !('choices' in info)) return;
    const picked = info.choices[index];
    const through = picked.good || run.scenario === 'bad';
    // Loading carries on from the step that stopped; leaving a stuck job changes nothing but the outcome.
    const step = !through ? run.step : calm() ? 5 : scenarios[run.scenario].stops;
    const log = [...run.log, `You chose: ${picked.label}`, ...(!through || calm() ? [picked.result] : [])];
    setRun({ ...run, choice: index, step, log });
  };

  const bad = done && run.scenario !== 'healthy' && !choice?.good;
  const state = (step: number) => {
    if (!run) return '';
    if (bad && step === (choice && run.scenario === 'bad' ? 4 : stops)) return 'is-failed';
    return run.step >= step && stops >= step ? 'is-on' : 'is-idle';
  };
  const reached = (step: number) => !run || (run.step >= step && stops >= step);
  const failed = bad;
  const asking = done && info && 'choices' in info && !choice;

  return (
    <div className={lab ? 'lab is-page' : 'lab'}>
      <svg className={failed ? 'pipeline is-stopped' : 'pipeline'} viewBox="0 0 400 548" role="img" aria-label={`${sources.join(', ')} flow through Dataproc and a quality check into BigQuery, then into sales and demand reports`}>
        {sources.map((name, i) => (
          <g key={name} className="source">
            <Pipe d={feed(i)} delay={-i * 0.55} />
            <Node x={centre(i)} y={8} width={92} label={name} />
          </g>
        ))}
        <Pipe d={toCheck} on={reached(3)} />
        <Node x={200} y={170} width={128} label="Dataproc" state={state(2)} />
        {run?.scenario === 'stuck' && run.step >= 2 && !choice?.good && <rect key={run.id} className={failed ? 'limit is-failed' : 'limit'} x="128" y="162" width="144" height="54" rx="27" pathLength={100} />}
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
      {lab ? (
        <div className="lab-panel">
          <div className="lab-controls" role="group" aria-label="Run the pipeline">
            {(Object.keys(scenarios) as Scenario[]).map((key) => (
              <button key={key} type="button" className="pill" aria-pressed={run?.scenario === key} onClick={() => start(key)}>
                {scenarios[key].label}
              </button>
            ))}
          </div>
          <p className={failed ? 'lab-status is-failed' : 'lab-status'} aria-live="polite">
            {!run ? '' : done ? (choice ? choice.result : scenarios[run.scenario].result) : `${running[run.step - 1]}…`}
          </p>
          {asking && (
            <div className="lab-controls" role="group" aria-label="Your call">
              {info.choices.map((option, index) => (
                <button key={option.label} type="button" className="pill lab-choice" onClick={() => decide(index)}>{option.label}</button>
              ))}
            </div>
          )}
          {run && (
            <ol className="lab-log" aria-label="Event log">
              {run.log.slice(0, done ? -1 : undefined).map((line, index) => <li key={`${run.id}-${index}`}>{line}</li>)}
            </ol>
          )}
        </div>
      ) : (
        <a className="lab-open" href="/floodgate" aria-label="Open the floodgate" title="Open the floodgate">
          {/* a sluice gate half raised over water, filled like the BigQuery store */}
          <svg viewBox="0 0 24 24" aria-hidden="true">
            <path className="gate-water" d="M3 18c1.5-1.4 3-1.4 4.500 0s3 1.400 4.500 0 3-1.400 4.500 0 3 1.400 4.500 0V21H3z" />
            <path d="M5 15V3M19 15V3M5 5h14M8 5v5.500c0 .8.700 1.500 1.500 1.500h5c.8 0 1.500-.7 1.500-1.500V5M3 18c1.500-1.4 3-1.4 4.500 0s3 1.400 4.500 0 3-1.400 4.500 0 3 1.400 4.500 0" />
          </svg>
        </a>
      )}
    </div>
  );
}
