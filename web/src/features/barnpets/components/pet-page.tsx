import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { BackLink } from "@/components/entities/bits";
import { Day } from "@/components/land/day-words";
import { Facts } from "@/components/land/facts";
import { AppSwitch } from "@core/ui/app-switch";
import { MoreBox } from "@core/ui/more-box";
import { PageHeader } from "@core/ui/page-header";
import { Photo } from "@core/ui/photo";
import { SureForm } from "@core/ui/sure-form";
import { removePetRow } from "../actions/remove";
import { SEX, wordOf } from "../config/limits";
import { ageWords } from "../domain/pet-days";
import { loadPet, type OnePet } from "../services/load-pet";
import { CarePart } from "./care-part";
import { LostPart } from "./lost-part";
import { PetForm } from "./pet-form";
import { petName } from "./pet-list";
import { PrivatePart } from "./private-part";

export const petMetadata: Metadata = { title: "BarnPets" };
type Props = { params: Promise<{ id: string }> };

function About({ one }: { one: OnePet }) {
  const { p, today } = one;
  return (
    <section className="grid gap-2" aria-label={`About ${petName(p)}`}>
      <Photo src={one.photo} alt={`Photo of ${petName(p)}`} className="max-h-96 w-full rounded-[14px] object-cover" />
      <p className="long-text"><Facts parts={[p.breed, wordOf(SEX, p.sex), ageWords(p.born_on, p.passed_on ?? today, one.lang), p.color]} /></p>
      {p.passed_on && <p><span>Passed on</span> <Day on={p.passed_on} today={today} /></p>}
      {p.status !== "active" && <p>Lives somewhere else now.</p>}
      {p.about && <p className="whitespace-pre-line long-text">{p.about}</p>}
      {!one.mine && <p className="text-[15px] text-muted"><span>Belongs to</span> <span className="font-semibold">{one.names.get(p.owner_id)}</span></p>}
    </section>
  );
}
async function Body({ id }: { id: string }) {
  const one = await loadPet(id);
  if (!one) notFound();
  const { p } = one;
  return (
    <div className="mx-auto grid max-w-3xl grid-cols-[minmax(0,1fr)] gap-6">
      <BackLink href="/pets">BarnPets</BackLink>
      <PageHeader title={petName(p)} sub={p.name ? p.pet_kind : undefined} />
      {one.failed && <p role="alert" className="error-box">Part of this page didn&apos;t load. Reload to try again.</p>}
      <LostPart one={one} />
      <About one={one} />
      {one.mayCare && <><CarePart one={one} /><PrivatePart one={one} /></>}
      {one.mayEdit && <MoreBox title="Change it">
        <div className="grid gap-4"><PetForm kinds={one.kinds} p={p} mine={one.mine} />
          {one.mine && <SureForm action={removePetRow} hidden={{ id: p.id, what: "pet", ...(p.photo_path && { photo: p.photo_path }) }} label="Delete this pet and all its care" sure="Tap again to delete it all" />}</div>
      </MoreBox>}
    </div>
  );
}
export async function PetPage({ params }: Props) {
  const { id } = await params;
  return <AppSwitch on="app_barnpets" name="BarnPets">{() => <Body id={id} />}</AppSwitch>;
}
