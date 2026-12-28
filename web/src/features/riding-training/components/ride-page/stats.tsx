export type Stat = [string, string];

export function Stats({ stats }: { stats: (Stat | false | null | undefined | "")[] }) {
  return (
    <dl className="grid grid-cols-2 gap-x-4 gap-y-3 sm:grid-cols-3">
      {stats.filter((s): s is Stat => Array.isArray(s)).map(([k, v]) => <div key={k}><dt className="text-[14px] font-semibold text-muted">{k}</dt><dd className="num font-semibold long-text">{v}</dd></div>)}
    </dl>
  );
}
