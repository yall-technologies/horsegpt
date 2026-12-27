import { Field as Box, TextArea, TextInput } from "@/components/care/fields";
import { ActionForm } from "@/components/community/action-form";
import { box } from "@core/forms/show";
import { MoreBox } from "@core/ui/more-box";
import { savePrivate } from "../actions/save-private";
import { FIELD } from "../config/limits";
import type { OnePet } from "../services/load-pet";

const Fact = ({ label, children }: { label: string; children: React.ReactNode }) => <div className="grid gap-0.5"><dt className="text-[15px] text-muted">{label}</dt><dd className="whitespace-pre-line long-text">{children}</dd></div>;
const phoneLink = (n: string) => `tel:${n.replace(/[^\d+]/g, "")}`;
function PrivateForm({ one }: { one: OnePet }) {
  const o = one.own;
  return (
    <ActionForm action={savePrivate} submit="Save these notes" hidden={{ pet_id: one.p.id, ...(o && { id: o.id }) }} className="gap-4">
      <Box label="Feeding" htmlFor="own-feed" hint="What, how much and when."><TextArea id="own-feed" name="feed_notes" maxLength={FIELD.keep} defaultValue={box(o?.feed_notes)} /></Box>
      <Box label="Habits and things to know" htmlFor="own-habits"><TextArea id="own-habits" name="habits" maxLength={FIELD.keep} defaultValue={box(o?.habits)} /></Box>
      <Box label="If something goes wrong" htmlFor="own-emergency"><TextArea id="own-emergency" name="emergency" maxLength={FIELD.keep} defaultValue={box(o?.emergency)} /></Box>
      <div className="grid gap-4 sm:grid-cols-2">
        <Box label="Vet" htmlFor="own-vet"><TextInput id="own-vet" name="vet_name" maxLength={FIELD.clinic} defaultValue={box(o?.vet_name)} /></Box>
        <Box label="Vet's phone" htmlFor="own-phone"><TextInput id="own-phone" name="vet_phone" type="tel" maxLength={FIELD.phone} defaultValue={box(o?.vet_phone)} /></Box>
        <Box label="Chip number" htmlFor="own-chip"><TextInput id="own-chip" name="chip_number" maxLength={FIELD.chip} defaultValue={box(o?.chip_number)} /></Box>
        <Box label="Insurance" htmlFor="own-insurance"><TextInput id="own-insurance" name="insurance" maxLength={FIELD.insurance} defaultValue={box(o?.insurance)} /></Box>
      </div>
    </ActionForm>
  );
}
/** The care sheet: feeding, habits, vet and chip. */
export function PrivatePart({ one }: { one: OnePet }) {
  const o = one.own, any = o && [o.feed_notes, o.habits, o.emergency, o.vet_name, o.vet_phone, o.chip_number, o.insurance].some(Boolean);
  return (
    <section className="grid gap-3" aria-labelledby="sheet"><h2 id="sheet">Care sheet</h2>
      <p className="text-[15px] text-muted">Only the owner, their farm and a sitter they pick can see this.</p>
      {any ? (
        <dl className="grid gap-3">
          {o.feed_notes && <Fact label="Feeding">{o.feed_notes}</Fact>}
          {o.habits && <Fact label="Habits and things to know">{o.habits}</Fact>}
          {o.emergency && <Fact label="If something goes wrong">{o.emergency}</Fact>}
          {o.vet_name && <Fact label="Vet">{o.vet_name}</Fact>}
          {o.vet_phone && <Fact label="Vet's phone"><a href={phoneLink(o.vet_phone)} className="inline-flex min-h-12 items-center underline">{o.vet_phone}</a></Fact>}
          {o.chip_number && <Fact label="Chip number">{o.chip_number}</Fact>}
          {o.insurance && <Fact label="Insurance">{o.insurance}</Fact>}
        </dl>
      ) : <p className="text-muted">Nothing on it yet.</p>}
      {one.mayEdit && <MoreBox title={any ? "Change the care sheet" : "Fill in the care sheet"}><PrivateForm one={one} /></MoreBox>}
    </section>
  );
}
