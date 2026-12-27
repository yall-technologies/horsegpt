import type { Metadata } from "next";
import Link from "next/link";
import { Field as Box, TextArea, TextInput } from "@/components/care/fields";
import { ActionForm } from "@/components/community/action-form";
import { Day } from "@/components/land/day-words";
import { AppSwitch } from "@core/ui/app-switch";
import { MoreBox } from "@core/ui/more-box";
import { PageHeader } from "@core/ui/page-header";
import { SureForm } from "@core/ui/sure-form";
import { removePetRow } from "../actions/remove";
import { startSit } from "../actions/start-sit";
import { stopSit } from "../actions/stop-sit";
import { FIELD } from "../config/limits";
import { sitState } from "../domain/pet-days";
import { loadSitting, type Sitting } from "../services/load-sitting";
import type { Sit, SitAhead } from "../services/rows";
import { petName } from "./pet-list";
import { PetTabs } from "./pet-tabs";

export const sittingMetadata: Metadata = { title: "Pet sitting" };
const STATE = { now: "Open to them now", later: "Not started yet", over: "Over", stopped: "Stopped" } as const;

function SitForm({ h }: { h: Sitting }) {
  return (
    <ActionForm action={startSit} submit="Share the care sheet" className="gap-4">
      <Box label="Sitter's @name" htmlFor="sit-who" hint="They need to be on HorseGPT."><TextInput id="sit-who" name="handle" required maxLength={FIELD.handle} autoCapitalize="none" /></Box>
      <fieldset className="grid gap-1"><legend className="font-semibold">Which pets</legend>
        {h.pets.map((p) => <label key={p.id} className="flex min-h-12 items-center gap-3"><input type="checkbox" name="pets" value={p.id} className="h-5 w-5" /><span className="long-text">{petName(p)}</span></label>)}</fieldset>
      <div className="grid gap-4 sm:grid-cols-2">
        <Box label="First day" htmlFor="sit-from"><TextInput id="sit-from" type="date" name="starts_on" required defaultValue={h.today} /></Box>
        <Box label="Last day" htmlFor="sit-to"><TextInput id="sit-to" type="date" name="ends_on" required /></Box>
      </div>
      <Box label="About the house" htmlFor="sit-house" hint="Where the feed is, which gates to shut."><TextArea id="sit-house" name="house_notes" maxLength={FIELD.house} /></Box>
      <Box label="How to reach you" htmlFor="sit-reach"><TextInput id="sit-reach" name="reach_me" maxLength={FIELD.reach} /></Box>
    </ActionForm>
  );
}
/** A sit that hasn't started: its sitter gets the days now, and everything else on the first one. */
const Ahead = ({ s, h }: { s: SitAhead; h: Sitting }) => (
  <li className="grid gap-2 rounded-[14px] border border-line bg-card px-4 py-3">
    <p className="text-[17px] font-semibold long-text">{h.names.get(s.owner_id)}</p>
    <p className="text-[15px] text-muted"><Day on={s.starts_on} today={h.today} /> <span>until</span> <Day on={s.ends_on} today={h.today} /></p>
    <p className="text-[15px]">The care sheets, the house notes and how to reach the owner open on the first day.</p>
  </li>
);
function OneSit({ s, h, given }: { s: Sit; h: Sitting; given: boolean }) {
  const now = sitState(s, h.today), pets = s.pet_ids.flatMap((id) => h.byId.get(id) ?? []);
  return (
    <li className="grid gap-2 rounded-[14px] border border-line bg-card px-4 py-3">
      <p className="text-[17px] font-semibold long-text">{h.names.get(given ? s.sitter_id : s.owner_id)}</p>
      <p className="text-[15px] text-muted"><Day on={s.starts_on} today={h.today} /> <span>until</span> <Day on={s.ends_on} today={h.today} /></p>
      {given && <p className="text-[15px]">{STATE[now]}</p>}
      {pets.length > 0 && <ul className="flex flex-wrap gap-x-4">{pets.map((p) => <li key={p.id}><Link href={`/pets/${p.id}`} className="inline-flex min-h-12 items-center font-semibold underline long-text">{petName(p)}</Link></li>)}</ul>}
      {s.house_notes && <p className="whitespace-pre-line long-text">{s.house_notes}</p>}
      {s.reach_me && <p className="long-text"><span className="text-muted">Reach the owner:</span> <span>{s.reach_me}</span></p>}
      {given && (now === "now" || now === "later") && <SureForm action={stopSit} hidden={{ id: s.id }} label="Stop sharing" sure="Tap again to stop" />}
      {given && (now === "over" || now === "stopped") && <SureForm action={removePetRow} hidden={{ id: s.id, what: "sit" }} label="Remove" sure="Tap again to remove" />}
    </li>
  );
}
async function Body() {
  const h = await loadSitting();
  if (!h) return null;
  return (
    <div className="mx-auto grid max-w-3xl grid-cols-[minmax(0,1fr)] gap-6">
      <div className="min-w-0"><PageHeader title="Pet sitting" sub="Let someone see the care sheet while you're away. It closes by itself after the last day." /><PetTabs current="sitting" /></div>
      {h.failed && <p role="alert" className="error-box">Part of this page didn&apos;t load. Reload to try again.</p>}
      {h.theirs.length + h.ahead.length > 0 && <section className="grid gap-3" aria-labelledby="theirs"><h2 id="theirs">Pets you&apos;re looking after</h2><ul className="grid gap-3">{h.theirs.map((s) => <OneSit key={s.id} s={s} h={h} given={false} />)}{h.ahead.map((s) => <Ahead key={s.id} s={s} h={h} />)}</ul></section>}
      <section className="grid gap-3" aria-labelledby="given"><h2 id="given">Your sitters</h2>
        {h.pets.length === 0 ? <p className="text-muted">Add a pet first, then you can pick a sitter for it.</p> : <MoreBox title="Pick a sitter"><SitForm h={h} /></MoreBox>}
        {h.given.length === 0 ? <p className="text-muted">Nobody has your care sheet.</p> : <ul className="grid gap-3">{h.given.map((s) => <OneSit key={s.id} s={s} h={h} given />)}</ul>}
      </section>
    </div>
  );
}
export const SittingPage = () => <AppSwitch on="app_barnpets" name="BarnPets">{Body}</AppSwitch>;
