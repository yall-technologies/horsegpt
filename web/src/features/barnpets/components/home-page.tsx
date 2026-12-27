import type { Metadata } from "next";
import Link from "next/link";
import { ActionForm } from "@/components/community/action-form";
import { Due } from "@/components/land/day-words";
import { AppSwitch } from "@core/ui/app-switch";
import { ButtonLink } from "@core/ui/button";
import { EmptyState } from "@core/ui/empty-state";
import { MoreBox } from "@core/ui/more-box";
import { PageHeader } from "@core/ui/page-header";
import { careDone } from "../actions/care-done";
import { loadPets, type PetsHome } from "../services/load-pets";
import { petName, PetList } from "./pet-list";
import { PetTabs } from "./pet-tabs";

export const homeMetadata: Metadata = { title: "BarnPets" };

function Soon({ h }: { h: PetsHome }) {
  const names = new Map(h.pets.map((p) => [p.id, petName(p)]));
  return (
    <section className="grid gap-3" aria-labelledby="soon"><h2 id="soon">Care coming up</h2>
      {h.soon.length === 0 ? <p className="text-muted"><span>Nothing is due in this many days:</span> <span>{h.soonDays}</span></p> : (
        <ul className="grid gap-3">
          {h.soon.map((c) => (
            <li key={c.id} className="grid gap-2 rounded-[14px] border border-line bg-card px-4 py-3">
              <p className="font-semibold long-text">{c.title}</p>
              {c.next_due_on && <p className="text-[15px] text-muted"><Due on={c.next_due_on} today={h.today} /> · <Link href={`/pets/${c.pet_id}`} className="underline long-text">{names.get(c.pet_id)}</Link></p>}
              <ActionForm action={careDone} submit="Done today" variant="secondary" hidden={{ id: c.id }} />
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
async function Body() {
  const h = await loadPets();
  if (!h) return null;
  return (
    <div className="mx-auto grid max-w-3xl grid-cols-[minmax(0,1fr)] gap-6">
      <div className="min-w-0"><PageHeader title="BarnPets" sub="Your dogs, cats and small animals: their shots, their sitter's sheet and help when one is lost." action={<ButtonLink href="/pets/new" variant="primary" icon="plus">Add a pet</ButtonLink>} /><PetTabs current="pets" /></div>
      {h.failed && <p role="alert" className="error-box">Part of this page didn&apos;t load. Reload to try again.</p>}
      {h.pets.length === 0 ? <EmptyState icon="heart" title="No pets yet" body="Add a dog, a cat or any other animal. Only a name is needed to start." action={{ label: "Add your first pet", href: "/pets/new" }} /> : (
        <><section className="grid gap-3" aria-labelledby="pets"><h2 id="pets">Your pets</h2><PetList pets={h.pets} photos={h.photos} today={h.today} /></section><Soon h={h} /></>
      )}
      {h.before.length > 0 && <MoreBox title="Pets from before" count={h.before.length}><PetList pets={h.before} photos={h.photos} today={h.today} /></MoreBox>}
    </div>
  );
}
export const HomePage = () => <AppSwitch on="app_barnpets" name="BarnPets">{Body}</AppSwitch>;
