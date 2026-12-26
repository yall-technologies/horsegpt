import { normName } from "@/lib/breeding/inbreeding";
import { pathLabel, type Ancestor } from "@/lib/registry";
import { Card } from "@core/ui/card";

export const GENS = 5;
const HEADINGS = ["Parents", "Grandparents"];

export function Pedigree({ title, ped, shared, problem }: { title: string; ped: Ancestor[]; shared: Set<string>; problem: string | null }) {
  const byGen = new Map<number, Ancestor[]>();
  for (const x of ped) if (/^[SD]+$/.test(x.path) && x.path.length <= GENS) byGen.set(x.path.length, [...(byGen.get(x.path.length) ?? []), x]);
  return (
    <Card className="grid gap-3">
      <h3 className="long-text">{title}</h3>
      {problem && <p className="text-[15px]">{problem}</p>}
      {!ped.length && !problem && <p className="text-[15px] text-muted">No pedigree on file.</p>}
      {[...byGen.keys()].sort().map((g) => (
        <div key={g} className="grid gap-1.5">
          <p className="text-[14px] font-semibold text-muted">{HEADINGS[g - 1] ?? `Generation ${g}`}</p>
          <ul className="flex flex-wrap gap-1.5">
            {byGen.get(g)!.sort((x, y) => x.path.localeCompare(y.path)).map((x) => {
              const on = shared.has(normName(x.ancestor_name));
              return (
                <li key={x.path} title={pathLabel(x.path)}
                  className={`rounded-[10px] border px-2.5 py-1 text-[14px] leading-5 long-text ${on ? "border-gold-line bg-gold-soft font-semibold" : "border-line bg-side"}`}>
                  <span className="sr-only">{pathLabel(x.path)}: </span>{x.ancestor_name ?? "Unknown"}{on ? <span className="text-gold-ink"> · both sides</span> : null}
                </li>
              );
            })}
          </ul>
        </div>
      ))}
    </Card>
  );
}
