export function Section({ id, title, sub, children }: { id: string; title: string; sub?: React.ReactNode; children: React.ReactNode }) {
  return (
    <section id={id} aria-labelledby={`${id}-h`} className="grid scroll-mt-20 gap-3">
      <div><h2 id={`${id}-h`}>{title}</h2>{sub && <p className="text-[15.5px] text-muted">{sub}</p>}</div>
      {children}
    </section>
  );
}
