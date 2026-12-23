type Row = { id: string; main: string; side: string };

// One grouped list: what it is on the left, where it stands on the right. Shows nothing when empty.
export function SimpleList({ title, rows }: { title: string; rows: readonly Row[] }) {
  if (rows.length === 0) return null;
  return (
    <section className="grid gap-2">
      <h2 className="text-[18px]">{title}</h2>
      <ul className="divide-y divide-line overflow-hidden rounded-[var(--radius-card)] bg-card">
        {rows.map((r) => (
          <li key={r.id} className="flex items-center justify-between gap-3 px-4 py-3">
            <span className="font-semibold first-letter:uppercase">{r.main}</span>
            <span className="text-[14px] text-muted first-letter:uppercase">{r.side}</span>
          </li>
        ))}
      </ul>
    </section>
  );
}
