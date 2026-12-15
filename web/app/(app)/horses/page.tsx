import type { Metadata } from "next";
import Link from "next/link";
import { searchHorses, getFoals, RegistryUnavailable, REGISTRY_SOURCE, type HorseHit, type Foal } from "@/lib/registry";
import { EmptyState, ErrorBox } from "@/components/states";

export const metadata: Metadata = { title: "Horses" };

export default async function HorsesPage({ searchParams }: { searchParams: Promise<{ q?: string; foals?: string }> }) {
  const { q = "", foals } = await searchParams;
  const query = q.trim();
  let hits: HorseHit[] = [];
  let foalRows: Foal[] = [];
  let problem: string | null = null;
  try {
    if (foals) foalRows = await getFoals(foals);
    else if (query.length >= 2) hits = await searchHorses(query);
  } catch (e) {
    problem = e instanceof RegistryUnavailable ? e.message : "Horse records could not be read right now.";
  }

  return (
    <div className="grid gap-5 max-w-3xl">
      <h1>Look up a horse</h1>
      <form role="search" className="flex flex-wrap gap-2 items-end">
        <div className="field flex-1 min-w-56">
          <label htmlFor="q">Registered name</label>
          <input id="q" name="q" defaultValue={query} minLength={2} maxLength={80} className="input" placeholder="For example: Guns R For Thunder" />
        </div>
        <button className="btn btn-primary">Search horses</button>
      </form>
      <p className="text-sm text-muted">Source: {REGISTRY_SOURCE}. Shows up to 25 matches.</p>

      {problem && <ErrorBox title="Search didn't work" body={`${problem} Try again in a minute.`} />}

      {!problem && foals && (
        <section className="grid gap-2">
          <h2 className="long-text">Foals listed under {foals}</h2>
          {foalRows.length === 0 ? (
            <EmptyState title="No foals found" body="The registry copy lists no foals with that exact sire or dam name." />
          ) : (
            <ResultsTable rows={foalRows.map((f) => ({ id: f.horse_id, name: f.name, breed: f.breed, foaled: f.foaled, extra: f.parent === "S" ? "Sire" : "Dam" }))} extraLabel="Parent" />
          )}
        </section>
      )}

      {!problem && !foals && query.length >= 2 && (
        hits.length === 0 ? (
          <EmptyState title={`No horses named like "${query}"`} body="Check the spelling, or try part of the name. Only registered names are in the records." />
        ) : (
          <ResultsTable rows={hits.map((h) => ({ id: h.horse_id, name: h.name, breed: h.breed, foaled: h.foaled, extra: h.sex ?? h.color }))} extraLabel="Sex or color" />
        )
      )}

      {!problem && !foals && query.length < 2 && (
        <EmptyState title="Search the registry" body="Type at least 2 letters of a horse's registered name to see matches and pedigrees." />
      )}
    </div>
  );
}

function ResultsTable({ rows, extraLabel }: { rows: { id: string; name: string; breed: string | null; foaled: string | null; extra: string | null }[]; extraLabel: string }) {
  return (
    <div className="panel overflow-x-auto">
      <table className="w-full text-left">
        <caption className="sr-only">Horses found</caption>
        <thead className="bg-sand">
          <tr><th scope="col" className="p-3">Name</th><th scope="col" className="p-3">Breed</th><th scope="col" className="p-3">Foaled</th><th scope="col" className="p-3">{extraLabel}</th></tr>
        </thead>
        <tbody>
          {rows.map((r) => (
            <tr key={r.id} className="border-t border-line">
              <td className="p-3 long-text">
                <Link href={`/horses/${encodeURIComponent(r.id)}?name=${encodeURIComponent(r.name)}`} className="inline-flex min-h-11 items-center font-semibold">{r.name}</Link>
              </td>
              <td className="p-3">{r.breed ?? "UNKNOWN"}</td>
              <td className="p-3 num">{r.foaled ?? "UNKNOWN"}</td>
              <td className="p-3">{r.extra ?? "UNKNOWN"}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
