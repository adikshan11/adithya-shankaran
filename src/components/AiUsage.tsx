import { useState } from 'react';
import type { CSSProperties } from 'react';
import SectionHeading from './SectionHeading';
import TokenChart from './TokenChart';
import usage from '../ai-usage.json';

/* A day grid of AI tool activity. Claude and Codex are shaded by tokens; the other tools by how much they were used. */
const names = { claude: 'Claude', codex: 'Codex', antigravity: 'Antigravity', gemini: 'Gemini', cursor: 'Cursor', copilot: 'Copilot', grok: 'Grok' } as const;
type Tool = keyof typeof names;
type Counts = Partial<Record<Tool, number>>;

const DAY = 86_400_000;
const WEEKS = 26;
const time = (iso: string) => Date.parse(`${iso}T00:00:00Z`);
const monday = (at: number) => at - ((new Date(at).getUTCDay() + 6) % 7) * DAY;
const compact = new Intl.NumberFormat('en', { notation: 'compact', maximumFractionDigits: 1 });
const format = (ms: number, options: Intl.DateTimeFormatOptions) => new Intl.DateTimeFormat('en-GB', { ...options, timeZone: 'UTC' }).format(ms);
const short = (ms: number) => format(ms, { day: 'numeric', month: 'short' });

const byDay = new Map((usage.days as [string, Counts][]).map(([day, counts]) => [time(day), counts]));
const recorded = [...byDay.keys()].sort((a, b) => a - b);
const tools = (Object.keys(names) as Tool[]).filter((tool) => recorded.some((at) => byDay.get(at)![tool]));
const tokens = (counts: Counts) => (counts.claude ?? 0) + (counts.codex ?? 0);
const total = recorded.reduce((sum, at) => sum + tokens(byDay.get(at)!), 0);

let streak = 0;
let longest = 0;
recorded.forEach((at, i) => {
  streak = i && at - recorded[i - 1] === DAY ? streak + 1 : 1;
  longest = Math.max(longest, streak);
});

/* The grid always ends with the week of the last update. */
const from = monday(time(usage.updated)) - (WEEKS - 1) * 7 * DAY;
const cells = Array.from({ length: WEEKS * 7 }, (_, i) => from + i * DAY).filter((at) => at <= time(usage.updated));
const months = Array.from({ length: WEEKS }, (_, week) => {
  const at = from + week * 7 * DAY;
  return { week, label: format(at, { month: 'short' }), changes: week === 0 || format(at, { month: 'short' }) !== format(at - 7 * DAY, { month: 'short' }) };
}).filter((month, i, all) => month.changes && !(i === 0 && all.some((other) => other.changes && other.week > 0 && other.week < 3)));

export default function AiUsage() {
  const [view, setView] = useState<Tool | 'all'>('all');
  const value = (counts: Counts) => (view === 'all' ? tokens(counts) : (counts[view] ?? 0));
  const ranked = recorded.map((at) => value(byDay.get(at)!)).filter(Boolean).sort((a, b) => a - b);
  // Four shades by rank, so one very heavy day does not wash out the rest.
  const level = (counts: Counts) => {
    const amount = value(counts);
    if (!amount) return view === 'all' && Object.keys(counts).length ? 1 : 0;
    return Math.max(1, Math.ceil(((ranked.indexOf(amount) + 1) / ranked.length) * 4));
  };
  const describe = (at: number, counts?: Counts) => {
    if (at < recorded[0]) return `${short(at)}: not recorded`;
    const used = tools.filter((tool) => counts?.[tool] && (view === 'all' || view === tool));
    if (!used.length) return `${short(at)}: no activity`;
    return `${short(at)}: ${used.map((tool) => (tool === 'claude' || tool === 'codex' ? `${names[tool]} ${compact.format(counts![tool]!)} tokens` : names[tool])).join(', ')}`;
  };
  const shown = view === 'all' ? recorded.length : ranked.length;

  return (
    <section id="ai-usage" aria-labelledby="ai-usage-heading" className="py-8">
      <SectionHeading id="ai-usage-heading" mark="mirror" title="AI activity" />
      <dl className="usage-stats">
        <div><dt>Claude and Codex tokens, cache included</dt><dd>{compact.format(total)}</dd></div>
        <div><dt>Active days</dt><dd>{recorded.length}</dd></div>
        <div><dt>Longest streak</dt><dd>{longest} days</dd></div>
        <div><dt>Tools used</dt><dd>{tools.length}</dd></div>
      </dl>
      <div className="card mt-6 p-4 sm:p-6">
        <div className="usage-views" role="group" aria-label="Tool">
          {(['all', ...tools] as const).map((tool) => (
            <button key={tool} type="button" className="pill" aria-pressed={view === tool} onClick={() => setView(tool)}>{tool === 'all' ? 'All' : names[tool]}</button>
          ))}
        </div>
        <div className="usage-board">
          <div className="usage-months" aria-hidden="true">
            {months.map((month) => <span key={month.week} className={month.week < 13 ? 'is-older' : undefined} style={{ '--week': month.week + 1 } as CSSProperties}>{month.label}</span>)}
          </div>
          <div className="usage-weekdays" aria-hidden="true"><span>Mon</span><span>Wed</span><span>Fri</span></div>
          <div className="usage-grid" role="img" aria-label={`${view === 'all' ? 'All tools' : names[view]}: ${shown} active days up to ${short(time(usage.updated))}`}>
            {cells.map((at, i) => (
              <i key={at} className={`${at < recorded[0] ? 'is-blank' : `is-${level(byDay.get(at) ?? {})}`}${i < 13 * 7 ? ' is-older' : ''}`} title={describe(at, byDay.get(at))} />
            ))}
          </div>
        </div>
        <div className="mt-4 flex flex-wrap items-center justify-between gap-2 text-[13px] text-muted">
          <span>Updated {format(time(usage.updated), { day: 'numeric', month: 'short', year: 'numeric' })}</span>
          <span className="usage-scale" aria-hidden="true">Less <i className="is-0" /><i className="is-1" /><i className="is-2" /><i className="is-3" /><i className="is-4" /> More <i className="is-blank" /> Not recorded</span>
        </div>
      </div>
      <TokenChart />
    </section>
  );
}
