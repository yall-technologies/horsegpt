import type { Metadata } from "next";
import { Field as Box, Select, TextInput } from "@/components/care/fields";
import { ActionForm } from "@/components/community/action-form";
import { MoreBox } from "@core/ui/more-box";
import { SureForm } from "@core/ui/sure-form";
import { addPerson } from "../actions/add-person";
import { answerHome } from "../actions/answer";
import { removeHomeRow } from "../actions/remove";
import { renamePerson } from "../actions/rename-person";
import { saveHome } from "../actions/save-home";
import { FIELD, ROLE, wordOf } from "../config/limits";
import { answersFor } from "../services/answers-for";
import type { House } from "../services/load-house";
import type { Person } from "../services/rows";
import { CARD } from "./bits";
import { HouseShell, type HomeProps } from "./house-shell";

export const peopleMetadata: Metadata = { title: "People" };

const AddForm = ({ h }: { h: House }) => (
  <ActionForm action={addPerson} submit="Add them" hidden={{ place_id: h.here.id }} className="gap-4">
    <Box label="Name" htmlFor="who-name"><TextInput id="who-name" name="name" required maxLength={FIELD.name} /></Box>
    <Box label="Adult or child" htmlFor="who-role" hint="Adults see bills and add things. Children see lists, meals, chores and dates."><Select id="who-role" name="role">{Object.entries(ROLE).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</Select></Box>
    <Box label="Their @name on HorseGPT" htmlFor="who-handle" hint="Leave it blank for someone with no account. They can still have chores and rides."><TextInput id="who-handle" name="handle" maxLength={FIELD.handle} autoCapitalize="none" /></Box>
  </ActionForm>
);
function Row({ p, h, may }: { p: Person; h: House; may: boolean }) {
  const boss = p.user_id !== null && p.user_id === h.here.owner_id, canDrop = !boss && h.adult && (h.owns || may);
  return (
    <li className={CARD}>
      <p className="text-[17px] font-semibold long-text">{p.name}{p.id === h.self?.id && <> <span className="font-normal text-muted">(you)</span></>}</p>
      <p className="text-[15px] text-muted">{p.status === "asked" ? "Asked, no answer yet" : wordOf(ROLE, p.role)}</p>
      {boss && <p className="text-[15px] text-muted">Runs this household</p>}
      {h.adult && may && p.status === "in" && <MoreBox title="Change the name"><ActionForm action={renamePerson} submit="Save" hidden={{ id: p.id }}><Box label="Name" htmlFor={`name-${p.id}`}><TextInput id={`name-${p.id}`} name="name" required maxLength={FIELD.name} defaultValue={p.name} /></Box></ActionForm></MoreBox>}
      {canDrop && p.id !== h.self?.id && <SureForm action={removeHomeRow} hidden={{ id: p.id, what: "person" }} label="Take them out" sure="Tap again. Their rides and allowance go too." />}
      {!boss && p.id === h.self?.id && <SureForm action={answerHome} hidden={{ id: p.id }} label="Leave this household" sure="Tap again to leave" />}
    </li>
  );
}
async function People({ h }: { h: House }) {
  const may = await answersFor(h);
  return (
    <>
      {h.adult && <MoreBox title="Add someone"><AddForm h={h} /></MoreBox>}
      <ul className="grid gap-3" aria-label="People in this household">{[...h.people, ...h.waiting].map((p) => <Row key={p.id} p={p} h={h} may={may.has(p.id)} />)}</ul>
      {h.owns && <MoreBox title="Change this household">
        <div className="grid gap-4"><ActionForm action={saveHome} submit="Save" hidden={{ id: h.here.id }}><Box label="What to call it" htmlFor="home-name"><TextInput id="home-name" name="place_label" required maxLength={FIELD.name} defaultValue={h.here.place_label} /></Box></ActionForm>
          <SureForm action={removeHomeRow} hidden={{ id: h.here.id, what: "place" }} label="Delete the household and everything in it" sure="Tap again to delete it all" /></div>
      </MoreBox>}
    </>
  );
}
export const PeoplePage = ({ searchParams }: HomeProps) => <HouseShell searchParams={searchParams} tab="people">{async (h) => <People h={h} />}</HouseShell>;
