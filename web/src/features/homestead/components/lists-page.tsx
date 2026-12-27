import type { Metadata } from "next";
import { Field as Box, Select, TextArea, TextInput } from "@/components/care/fields";
import { ActionForm } from "@/components/community/action-form";
import { Facts } from "@/components/land/facts";
import { MoreBox } from "@core/ui/more-box";
import { SureForm } from "@core/ui/sure-form";
import { addItems } from "../actions/add-items";
import { addList } from "../actions/add-list";
import { closeList } from "../actions/close-list";
import { FIELD, LIST_KIND, wordOf } from "../config/limits";
import { byAisle } from "../domain/home-days";
import type { House } from "../services/load-house";
import { loadLists } from "../services/load-lists";
import type { HomeList, Item } from "../services/rows";
import { CARD, NotLoaded, Remove } from "./bits";
import { HouseShell, type HomeProps } from "./house-shell";
import { TickItem } from "./tick-item";

export const listsMetadata: Metadata = { title: "Household lists" };

function ItemForm({ l, h, aisles }: { l: HomeList; h: House; aisles: string[] }) {
  const shop = l.kind === "grocery";
  return (
    <ActionForm action={addItems} submit="Put it on" hidden={{ place_id: h.here.id, list_id: l.id }}>
      <Box label="What to add" htmlFor={`add-${l.id}`} hint="One on each line adds them all."><TextArea id={`add-${l.id}`} name="body" required /></Box>
      {shop && <div className="grid gap-4 sm:grid-cols-2"><Box label="How much" htmlFor={`much-${l.id}`}><TextInput id={`much-${l.id}`} name="amount" maxLength={FIELD.amount} /></Box>
        <Box label="Aisle" htmlFor={`aisle-${l.id}`}><Select id={`aisle-${l.id}`} name="aisle"><option value="">Not sure</option>{aisles.map((a) => <option key={a} value={a}>{a}</option>)}</Select></Box></div>}
    </ActionForm>
  );
}
function OneList({ l, items, h, aisles }: { l: HomeList; items: Item[]; h: House; aisles: string[] }) {
  const open = byAisle(items.filter((i) => !i.got_at), aisles), got = items.filter((i) => i.got_at), kind = wordOf(LIST_KIND, l.kind);
  return (
    <section className={CARD} aria-labelledby={`list-${l.id}`}>
      <h2 id={`list-${l.id}`} className="long-text">{l.name}</h2>
      {kind !== l.name && <p className="text-[15px] text-muted">{kind}</p>}
      {items.length === 0 ? <p className="text-muted">Nothing on it yet.</p> : open.length === 0 && <p>Everything is ticked off.</p>}
      {open.length > 0 && <ul className="grid">{open.map((i) => <li key={i.id} className="border-b border-line last:border-0"><TickItem id={i.id} got={false} body={i.body}><Facts parts={[i.amount, i.aisle]} /></TickItem></li>)}</ul>}
      <MoreBox title="Add to this list"><ItemForm l={l} h={h} aisles={aisles} /></MoreBox>
      {got.length > 0 && <MoreBox title="Ticked off" count={got.length}><ul className="grid">{got.map((i) => <li key={i.id} className="flex flex-wrap items-center justify-between gap-2"><TickItem id={i.id} got body={i.body} /><Remove id={i.id} what="item" /></li>)}</ul></MoreBox>}
      {h.adult && <div className="flex flex-wrap gap-2"><SureForm action={closeList} hidden={{ id: l.id }} label="Finished with this list" sure="Tap again to put it away" /></div>}
    </section>
  );
}
async function Lists({ h }: { h: House }) {
  const d = await loadLists(h);
  return (
    <>
      {d.failed && <NotLoaded />}
      {h.adult && <MoreBox title="Start a list">
        <ActionForm action={addList} submit="Start the list" hidden={{ place_id: h.here.id }}>
          <Box label="Kind of list" htmlFor="list-kind"><Select id="list-kind" name="kind">{Object.entries(LIST_KIND).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</Select></Box>
          <Box label="Name" htmlFor="list-name" hint="You can leave this blank."><TextInput id="list-name" name="name" maxLength={FIELD.name} /></Box>
        </ActionForm>
      </MoreBox>}
      {d.lists.length === 0 ? <p className="text-muted">No lists yet. Start one and everyone in the household can add to it.</p> : d.lists.map((l) => <OneList key={l.id} l={l} items={d.items.filter((i) => i.list_id === l.id)} h={h} aisles={d.aisles} />)}
    </>
  );
}
export const ListsPage = ({ searchParams }: HomeProps) => <HouseShell searchParams={searchParams} tab="lists">{async (h) => <Lists h={h} />}</HouseShell>;
