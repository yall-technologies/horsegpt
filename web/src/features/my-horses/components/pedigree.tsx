import Link from "next/link";
import type { Ancestor } from "@/lib/registry";
import { pathLabel } from "@/lib/registry";
import { titleCase } from "@/components/horses/horse-card";

// 3-generation pedigree. Laptop: a tree in three columns (parents, grandparents, great-grandparents).
// Phone: two stacked cards (sire side, dam side), grandparents inside with their parents as "sire × dam".
// Sire lines and dam lines are told apart by words ("Sire", "Dam's sire"...), never by color alone.

type Props = { byPath: Map<string, Ancestor> };

// Each parent box spans this many grid rows in the four-generation tree.
const PEDIGREE_ROWS = 4;
const lookHref = (name: string) => `/horses?q=${encodeURIComponent(name)}`;
const facts = (a?: Ancestor) => (a ? [a.ancestor_color && titleCase(a.ancestor_color), a.ancestor_foaled].filter(Boolean).join(" · ") : "");

export function pedigreeLine(byPath: Map<string, Ancestor>) {
  const sire = byPath.get("S")?.ancestor_name;
  const dam = byPath.get("D")?.ancestor_name;
  const damSire = byPath.get("DS")?.ancestor_name;
  if (!sire && !dam) return null;
  return { sire: sire ?? "UNKNOWN", dam: dam ?? "UNKNOWN", damSire: damSire ?? null };
}

function Name({ a, path }: { a?: Ancestor; path: string }) {
  if (!a?.ancestor_name) return <span className="font-bold text-muted">UNKNOWN</span>;
  return (
    <Link href={lookHref(a.ancestor_name)} className="font-bold text-ink no-underline hover:underline long-text"
      aria-label={`${a.ancestor_name}, ${pathLabel(path).toLowerCase()}. Look up`}>
      {a.ancestor_name}
    </Link>
  );
}

function Box({ a, path }: { a?: Ancestor; path: string }) {
  const f = facts(a);
  return (
    <div className="relative flex min-h-[56px] flex-col justify-center rounded-[12px] border border-line bg-card px-3.5 py-2">
      <span className="sr-only">{pathLabel(path)}: </span>
      <span className="text-[15px] leading-tight"><Name a={a} path={path} /></span>
      {f && <span className="text-[13.5px] text-muted tabular-nums">{f}</span>}
    </div>
  );
}

export function PedigreeTree({ byPath }: Props) {
  const p1 = ["S", "D"];
  const p2 = ["SS", "SD", "DS", "DD"];
  const p3 = ["SSS", "SSD", "SDS", "SDD", "DSS", "DSD", "DDS", "DDD"];
  return (
    <>
      {/* Laptop tree */}
      <div className="hidden md:block" role="group" aria-label="Pedigree, three generations">
        <div className="mb-2 grid grid-cols-3 gap-7 text-[13px] font-bold uppercase tracking-[.04em] text-muted">
          <span>Parents</span><span>Grandparents</span><span>Great-grandparents</span>
        </div>
        <div className="grid grid-cols-3 gap-x-7" style={{ gridTemplateRows: "repeat(8, minmax(58px, auto))" }}>
          {p1.map((p, i) => (
            <div key={p} className="flex items-center border-r border-line pr-0" style={{ gridColumn: 1, gridRow: `${i * PEDIGREE_ROWS + 1} / span ${PEDIGREE_ROWS}` }}>
              <div className="w-full"><Box a={byPath.get(p)} path={p} /></div>
            </div>
          ))}
          {p2.map((p, i) => (
            <div key={p} className="flex items-center" style={{ gridColumn: 2, gridRow: `${i * 2 + 1} / span 2` }}>
              <div className="w-full"><Box a={byPath.get(p)} path={p} /></div>
            </div>
          ))}
          {p3.map((p, i) => (
            <div key={p} className="flex items-center py-[2px]" style={{ gridColumn: 3, gridRow: i + 1 }}>
              <div className="w-full"><Box a={byPath.get(p)} path={p} /></div>
            </div>
          ))}
        </div>
      </div>

      {/* Phone: stacked */}
      <div className="grid gap-3 md:hidden">
        {p1.map((p) => {
          const a = byPath.get(p);
          return (
            <section key={p} aria-label={p === "S" ? "Sire side" : "Dam side"} className="rounded-[16px] border border-line bg-card p-4">
              <p className="text-[13px] font-bold uppercase tracking-[.05em] text-muted">{p === "S" ? "Sire" : "Dam"}</p>
              <p className="text-[19px] leading-tight"><Name a={a} path={p} /></p>
              {facts(a) && <p className="text-muted tabular-nums">{facts(a)}</p>}
              <ul className="mt-3 grid gap-3 border-l-[3px] border-line pl-4">
                {[p + "S", p + "D"].map((g) => {
                  const ga = byPath.get(g);
                  const gs = byPath.get(g + "S")?.ancestor_name;
                  const gd = byPath.get(g + "D")?.ancestor_name;
                  return (
                    <li key={g}>
                      <span className="sr-only">{pathLabel(g)}: </span>
                      <Name a={ga} path={g} />{ga?.ancestor_foaled && <span className="text-muted tabular-nums"> {ga.ancestor_foaled}</span>}
                      {(gs || gd) && (
                        <span className="block text-[15px] text-muted long-text">
                          <span className="sr-only">Parents: </span>{gs ?? "UNKNOWN"} <span aria-hidden="true" className="font-bold text-gold-ink">×</span><span className="sr-only">and</span> {gd ?? "UNKNOWN"}
                        </span>
                      )}
                    </li>
                  );
                })}
              </ul>
            </section>
          );
        })}
      </div>
    </>
  );
}
