import type { Metadata } from "next";
import Link from "next/link";
import { Field as Box, TextArea, TextInput } from "@/components/care/fields";
import { ActionForm } from "@/components/community/action-form";
import { FarmPick } from "@/components/land/farm-pick";
import { Facts } from "@/components/land/facts";
import { box } from "@core/forms/show";
import { MoreBox } from "@core/ui/more-box";
import { saveFoster } from "../actions/save-foster";
import { FIELD, FOSTER, wordOf } from "../config/limits";
import { loadFosters, type FosterRow } from "../services/load-fosters";
import type { Foster } from "../services/rows";
import { CARD, Head, NotLoaded, PAGE, PickState, PickWord, Remove, Switched } from "./bits";
import { FosterContact } from "./foster-contact";

export const fostersMetadata: Metadata = { title: "Foster homes" };

function FosterForm({ f }: { f?: Foster }) {
  const at = (k: string) => `${k}-${f?.id ?? "new"}`;
  return (
    <ActionForm action={saveFoster} submit={f ? "Save" : "Add this home"} hidden={f && { id: f.id }} className="gap-4">
      <div className="grid gap-4 sm:grid-cols-2">
        <Box label="Name" htmlFor={at("name")}><TextInput id={at("name")} name="name" required maxLength={FIELD.name} defaultValue={box(f?.name)} /></Box>
        <PickWord id={at("status")} name="status" label="Room right now" list={FOSTER} value={f?.status ?? "open"} />
        <Box label="How many horses they can take" htmlFor={at("spaces")}><TextInput id={at("spaces")} name="spaces" inputMode="numeric" defaultValue={box(f?.spaces)} /></Box>
        <Box label="Phone" htmlFor={at("phone")}><TextInput id={at("phone")} name="phone" type="tel" maxLength={FIELD.phone} defaultValue={box(f?.phone)} /></Box>
        <Box label="Email" htmlFor={at("email")}><TextInput id={at("email")} name="email" type="email" maxLength={FIELD.email} defaultValue={box(f?.email)} /></Box>
        <Box label="City" htmlFor={at("city")}><TextInput id={at("city")} name="city" maxLength={FIELD.city} defaultValue={box(f?.city)} /></Box>
        <PickState id={at("state")} value={f?.state} />
      </div>
      <Box label="Notes" htmlFor={at("notes")} hint="What they can handle, fences, other animals."><TextArea id={at("notes")} name="notes" maxLength={FIELD.foster} defaultValue={box(f?.notes)} /></Box>
      <FarmPick id={at("farm")} value={f?.farm_id} />
    </ActionForm>
  );
}
const Home = ({ row: { f, runs, staying } }: { row: FosterRow }) => (
  <li className={CARD}>
    <p className="text-[17px] font-semibold long-text">{f.name}</p>
    <p className="text-[15px] text-muted"><Facts parts={[wordOf(FOSTER, f.status), f.spaces !== null && <><span>Room for</span> <span>{f.spaces}</span></>, <><span>Staying now:</span> <span>{staying.length}</span></>]} /></p>
    <FosterContact f={f} />
    {f.notes && <p className="whitespace-pre-line text-[15px] long-text">{f.notes}</p>}
    {staying.length > 0 && <ul className="flex flex-wrap gap-x-4" aria-label="Horses staying here">{staying.map((h) => <li key={h.id}><Link href={`/rescue/office/${h.id}`} className="inline-flex min-h-12 items-center font-semibold underline long-text">{h.name}</Link></li>)}</ul>}
    {runs && <MoreBox title="Change this home"><div className="grid gap-4"><FosterForm f={f} /><Remove id={f.id} what="foster" /></div></MoreBox>}
  </li>
);
async function Body() {
  const d = await loadFosters();
  if (!d) return null;
  return (
    <div className={PAGE}>
      <Head title="Foster homes" sub="The people who take horses in for you. Only you and the farm you share with can see them." tab="fosters" />
      {d.failed && <NotLoaded />}
      <MoreBox title="Add a foster home"><FosterForm /></MoreBox>
      {d.fosters.length === 0 ? <p className="text-muted">No foster homes yet.</p> : <ul className="grid gap-3" aria-label="Foster homes">{d.fosters.map((row) => <Home key={row.f.id} row={row} />)}</ul>}
    </div>
  );
}
export const FostersPage = () => <Switched>{Body}</Switched>;
