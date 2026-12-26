import Link from "next/link";
import { REGISTRY_SOURCE } from "@/lib/registry";
import { getOffspring, type HorseRecord, type getHorsePedigree } from "@/lib/data/horses";
import { HorseCard, horseLine } from "@/components/horses/horse-card";
import { HorsePrograms, type HorseProgram } from "@/components/horses/horse-programs";
import { PedigreeTree } from "@/components/horses/pedigree";
import { HorseNumbers, PedigreeNotes } from "@features/my-horses";
import { loadNumbers } from "@/lib/data/horse-numbers";
import { loadNotes } from "@features/my-horses/server";
import { PaperOwners } from "@features/stablebook/server";
import { EmptyState } from "@core/ui";

type Programs = { animal: string | null; rows: HorseProgram[]; names: string[]; canAdd: boolean };
type Props = { horse: HorseRecord; ped: Awaited<ReturnType<typeof getHorsePedigree>>; programs: Programs; animalId: string | null; canEdit: boolean; me: string };

export async function InfoTab({ horse, ped, programs, animalId, canEdit, me }: Props) {
  // A registry horse keeps its notes on the registry record; a member's horse keeps them on the horse.
  const [kids, notes, numbers] = await Promise.all([getOffspring(horse.name), loadNotes(horse.ref, me), animalId ? loadNumbers(animalId) : null]);
  return (
    <div className="grid gap-8">
      <section aria-labelledby="ped" className="grid gap-3">
        <h2 id="ped">Pedigree</h2>
        {ped.problem ? (
          <p role="alert" className="error-box">The pedigree didn&rsquo;t load: {ped.problem} Check your signal and reload in a minute.</p>
        ) : ped.byPath.size === 0 ? (
          <EmptyState icon="horse" title="No pedigree on file"
            body={horse.source === "registry" ? "The registry copy has no ancestors listed for this horse." : "Sire and dam appear here once they are filled in. Owners and editors tap Edit horse to add them."} />
        ) : (
          <>
            <PedigreeTree byPath={ped.byPath} />
            <p className="text-[14px] text-muted">Source: {horse.source === "registry" ? `${REGISTRY_SOURCE}, record ${horse.ref}` : "the member who added this horse"}. Tap a name to look it up.</p>
          </>
        )}
        <p><Link href={`/horses/${encodeURIComponent(horse.ref)}/pedigree${horse.source === "registry" ? `?name=${encodeURIComponent(horse.name)}` : ""}`} className="inline-flex min-h-12 items-center font-semibold underline">Full pedigree, inbreeding and family</Link></p>
        <PedigreeNotes horseRef={horse.ref} notes={notes.rows} failed={notes.state === "error"} />
      </section>

      {animalId && numbers && <HorseNumbers animalId={animalId} numbers={numbers.rows} canEdit={canEdit} />}
      {animalId && programs.canAdd && <PaperOwners animalId={animalId} />}

      {programs.animal && (
        <section aria-labelledby="programs" className="grid gap-3">
          <h2 id="programs">Incentive programs</h2>
          <HorsePrograms animalId={programs.animal} horse={horse.callName || horse.name} rows={programs.rows} canAdd={programs.canAdd} suggestions={programs.names} />
        </section>
      )}

      <section aria-labelledby="sales-tools" className="grid gap-3">
        <h2 id="sales-tools">Sales and breeding</h2>
        <ul className="flex flex-wrap gap-x-5 gap-y-2">
          <li><Link href={`/sales?q=${encodeURIComponent(horse.name)}`} className="inline-flex min-h-12 items-center underline">Sale results</Link></li>
          <li><Link href={`/sales?sire=${encodeURIComponent(horse.name)}`} className="inline-flex min-h-12 items-center underline">Foals&rsquo; sale prices</Link></li>
          <li><Link href={`/stallions/${encodeURIComponent(horse.name)}`} className="inline-flex min-h-12 items-center underline">Incentive programs</Link></li>
          <li><Link href={horse.source === "registry" ? `/sales/price?reg=${encodeURIComponent(horse.ref)}&horse=${encodeURIComponent(horse.name)}${horse.sex ? `&sex=${encodeURIComponent(horse.sex)}` : ""}${horse.foaled ? `&foal=${encodeURIComponent(horse.foaled.slice(0, 4))}` : ""}` : `/sales/price?mine=${encodeURIComponent(horse.ref.slice(2))}`} className="inline-flex min-h-12 items-center underline">Price and prospect score</Link></li>
        </ul>
      </section>

      <section aria-labelledby="kids" className="grid gap-3">
        <h2 id="kids">Offspring</h2>
        {kids.problem ? (
          <p role="alert" className="error-box">Offspring didn&rsquo;t load: {kids.problem}</p>
        ) : kids.rows.length === 0 ? (
          <p className="text-muted">No foals on record under this name.</p>
        ) : (
          <>
            <ul className="grid gap-2 md:grid-cols-2">
              {kids.rows.slice(0, 12).map((f) => (
                <HorseCard key={f.horse_id} href={`/horses/${encodeURIComponent(f.horse_id)}?name=${encodeURIComponent(f.name)}`} name={f.name}
                  details={horseLine(f.breed, f.foaled)} />
              ))}
            </ul>
            {kids.rows.length > 12 && <Link href={`/horses?foals=${encodeURIComponent(horse.name)}`} className="inline-flex min-h-12 items-center">See all {kids.rows.length} foals</Link>}
          </>
        )}
      </section>
    </div>
  );
}
