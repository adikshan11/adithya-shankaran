import { useEffect, useRef, useState } from 'react';
import { Diagram, type Stage } from './Pipeline';

const STAGES = ['Extract', 'Process in Dataproc', 'Quality check', 'Load into BigQuery', 'Refresh reports'];
const STEP_MS = 800;

// how one choice plays out: a state and a short note for each stage, and whether it was the right call
// `clue` is the table row that gave it away, shown only once the run is over
type Choice = { label: string; good: boolean; path: [Stage, string?][]; title: string; fact: string; why: string; lesson: string; clue?: number };

const done = (note?: string): [Stage, string?] => ['done', note];
const failed = (note: string): [Stage, string?] => ['failed', note];
// it ran, but what it produced is wrong
const warned = (note: string): [Stage, string?] => ['warning', note];
const waiting: [Stage, string?] = ['waiting'];

/* Two incidents. The three answers look alike on purpose; one of them is safe. The numbers are made up. */
const cases: { tab: string; brief: string; choices: Choice[] }[] = [
  {
    tab: 'Monday’s batches',
    brief: 'A weekend sale ran all day, midnight to midnight. Three batches arrived and one is safe to load.',
    choices: [
      {
        label: 'Load A',
        good: false,
        path: [done(), done(), done('No repeats, volume above usual'), done(), warned('6 hours of sales missing')],
        title: 'Incomplete data loaded',
        fact: '6 hours of sales missing',
        why: 'The sale ran until midnight, but the extract stopped at 17:58. Higher volume hid the gap.',
        lesson: 'Validate completeness and freshness alongside volume and uniqueness.',
        clue: 3,
      },
      {
        label: 'Load B',
        good: false,
        path: [done(), done(), failed('212 orders appear twice'), waiting, waiting],
        title: 'Held at the quality check',
        fact: '212 repeated rows',
        why: '61,940 rows but 61,728 orders. Nothing was loaded.',
        lesson: 'Test that order IDs are unique before loading.',
        clue: 1,
      },
      {
        label: 'Load C',
        good: true,
        path: [done(), done(), done('Every order once, day complete'), done(), done()],
        title: 'Safe load',
        fact: 'Reports are up to date',
        why: 'The 31% jump is the sale. Every order appears once and the day is complete.',
        lesson: 'Judge volume against the day, not the average.',
      },
    ],
  },
  {
    tab: 'The 3 a.m. job',
    brief: 'One job is holding up the morning reports. What do you do?',
    choices: [
      {
        label: 'Give it till 5',
        good: false,
        path: [done(), warned('Cut off at 4 h, marked success'), done('Passed on partial data'), done(), warned('Stale, and nobody was told')],
        title: 'Stale reports, no alert',
        fact: 'Stopped at 4 hours, marked success',
        why: 'Everything downstream ran on partial data.',
        lesson: 'A timeout must fail the job, not pass it.',
      },
      {
        label: 'Stop and re-run',
        good: true,
        path: [done(), done('Re-run took 38 min'), done(), done(), done('Ready before 6')],
        title: 'Recovered',
        fact: 'Reports ready before 6',
        why: 'A job far past its usual time is stuck, not slow. The re-run took 38 minutes.',
        lesson: 'Give each job a time limit that fails and alerts.',
      },
      {
        label: 'Start a second run',
        good: false,
        path: [done(), done('Both runs finish'), failed('Every order twice'), waiting, waiting],
        title: 'Held at the quality check',
        fact: 'Every order appears twice',
        why: 'The first run was still writing. Nothing was loaded.',
        lesson: 'Stop the stuck run first, and make re-runs safe to repeat.',
      },
    ],
  },
];

const batches = [
  ['Orders', '48,000', '52,300', '61,940', '61,730'],
  ['Unique order IDs', '48,000', '52,300', '61,728', '61,730'],
  ['Revenue vs usual', '', '+9%', '+32%', '+31%'],
  ['Latest order', '23:59', '17:58', '23:59', '23:59'],
];

const job = [
  ['Usual run', '40 min'],
  ['Running for', '3 h 50 min'],
  ['Platform time limit', '4 h'],
  ['Time now', '3:10 a.m.'],
  ['Reports due', '6:00 a.m.'],
];

export default function Floodgate() {
  const [which, setWhich] = useState(0);
  const [run, setRun] = useState<{ pick: number; at: number } | null>(null);
  const picture = useRef<HTMLDivElement>(null);
  const current = cases[which];
  const choice = run ? current.choices[run.pick] : null;
  // the run goes as far as its last stage that does not merely wait
  const last = choice ? choice.path.reduce((end, [state], i) => (state === 'waiting' ? end : i), 0) : 0;
  const over = !!run && run.at > last;

  useEffect(() => {
    if (!run || over) return;
    const timer = setTimeout(() => setRun({ ...run, at: run.at + 1 }), STEP_MS);
    return () => clearTimeout(timer);
  }, [run, over]);

  const stuck = which === 1;
  const steps: [Stage, string?][] = STAGES.map((_, i) => {
    // before a choice: the stuck job sits in Dataproc, the batches wait at the door
    if (!choice || !run) return stuck && i === 0 ? done() : stuck && i === 1 ? ['running', '3 h 50 min so far'] : waiting;
    if (over || i < run.at) return choice.path[i];
    return i === run.at ? ['running'] : waiting;
  });
  const calm = () => window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
  const choose = (pick: number) => {
    setRun({ pick, at: calm() ? STAGES.length : stuck ? 1 : 0 });
    // one column on a phone: bring the run into view
    if (window.matchMedia?.('(max-width: 899px)').matches) picture.current?.scrollIntoView?.({ block: 'nearest', behavior: calm() ? 'instant' : 'smooth' });
  };
  const open = (next: number) => {
    setWhich(next);
    setRun(null);
  };

  return (
    <div className="gate">
      <div className="gate-panel">
        <div className="gate-tabs" role="group" aria-label="Choose a case">
          {cases.map((item, i) => (
            <button key={item.tab} type="button" aria-pressed={which === i} onClick={() => open(i)}>{item.tab}</button>
          ))}
        </div>
        <p className="gate-brief">{current.brief}</p>

        {stuck ? (
          <table className="gate-table is-facts">
            <tbody>
              {job.map(([name, value]) => (
                <tr key={name}>
                  <th scope="row">{name}</th>
                  <td>{value}</td>
                </tr>
              ))}
            </tbody>
          </table>
        ) : (
          <table className="gate-table">
            <thead>
              <tr>
                <td />
                {['Usual', 'A', 'B', 'C'].map((name, column) => (
                  <th key={name} scope="col" className={run && column === run.pick + 1 ? 'is-picked' : undefined}>{name}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {batches.map(([name, ...values], row) => (
                <tr key={name}>
                  <th scope="row">{name}</th>
                  {values.map((value, column) => {
                    const picked = !!run && column === run.pick + 1;
                    const clue = picked && over && choice!.clue === row;
                    return <td key={column} className={clue ? 'is-picked is-clue' : picked ? 'is-picked' : undefined}>{value}</td>;
                  })}
                </tr>
              ))}
            </tbody>
          </table>
        )}
        <div className={stuck ? 'gate-choices is-long' : 'gate-choices'} role="group" aria-label="Your call">
          {current.choices.map((option, i) => (
            <button key={option.label} type="button" className="gate-call" aria-pressed={run?.pick === i} onClick={() => choose(i)}>{option.label}</button>
          ))}
        </div>

      </div>

      <div className="gate-picture" ref={picture}>
        <Diagram
          stages={choice || stuck ? steps.map(([state]) => state) : undefined}
          notes={steps.map(([, note]) => note)}
          limit={stuck && !over ? `limit-${run?.pick ?? 'none'}` : undefined}
        />
        {/* the same run in words, for a screen reader */}
        <ol className="sr-only" aria-label="Run">
          {steps.map(([state, note], i) => <li key={STAGES[i]}>{STAGES[i]}, {state}{note && `: ${note}`}</li>)}
        </ol>
      </div>

      <div className="gate-after">
        <div className={over ? (choice!.good ? 'gate-result is-good' : 'gate-result is-bad') : 'gate-result'} aria-live="polite">
          {over && (
            <>
              <div>
                <h2>{choice!.title}</h2>
                <p className="gate-fact">{choice!.fact}</p>
              </div>
              <div>
                <h3>What happened</h3>
                <p>{choice!.why}</p>
              </div>
              <div>
                <h3>Takeaway</h3>
                <p>{choice!.lesson}</p>
              </div>
            </>
          )}
        </div>
        <p className="gate-foot">
          {run && (
            <button type="button" className="pill" onClick={() => setRun(null)}>
              <svg viewBox="0 0 16 16" aria-hidden="true"><path d="M3 8a5 5 0 1 0 1.6-3.7M4.5 1.5v3h3" /></svg>
              Reset
            </button>
          )}
          <a className="gate-more" href="/case/stuck-jobs">The stuck job case study</a>
        </p>
      </div>
    </div>
  );
}
