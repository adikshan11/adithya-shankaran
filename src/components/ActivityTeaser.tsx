import usage from '../ai-usage.json';

export default function ActivityTeaser() {
  return (
    <section aria-label="AI activity" className="py-8">
      <div className="card teaser p-6">
        <p className="font-display text-xl font-semibold">AI activity: {usage.days.length} active days</p>
        <a className="pill" href="/activity">See the grid</a>
      </div>
    </section>
  );
}
