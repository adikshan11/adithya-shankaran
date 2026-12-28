import { GateIcon } from './Icons';

/* The work in one picture: order, shop and support systems flow through Dataproc, a quality check and BigQuery into
   reports. On the home page it just runs; the Floodgate page drives it through its five stages. */
const sources = ['OMS', 'Hybris', 'Shopify', 'Zendesk'];
const centre = (i: number) => 50 + i * 100;
const feed = (i: number) => `M${centre(i)} 46C${centre(i)} 110 200 106 200 170`;
const toCheck = 'M200 208V240';
const toStore = 'M200 278V322';
const toReports = 'M200 460V506';
/* A superellipse, the same corner family as the cards. */
const vessel = 'M200 322C300 322 320 332 320 391S300 460 200 460 80 450 80 391 100 322 200 322Z';
const wave = 'M0 378q30-14 60 0t60 0t60 0t60 0t60 0t60 0t60 0t60 0V480H0Z';

function Pipe({ d, on = true, delay = 0, bare = false }: { d: string; on?: boolean; delay?: number; bare?: boolean }) {
  return (
    <>
      {!bare && <path className="pipe" d={d} />}
      <path className={on ? 'pipe-flow' : 'pipe-flow is-off'} d={d} pathLength={100} style={{ animationDelay: `${delay}s` }} />
    </>
  );
}

export type Stage = 'done' | 'running' | 'warning' | 'failed' | 'waiting';
const look = { done: 'is-on', running: 'is-on', warning: 'is-warning', failed: 'is-failed', waiting: 'is-idle' };

const marks = {
  done: 'M-4.5 .5l3 3 6-6.5',
  failed: 'M-4 -4l8 8M4 -4l-8 8',
  warning: 'M0 -5v5.5M0 4.5v.01',
  running: '',
};

/* The status column: every mark sits in one line, clear of the boxes. */
const MARKS = 354;

/* How a stage went, told by shape as well as colour. */
function Badge({ x, y, stage }: { x: number; y: number; stage?: Stage }) {
  if (!stage || stage === 'waiting') return null;
  return (
    <g className={`badge is-${stage}`} transform={`translate(${x} ${y})`}>
      {stage === 'warning' ? <path className="badge-back" d="M0 -13 14 10H-14Z" /> : <circle className="badge-back" r="11" />}
      {stage === 'running' ? <circle className="badge-dot" r="4" /> : <path d={marks[stage]} />}
    </g>
  );
}

type NodeProps = { x: number; y: number; width: number; label: string; state?: string; stage?: Stage; note?: string; limit?: string };

/* A box of the picture. With a note about the run it grows to hold a second line, keeping its centre. */
function Node({ x, y, width, label, state = '', stage, note, limit }: NodeProps) {
  const w = note ? Math.max(width, 264) : width;
  const top = note ? y - 8 : y;
  return (
    <g className={state}>
      <rect className="node" x={x - w / 2} y={top} width={w} height={note ? 54 : 38} rx={note ? 24 : 19} />
      <text x={x} y={note ? y + 13 : y + 25}>{label}</text>
      {note && <text className="node-note" x={x} y={y + 34}>{note}</text>}
      {/* the platform's time limit, running out around the box */}
      {limit && <rect key={limit} className={stage === 'failed' || stage === 'warning' ? 'limit is-failed' : 'limit'} x={x - w / 2} y={top} width={w} height={note ? 54 : 38} rx={note ? 24 : 19} pathLength={100} />}
      <Badge x={MARKS} y={top + (note ? 27 : 19)} stage={stage} />
    </g>
  );
}


/* `stages` are extract, process, check, load and report. Without them the whole picture is lit and flowing. */
export function Diagram({ stages, notes = [], limit }: { stages?: Stage[]; notes?: (string | undefined)[]; limit?: string }) {
  const state = (i: number) => (stages ? look[stages[i]] : '');
  const flows = (i: number) => !stages || stages[i] !== 'waiting';
  const stopped = !!stages?.includes('failed');
  return (
    <svg className={stopped ? 'pipeline is-stopped' : 'pipeline'} viewBox="0 -2 400 564" role="img" aria-label={`${sources.join(', ')} flow through Dataproc and a quality check into BigQuery, then into sales and demand reports`}>
      {/* every pipe's body first, so no pipe paints over another's flow or over a box */}
      {sources.map((name, i) => <path key={name} className="pipe" d={feed(i)} />)}
      <path className="pipe" d={toReports} />
      {sources.map((name, i) => (
        <g key={name} className={`source ${state(0)}`}>
          <Pipe d={feed(i)} on={flows(0)} delay={-i * 0.55} bare />
          <Node x={centre(i)} y={8} width={92} label={name} />
        </g>
      ))}
      <Pipe d={toCheck} on={flows(2)} />
      <Node x={200} y={170} width={128} label="Dataproc" state={state(1)} stage={stages?.[1]} note={notes[1]} limit={limit} />
      <Pipe d={toStore} on={flows(3)} delay={-0.6} />
      <Node x={200} y={240} width={168} label="Quality check" state={state(2)} stage={stages?.[2]} note={notes[2]} />
      <Pipe d={toReports} on={flows(4)} delay={-1} bare />
      <g className={state(3)}>
        <clipPath id="vessel">
          <path d={vessel} />
        </clipPath>
        <path className="node" d={vessel} />
        <g clipPath="url(#vessel)">
          <path className="water" d={wave} />
          {/* rings spread where the data lands, in time with the pipes; even full size they stay under the waves */}
          <ellipse className="ripple" cx="200" cy="400" rx="70" ry="9" />
          <ellipse className="ripple is-late" cx="200" cy="400" rx="70" ry="9" />
        </g>
        <text className="store" x="200" y="422">BigQuery</text>
        <path className="rim" d={vessel} />
        <Badge x={MARKS} y={391} stage={stages?.[3]} />
      </g>
      <Node x={200} y={506} width={248} label="Sales and demand reports" state={state(4)} stage={stages?.[4]} note={notes[4]} />
    </svg>
  );
}

export default function Pipeline() {
  return (
    <div className="lab">
      <Diagram />
      <a className="lab-open" href="/floodgate" aria-label="Open the floodgate" title="Open the floodgate">
        <GateIcon />
      </a>
    </div>
  );
}
