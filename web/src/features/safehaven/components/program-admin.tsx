import { Field as Box, TextArea, TextInput } from "@/components/care/fields";
import { ActionForm } from "@/components/community/action-form";
import { box } from "@core/forms/show";
import { MoreBox } from "@core/ui/more-box";
import { saveProgram } from "../actions/save-program";
import { FIELD } from "../config/limits";
import type { Program } from "../services/rows";
import { NeedBoxes } from "./need-boxes";

function ProgramForm({ p }: { p?: Program }) {
  const at = (k: string) => `${k}-${p?.id ?? "new"}`;
  return (
    <ActionForm action={saveProgram} submit={p ? "Save" : "Add the program"} hidden={p && { id: p.id }} className="gap-4">
      <Box label="Name" htmlFor={at("pname")}><TextInput id={at("pname")} name="name" required maxLength={FIELD.program} defaultValue={box(p?.name)} /></Box>
      <NeedBoxes picked={p?.needs ?? []} label="What it helps with" />
      <Box label="States" htmlFor={at("pstates")} hint="Two letters each, like TX, OK. Leave it blank for every state."><TextInput id={at("pstates")} name="states" maxLength={FIELD.does} defaultValue={box(p?.states.join(", "))} /></Box>
      <Box label="What it does" htmlFor={at("pwhat")}><TextArea id={at("pwhat")} name="what_it_does" required maxLength={FIELD.does} defaultValue={box(p?.what_it_does)} /></Box>
      <Box label="How to ask" htmlFor={at("phow")}><TextArea id={at("phow")} name="how_to_ask" maxLength={FIELD.does} defaultValue={box(p?.how_to_ask)} /></Box>
      <Box label="Their page" htmlFor={at("purl")}><TextInput id={at("purl")} name="url" type="url" maxLength={FIELD.url} defaultValue={box(p?.url)} /></Box>
      <Box label="Where we read this" htmlFor={at("psource")}><TextInput id={at("psource")} name="source_url" type="url" required maxLength={FIELD.url} defaultValue={box(p?.source_url)} /></Box>
      <label className="flex min-h-12 items-center gap-3"><input type="checkbox" name="active" value="1" defaultChecked={p?.active ?? true} className="h-5 w-5" /><span>Show it to members</span></label>
      <Box label="Why you're changing it" htmlFor={at("pwhy")} hint="Kept in the admin log."><TextInput id={at("pwhy")} name="reason" required maxLength={FIELD.reason} /></Box>
    </ActionForm>
  );
}
/** Admins keep the list of programs here. The database checks they're an admin and logs each change. */
export const ProgramAdmin = ({ all }: { all: Program[] }) => (
  <section className="grid gap-3" aria-labelledby="admin"><h2 id="admin">Admin: the program list</h2>
    <MoreBox title="Add a program"><ProgramForm /></MoreBox>
    <MoreBox title="Change a program" count={all.length}><div className="grid gap-3">{all.map((p) => <MoreBox key={p.id} title={p.name}><ProgramForm p={p} /></MoreBox>)}</div></MoreBox>
  </section>
);
