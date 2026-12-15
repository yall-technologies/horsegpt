import type { Metadata } from "next";
import Link from "next/link";
import { getPedigree, pathLabel, RegistryUnavailable, REGISTRY_SOURCE, type Ancestor } from "@/lib/registry";
import { EmptyState, ErrorBox } from "@/components/states";

export const metadata: Metadata = { title: "Pedigree" };

export default async function HorsePage({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ name?: string }> }) {
  const { id } = await params;
  const { name } = await searchParams;
  const title = name?.trim() || "This horse";
  let rows: Ancestor[] = [];
  let problem: string | null = null;
  try {
    rows = await getPedigree(decodeURIComponent(id));
  } catch (e) {
    problem = e instanceof RegistryUnavailable ? e.message : "Horse records could not be read right now.";
  }
  const byPath = new Map(rows.map((r) => [r.path, r]));
  const gens = [1, 2, 3, 4];

  return (
    <div className="grid gap-5">
      <Link href="/horses" className="inline-flex min-h-11 items-center">← Look up another horse</Link>
      <h1 className="long-text">{title}: pedigree</h1>
      <p className="text-sm text-muted">Source: {REGISTRY_SOURCE}, record {id}. Blank spots are not in the records (UNKNOWN).</p>
      {problem ? (
        <ErrorBox title="Pedigree didn't load" body={`${problem} Try again in a minute.`} />
      ) : rows.length === 0 ? (
        <EmptyState title="No pedigree on file" body="The registry copy has no ancestors listed for this horse." action={{ label: "Look up another horse", href: "/horses" }} />
      ) : (
        <>
          {/* Phone: one list per generation. Wide screens: four columns. */}
          <div className="grid gap-4 md:grid-cols-4" aria-label="Pedigree by generation">
            {gens.map((g) => {
              const paths = allPaths(g);
              return (
                <section key={g} className="grid gap-2 content-start">
                  <h2 className="text-base">{g === 1 ? "Parents" : g === 2 ? "Grandparents" : `Generation ${g}`}</h2>
                  <ul className="grid gap-2">
                    {paths.map((p) => {
                      const a = byPath.get(p);
                      return (
                        <li key={p} className={`panel p-2 border-l-4 ${p.endsWith("S") ? "border-l-teal" : "border-l-gold"}`}>
                          <span className="block text-xs text-muted">{pathLabel(p)}</span>
                          {a?.ancestor_name ? (
                            <Link href={`/horses?foals=${encodeURIComponent(a.ancestor_name)}`} className="font-semibold long-text inline-flex min-h-11 items-center"
                              aria-label={`${a.ancestor_name}, ${pathLabel(p)}. See foals of ${a.ancestor_name}`}>
                              {a.ancestor_name}
                            </Link>
                          ) : <span className="text-muted">UNKNOWN</span>}
                          {a && (a.ancestor_breed || a.ancestor_foaled) && (
                            <span className="block text-xs text-muted num">{[a.ancestor_breed, a.ancestor_foaled].filter(Boolean).join(" · ")}</span>
                          )}
                        </li>
                      );
                    })}
                  </ul>
                </section>
              );
            })}
          </div>
          <p className="text-sm text-muted">Sire lines have a teal edge; dam lines a gold edge. Tap a name to see that horse’s foals.</p>
        </>
      )}
    </div>
  );
}

function allPaths(gen: number): string[] {
  let paths = [""];
  for (let i = 0; i < gen; i++) paths = paths.flatMap((p) => [p + "S", p + "D"]);
  return paths;
}
