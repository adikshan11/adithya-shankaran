import { useState } from 'react';
import SectionHeading from './SectionHeading';
import usage from '../ai-usage.json';

/* Claude above the line, Codex below it, one pill per day or week, both on the same scale. */
const DAY = 86_400_000;
const time = (iso: string) => Date.parse(`${iso}T00:00:00Z`);
const compact = new Intl.NumberFormat('en', { notation: 'compact', maximumFractionDigits: 1 });
const format = (ms: number, year = false) => new Intl.DateTimeFormat('en-GB', { day: 'numeric', month: 'short', year: year ? 'numeric' : undefined, timeZone: 'UTC' }).format(ms);

const byDay = new Map((usage.days as [string, number, number][]).map(([day, claude, codex]) => [time(day), [claude, codex]]));
const start = Math.min(...byDay.keys());
const end = Math.max(...byDay.keys());
const days = Array.from({ length: (end - start) / DAY + 1 }, (_, i) => {
  const at = start + i * DAY;
  const [claude, codex] = byDay.get(at) ?? [0, 0];
  return { at, claude, codex };
});

const total = days.reduce((sum, d) => sum + d.claude + d.codex, 0);
const active = days.filter((d) => d.claude + d.codex > 0).length;
let streak = 0;
let longest = 0;
for (const d of days) {
  streak = d.claude + d.codex > 0 ? streak + 1 : 0;
  longest = Math.max(longest, streak);
}

const views = ['Daily', 'Weekly', 'Total'] as const;
type View = (typeof views)[number];

function series(view: View) {
  if (view === 'Daily') return days;
  if (view === 'Total') {
    let claude = 0;
    let codex = 0;
    return days.map((d) => ({ at: d.at, claude: (claude += d.claude), codex: (codex += d.codex) }));
  }
  const weeks = new Map<number, { at: number; claude: number; codex: number }>();
  for (const d of days) {
    const monday = d.at - ((new Date(d.at).getUTCDay() + 6) % 7) * DAY;
    const week = weeks.get(monday) ?? { at: monday, claude: 0, codex: 0 };
    weeks.set(monday, { at: monday, claude: week.claude + d.claude, codex: week.codex + d.codex });
  }
  return [...weeks.values()];
}

const WIDTH = 1000;
const HALF = 150;

export default function AiUsage() {
  const [view, setView] = useState<View>('Daily');
  const bars = series(view);
  const step = WIDTH / bars.length;
  const width = Math.min(step * 0.7, 36);
  const most = Math.max(...bars.map((d) => Math.max(d.claude, d.codex)));
  const height = (value: number) => (value ? Math.max(width, (value / most) * HALF) : 0);

  return (
    <section id="ai-usage" aria-labelledby="ai-usage-heading" className="py-8">
      <SectionHeading id="ai-usage-heading" mark="mirror" title="Claude and Codex" />
      <dl className="usage-stats">
        <div><dt>Tokens, cache included</dt><dd>{compact.format(total)}</dd></div>
        <div><dt>Active days</dt><dd>{active}</dd></div>
        <div><dt>Longest streak</dt><dd>{longest} days</dd></div>
      </dl>
      <div className="card mt-6 p-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <p className="usage-legend"><span className="is-claude">Claude</span><span className="is-codex">Codex</span></p>
          <div className="usage-views" role="group" aria-label="Chart view">
            {views.map((name) => (
              <button key={name} type="button" className="pill" aria-pressed={view === name} onClick={() => setView(name)}>{name}</button>
            ))}
          </div>
        </div>
        <svg key={view} className="usage-chart" viewBox={`0 0 ${WIDTH} ${HALF * 2 + 4}`} role="img" aria-label={`${view} tokens for Claude and Codex from ${format(start, true)} to ${format(end, true)}`}>
          {bars.map((d, i) => (
            <g key={d.at}>
              <title>{`${view === 'Weekly' ? 'Week of ' : ''}${format(d.at)}: Claude ${compact.format(d.claude)}, Codex ${compact.format(d.codex)}`}</title>
              <rect className="hit" x={i * step} y="0" width={step} height={HALF * 2 + 4} />
              <rect className="is-claude" x={i * step + (step - width) / 2} y={HALF - height(d.claude)} width={width} height={height(d.claude)} rx={width / 2} />
              <rect className="is-codex" x={i * step + (step - width) / 2} y={HALF + 4} width={width} height={height(d.codex)} rx={width / 2} />
            </g>
          ))}
        </svg>
        <p className="mt-2 flex justify-between text-[13px] text-muted">
          <span>{format(start, true)}</span>
          <span>Updated {format(time(usage.updated), true)}</span>
        </p>
      </div>
    </section>
  );
}
