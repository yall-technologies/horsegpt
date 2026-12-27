import type { Metadata } from "next";
import { Field as Box, Select, TextInput } from "@/components/care/fields";
import { ActionForm } from "@/components/community/action-form";
import { Day } from "@/components/land/day-words";
import { dollars } from "@core/forms/show";
import { MoreBox } from "@core/ui/more-box";
import { saveChore } from "../actions/save-chore";
import { writeAllowance } from "../actions/write-allowance";
import { FIELD } from "../config/limits";
import { balance } from "../domain/home-days";
import { answersFor } from "../services/answers-for";
import { loadChores } from "../services/load-chores";
import type { House } from "../services/load-house";
import type { Allowance, Person } from "../services/rows";
import { CARD, NotLoaded, PickPerson, Remove } from "./bits";
import { ChoreRow } from "./chore-row";
import { HouseShell, type HomeProps } from "./house-shell";

export const choresMetadata: Metadata = { title: "Chores" };

const ChoreForm = ({ h }: { h: House }) => (
  <ActionForm action={saveChore} submit="Add the chore" hidden={{ place_id: h.here.id }} className="gap-4">
    <Box label="What needs doing" htmlFor="chore-title"><TextInput id="chore-title" name="title" required maxLength={FIELD.title} /></Box>
    <div className="grid gap-4 sm:grid-cols-2">
      <PickPerson id="chore-who" name="person_id" label="Who does it" none="Anyone" people={h.people} />
      <Box label="First day" htmlFor="chore-due"><TextInput id="chore-due" type="date" name="due_on" required defaultValue={h.today} /></Box>
      <Box label="Again every so many days" htmlFor="chore-every" hint="1 is every day. Leave it blank for just once."><TextInput id="chore-every" name="every_days" inputMode="numeric" /></Box>
      <Box label="Allowance for it" htmlFor="chore-pays" hint="It's written down when the chore is checked. No money moves here."><TextInput id="chore-pays" name="allowance" inputMode="decimal" /></Box>
    </div>
  </ActionForm>
);
function PersonMoney({ p, lines, mayWrite, h }: { p: Person; lines: Allowance[]; mayWrite: boolean; h: House }) {
  return (
    <li className={CARD}>
      <p><span className="font-semibold long-text">{p.name}</span> <span className="text-muted">has</span> <span className="font-semibold">{dollars(balance(lines))}</span></p>
      {lines.length > 0 && <MoreBox title="Every line" count={lines.length}><ul className="grid gap-2">{lines.map((l) => (
        <li key={l.id} className="grid gap-1 border-b border-line pb-2 last:border-0"><p><span className="long-text">{l.title}</span> <span className="font-semibold">{dollars(l.amount_cents)}</span></p><p className="text-[15px] text-muted"><Day on={l.on_date} today={h.today} /></p>{mayWrite && <Remove id={l.id} what="allowance" />}</li>
      ))}</ul></MoreBox>}
      {mayWrite && <MoreBox title="Pay out or add">
        <ActionForm action={writeAllowance} submit="Write it down" hidden={{ place_id: h.here.id, person_id: p.id }}>
          <Box label="Paid out or added" htmlFor={`way-${p.id}`}><Select id={`way-${p.id}`} name="way"><option value="out">Paid out</option><option value="add">Added</option></Select></Box>
          <Box label="How much" htmlFor={`much-${p.id}`}><TextInput id={`much-${p.id}`} name="amount" inputMode="decimal" required /></Box>
          <Box label="What for" htmlFor={`for-${p.id}`}><TextInput id={`for-${p.id}`} name="title" maxLength={FIELD.body} /></Box>
        </ActionForm>
      </MoreBox>}
    </li>
  );
}
async function Chores({ h }: { h: House }) {
  const [d, may] = await Promise.all([loadChores(h), answersFor(h)]);
  const paid = h.people.filter((p) => p.role === "kid" && (may.has(p.id) || p.id === h.self?.id)), checks = (who: string | null) => (who ? may.has(who) : h.adult);
  const waiting = d.chores.filter((c) => c.done_at !== null), open = d.chores.filter((c) => c.done_at === null);
  return (
    <>
      {d.failed && <NotLoaded />}
      {h.adult && <MoreBox title="Add a chore"><ChoreForm h={h} /></MoreBox>}
      {waiting.length > 0 && <section className="grid gap-3" aria-labelledby="check"><h2 id="check">Done, to be checked</h2><ul className="grid gap-3">{waiting.map((c) => <ChoreRow key={c.id} c={c} h={h} checks={checks(c.person_id)} full />)}</ul></section>}
      <section className="grid gap-3" aria-labelledby="todo"><h2 id="todo">To do</h2>
        {open.length === 0 ? <p className="text-muted">No chores yet.</p> : <ul className="grid gap-3">{open.map((c) => <ChoreRow key={c.id} c={c} h={h} full />)}</ul>}</section>
      {paid.length > 0 && <section className="grid gap-3" aria-labelledby="money"><h2 id="money">Allowance</h2>
        <p className="text-[15px] text-muted">A record of what was earned and paid. No money moves here. Only the child and whoever answers for them can see it.</p>
        <ul className="grid gap-3">{paid.map((p) => <PersonMoney key={p.id} p={p} lines={d.allowance.filter((l) => l.person_id === p.id)} mayWrite={may.has(p.id)} h={h} />)}</ul></section>}
    </>
  );
}
export const ChoresPage = ({ searchParams }: HomeProps) => <HouseShell searchParams={searchParams} tab="chores">{async (h) => <Chores h={h} />}</HouseShell>;
