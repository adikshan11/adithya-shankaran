import { profile } from '../content';

export default function StatusBoard() {
  return (
    <dl className="mt-8 space-y-3 rounded-2xl bg-now px-5 py-4 text-white shadow-[inset_0_0_0_1px_rgb(255_255_255/0.12),inset_1px_1.5px_0_-0.5px_rgb(255_255_255/0.35)]">
      {profile.status.map((row, index) => (
        <div key={row.label}>
          <dt className="flex items-center gap-2 text-xs font-bold tracking-wider text-white/75 uppercase">
            {index === 0 && <span className="size-1.5 animate-pulse rounded-full bg-emerald-300" aria-hidden="true" />}
            {row.label}
          </dt>
          <dd className="mt-0.5 leading-relaxed font-medium">{row.text}</dd>
        </div>
      ))}
    </dl>
  );
}
