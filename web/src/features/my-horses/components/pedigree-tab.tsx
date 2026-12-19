import Link from "next/link";
import { getOffspring, type getHorsePedigree, type HorseRecord } from "@/lib/data/horses";
import { REGISTRY_SOURCE, pathLabel } from "@/lib/registry";
import { HorseCard, horseLine } from "@/components/horses/horse-card";
import { ButtonLink, EmptyState } from "@core/ui";
import { FOALS_SHOWN } from "../config/limits";
import { commonAncestors, femaleFamily, type Named } from "../domain/pedigree-reports";
import { PedigreeTree, pedigreeLine } from "./pedigree";

type Props = { horse: HorseRecord; ped: Awaited<ReturnType<typeof getHorsePedigree>>; canEdit: boolean; editHref: string; filesHref: string };

// S05 Pedigree tab: the 3-generation chart with each ancestor's source, then reports (common ancestors, female family,
// siblings out of the same dam, progeny). Member-entered parents still show when the registry copy is down.
export async function PedigreeTab({ horse, ped, canEdit, editHref, filesHref }: Props) {
  const rows: Named[] = [...ped.byPath.entries()].map(([p, a]) => [p, a.ancestor_name]);
  const line = pedigreeLine(ped.byPath);
  const [kids, sibs] = await Promise.all([getOffspring(horse.name), line && line.dam !== "UNKNOWN" ? getOffspring(line.dam) : Promise.resolve({ rows: [], problem: null })]);
  const siblings = sibs.rows.filter((s) => s.name.toUpperCase() !== horse.name.toUpperCase());
  const repeats = commonAncestors(rows);
  const family = femaleFamily(rows);
  return (
    <div className="grid gap-8">
      <section aria-labelledby="ped" className="grid gap-3">
        <h2 id="ped">Pedigree</h2>
        {ped.problem && <p role="status" className="notice">Registry records can&rsquo;t load right now, so only parents added on HorseGPT show. Try again in a minute.</p>}
        {ped.byPath.size === 0 ? (
          <EmptyState icon="horse" title="No sire or dam yet"
            body={horse.source === "registry" ? "The registry copy has no ancestors listed for this horse." : "Add the sire and dam, or a photo of the papers, and the family tree fills in."}>
            {canEdit && <div className="flex flex-wrap justify-center gap-2">
              <ButtonLink href={`${editHref}#sire`} variant="primary">Pick sire</ButtonLink>
              <ButtonLink href={`${editHref}#dam`} variant="secondary">Pick dam</ButtonLink>
              <ButtonLink href={filesHref} variant="secondary" icon="camera">Photo of papers</ButtonLink>
            </div>}
          </EmptyState>
        ) : (
          <>
            <PedigreeTree byPath={ped.byPath} />
            <p className="text-[14px] text-muted">Source: {horse.source === "registry" ? `${REGISTRY_SOURCE}, record ${horse.ref}` : "the member who added this horse"}. Tap a name to look it up.</p>
          </>
        )}
      </section>
      {ped.byPath.size > 0 && (
        <section aria-labelledby="ped-reports" className="grid gap-3">
          <h2 id="ped-reports">Reports</h2>
          <div className="grid gap-3 md:grid-cols-2">
            <div className="grid gap-1 rounded-[12px] border border-line bg-card p-3"><h3 className="text-[16px]">Common ancestors</h3>
              {repeats.length === 0 ? <p className="text-muted">No ancestor shows up twice in three generations.</p>
                : <ul>{repeats.map((r) => <li key={r.name}><strong>{r.name}</strong>: {r.paths.map((p) => pathLabel(p).toLowerCase()).join(" and ")}</li>)}</ul>}</div>
            <div className="grid gap-1 rounded-[12px] border border-line bg-card p-3"><h3 className="text-[16px]">Female family</h3>
              {family.length === 0 ? <p className="text-muted">No dam line on file yet.</p> : <p>{family.join(", out of ")}</p>}</div>
          </div>
        </section>
      )}
      {[["sibs", "Siblings out of the same dam", sibs.problem, siblings], ["kids", "Progeny", kids.problem, kids.rows]].map(([id, title, problem, list]) => {
        const rowsOf = list as typeof kids.rows;
        return (
          <section key={id as string} aria-labelledby={id as string} className="grid gap-3">
            <h2 id={id as string}>{title as string}</h2>
            {problem ? <p role="status" className="notice">{title as string} can&rsquo;t load right now: {problem as string}</p>
              : rowsOf.length === 0 ? <p className="text-muted">None on record under this name yet.</p> : (
                <>
                  <ul className="grid gap-2 md:grid-cols-2">
                    {rowsOf.slice(0, FOALS_SHOWN).map((f) => <HorseCard key={f.horse_id} href={`/horses/${encodeURIComponent(f.horse_id)}?name=${encodeURIComponent(f.name)}`} name={f.name} details={horseLine(f.breed, f.foaled)} />)}
                  </ul>
                  {id === "kids" && rowsOf.length > FOALS_SHOWN && <Link href={`/horses?foals=${encodeURIComponent(horse.name)}`} className="inline-flex min-h-12 items-center">See all {rowsOf.length} foals</Link>}
                </>
              )}
          </section>
        );
      })}
    </div>
  );
}
