import type { Metadata } from "next";
import { Field as Box, TextArea, TextInput } from "@/components/care/fields";
import { ActionForm } from "@/components/community/action-form";
import { Day, Due } from "@/components/land/day-words";
import { Facts } from "@/components/land/facts";
import { FarmPick } from "@/components/land/farm-pick";
import { box, dollarBox, dollars } from "@core/forms/show";
import { MoreBox } from "@core/ui/more-box";
import { boardPaid } from "../actions/board-paid";
import { saveRetiree } from "../actions/save-retiree";
import { FIELD, RETIRED, wordOf } from "../config/limits";
import { loadRetired, type Retired } from "../services/load-retired";
import type { Retiree } from "../services/rows";
import { CARD, Head, NotLoaded, PAGE, PickNamed, PickWord, Remove, Switched } from "./bits";

export const retiredMetadata: Metadata = { title: "Retired horses" };

function RetireeForm({ d, r }: { d: Retired; r?: Retiree }) {
  const at = (k: string) => `${k}-${r?.id ?? "new"}`;
  return (
    <ActionForm action={saveRetiree} submit={r ? "Save" : "Add this horse"} hidden={{ was_board: r?.next_board_on ?? "", ...(r && { id: r.id }) }} className="gap-4">
      <div className="grid gap-4 sm:grid-cols-2">
        <Box label="Horse's name" htmlFor={at("horse")}><TextInput id={at("horse")} name="horse_name" required maxLength={FIELD.name} defaultValue={box(r?.horse_name)} /></Box>
        <PickNamed id={at("page")} name="animal_id" label="Its page in My Horses" none="No page picked" items={d.animals} value={r?.animal_id} />
        <Box label="Where it lives" htmlFor={at("place")}><TextInput id={at("place")} name="place_name" maxLength={FIELD.place} defaultValue={box(r?.place_name)} /></Box>
        <Box label="Who to call there" htmlFor={at("contact")}><TextInput id={at("contact")} name="place_contact" maxLength={FIELD.contact} defaultValue={box(r?.place_contact)} /></Box>
        <Box label="Board each month" htmlFor={at("month")}><TextInput id={at("month")} name="month" inputMode="decimal" defaultValue={dollarBox(r?.month_cents)} /></Box>
        <Box label="Board is due next" htmlFor={at("board")} hint="It comes round on the same day every month."><TextInput id={at("board")} type="date" name="next_board_on" defaultValue={box(r?.next_board_on)} /></Box>
        <Box label="Day it moved there" htmlFor={at("start")}><TextInput id={at("start")} type="date" name="started_on" defaultValue={box(r?.started_on)} /></Box>
        <Box label="Last time you visited" htmlFor={at("visit")}><TextInput id={at("visit")} type="date" name="last_visit_on" defaultValue={box(r?.last_visit_on)} /></Box>
        <PickWord id={at("status")} name="status" label="Now" list={RETIRED} value={r?.status ?? "living"} hint="Board reminders stop for a horse that moved or passed on." />
      </div>
      <Box label="Notes" htmlFor={at("notes")}><TextArea id={at("notes")} name="notes" maxLength={FIELD.note} defaultValue={box(r?.notes)} /></Box>
      {!r || r.owner_id === d.me ? <FarmPick id={at("farm")} value={r?.farm_id} /> : r.farm_id && <input type="hidden" name="farm_id" value={r.farm_id} />}
    </ActionForm>
  );
}
function Row({ r, d }: { r: Retiree; d: Retired }) {
  const lives = r.status === "living";
  return (
    <li className={CARD}>
      <p className="text-[17px] font-semibold long-text">{r.horse_name}</p>
      <p className="text-[15px] text-muted long-text"><Facts parts={[!lives && wordOf(RETIRED, r.status), r.place_name, r.place_contact, r.month_cents !== null && <><span>{dollars(r.month_cents)}</span> <span>a month</span></>, r.last_visit_on && <><span>Last visit</span> <Day on={r.last_visit_on} today={d.today} /></>]} /></p>
      {r.notes && <p className="whitespace-pre-line text-[15px] long-text">{r.notes}</p>}
      {lives && r.next_board_on && <p><span className="text-muted">Board due:</span> <Day on={r.next_board_on} today={d.today} /> · <Due on={r.next_board_on} today={d.today} /></p>}
      {d.may(r) && <>
        {lives && r.next_board_on && <ActionForm action={boardPaid} submit="Board is paid" variant="secondary" hidden={{ id: r.id }} />}
        <MoreBox title="Change it"><div className="grid gap-4"><RetireeForm d={d} r={r} /><Remove id={r.id} what="retiree" /></div></MoreBox>
      </>}
    </li>
  );
}
async function Body() {
  const d = await loadRetired();
  if (!d) return null;
  return (
    <div className={PAGE}>
      <Head title="Retired horses" sub="Where each old friend lives, what board costs and when it's due." tab="retired" />
      {d.failed && <NotLoaded />}
      <MoreBox title="Add a retired horse"><RetireeForm d={d} /></MoreBox>
      {d.month > 0 && <p><span className="text-muted">Board for all of them each month:</span> <span className="font-semibold">{dollars(d.month)}</span></p>}
      {d.living.length === 0 ? <p className="text-muted">No retired horses yet.</p> : <ul className="grid gap-3" aria-label="Retired horses">{d.living.map((r) => <Row key={r.id} r={r} d={d} />)}</ul>}
      {d.before.length > 0 && <MoreBox title="Horses from before" count={d.before.length}><ul className="grid gap-3">{d.before.map((r) => <Row key={r.id} r={r} d={d} />)}</ul></MoreBox>}
    </div>
  );
}
export const RetiredPage = () => <Switched>{Body}</Switched>;
