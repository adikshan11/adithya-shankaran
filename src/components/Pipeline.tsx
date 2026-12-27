/* The work in one picture: order, shop and support systems flow through Dataproc into BigQuery and out to reports. */
const sources = ['OMS', 'Hybris', 'Shopify', 'Zendesk'];
const centre = (i: number) => 50 + i * 100;
const feed = (i: number) => `M${centre(i)} 46C${centre(i)} 122 200 92 200 170`;
const toStore = 'M200 208V262';
const toReports = 'M200 400V446';
/* A superellipse, the same corner family as the cards. */
const vessel = 'M200 262C300 262 320 272 320 331S300 400 200 400 80 390 80 331 100 262 200 262Z';
const wave = 'M0 318q30-14 60 0t60 0t60 0t60 0t60 0t60 0t60 0t60 0V420H0Z';

function Pipe({ d, delay = 0 }: { d: string; delay?: number }) {
  return (
    <>
      <path className="pipe" d={d} />
      <path className="pipe-flow" d={d} pathLength={100} style={{ animationDelay: `${delay}s` }} />
    </>
  );
}

function Node({ x, y, width, label }: { x: number; y: number; width: number; label: string }) {
  return (
    <>
      <rect className="node" x={x - width / 2} y={y} width={width} height="38" rx="19" />
      <text x={x} y={y + 25}>{label}</text>
    </>
  );
}

export default function Pipeline() {
  return (
    <svg className="pipeline" viewBox="0 0 400 488" role="img" aria-label={`${sources.join(', ')} flow through Dataproc into BigQuery, then into sales and demand reports`}>
      {sources.map((name, i) => (
        <g key={name} className="source">
          <Pipe d={feed(i)} delay={-i * 0.55} />
          <Node x={centre(i)} y={8} width={92} label={name} />
        </g>
      ))}
      <Pipe d={toStore} />
      <Node x={200} y={170} width={128} label="Dataproc" />
      <clipPath id="vessel">
        <path d={vessel} />
      </clipPath>
      <path className="node" d={vessel} />
      <g clipPath="url(#vessel)">
        <path className="water" d={wave} />
      </g>
      <text className="store" x="200" y="362">BigQuery</text>
      <path className="rim" d={vessel} />
      <Pipe d={toReports} delay={-1} />
      <Node x={200} y={446} width={248} label="Sales and demand reports" />
    </svg>
  );
}
