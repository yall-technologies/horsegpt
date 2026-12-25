import type { ClassRules as Rules } from "@/lib/data/class-rules";

// One class's rules above its runs. A rule no source gives is named as missing, so nobody reads silence as "no rule".
export function ClassRules({ of }: { of: Rules | undefined }) {
  if (!of || (!of.rules.length && !of.missing.length)) return null;
  const link = of.rules.find((r) => r.source_url)?.source_url;
  return (
    <div className="grid gap-1 rounded-[12px] border border-line bg-card px-4 py-3 text-[14.5px]">
      <h3 className="text-[15px] font-semibold">Class rules</h3>
      {of.rules.length > 0 && (
        <dl className="flex flex-wrap gap-x-4 gap-y-1">
          {of.rules.map((r) => <div key={r.kind} className="flex flex-wrap gap-x-1.5"><dt className="text-muted">{r.label}:</dt><dd className="font-semibold long-text">{r.says}</dd></div>)}
        </dl>
      )}
      {of.missing.length > 0 && <p className="text-muted">Not given by any source we hold: {of.missing.map((m) => m.label.toLowerCase()).join(", ")}.</p>}
      {link && <p><a href={link} target="_blank" rel="noopener noreferrer" className="inline-flex min-h-11 items-center underline">Class list at the source<span className="sr-only"> (opens a new tab)</span></a></p>}
    </div>
  );
}
