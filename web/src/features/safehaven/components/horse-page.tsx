import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { BackLink } from "@/components/entities/bits";
import { ActionForm } from "@/components/community/action-form";
import { Day } from "@/components/land/day-words";
import { Facts } from "@/components/land/facts";
import { dollars } from "@core/forms/show";
import { MoreBox } from "@core/ui/more-box";
import { PageHeader } from "@core/ui/page-header";
import { setStage } from "../actions/set-stage";
import { CAME, PICK_STAGE, STAGE, wordOf } from "../config/limits";
import { agreementState } from "../domain/case-state";
import { loadHorse, type OneHorse } from "../services/load-horse";
import { NotLoaded, PAGE, PickWord, Remove, Switched } from "./bits";
import { FosterContact } from "./foster-contact";
import { HorseAgreements } from "./horse-agreements";
import { HorseChecks } from "./horse-checks";
import { HorseForm } from "./horse-form";
import { HorseNotes } from "./horse-notes";

export const horseMetadata: Metadata = { title: "Rescue horse" };
type Props = { params: Promise<{ id: string }> };
const PICKS = Object.fromEntries(PICK_STAGE.map((k) => [k, STAGE[k]]));

function Stage({ one }: { one: OneHorse }) {
  const { h } = one, waits = one.agreements.some((a) => agreementState(a) === "waiting");
  return (
    <section className="grid gap-3" aria-labelledby="stage"><h2 id="stage">Where it stands</h2>
      <p className="text-[17px] font-semibold">{wordOf(STAGE, h.stage)}</p>
      <p className="text-[15px] text-muted long-text"><Facts parts={[h.intake_on && <><span>Came in</span> <Day on={h.intake_on} today={one.today} /></>, wordOf(CAME, h.came_how), h.came_from, h.adopted_on && <><span>Went home</span> <Day on={h.adopted_on} today={one.today} /></>, h.fee_cents !== null && <><span>Adoption fee</span> <span>{dollars(h.fee_cents)}</span></>]} /></p>
      {h.condition && <p className="whitespace-pre-line long-text">{h.condition}</p>}
      {one.mayEdit && (waits ? <p className="text-muted">An agreement is waiting for an answer. Take it back first to move this horse to another stage.</p> : (
        <MoreBox title="Move it to another stage"><ActionForm action={setStage} submit="Save the stage" hidden={{ id: h.id, was: h.stage }}><PickWord id="horse-stage" name="stage" label="Stage" list={PICKS} value={h.stage === "pending" ? "ready" : h.stage} /></ActionForm></MoreBox>
      ))}
    </section>
  );
}
async function Body({ id }: { id: string }) {
  const one = await loadHorse(id);
  if (!one) notFound();
  const { h } = one;
  return (
    <div className={PAGE}>
      <BackLink href="/rescue/office">Rescue horses</BackLink>
      <PageHeader title={h.horse_name || h.title} sub="Only you and the farm you share it with can see this." />
      {one.failed && <NotLoaded />}
      <Stage one={one} />
      {one.foster && <section className="grid gap-2" aria-labelledby="foster"><h2 id="foster">Foster home</h2><p className="font-semibold long-text">{one.foster.name}</p><FosterContact f={one.foster} /></section>}
      <HorseChecks one={one} />
      <HorseNotes one={one} />
      <HorseAgreements one={one} />
      {one.mayEdit && <MoreBox title="Change this horse's file">
        <div className="grid gap-4"><HorseForm choices={one.choices} today={one.today} h={h} owns={one.owns} />
          {one.owns && <Remove id={h.id} what="horse" label="Delete this horse's file and notes" sure="Tap again to delete it all" />}</div>
      </MoreBox>}
    </div>
  );
}
export async function HorsePage({ params }: Props) {
  const { id } = await params;
  return <Switched>{() => <Body id={id} />}</Switched>;
}
