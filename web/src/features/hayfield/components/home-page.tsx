import type { Metadata } from "next";
import Link from "next/link";
import { dueWords } from "@/lib/care-dates";
import { facts } from "@core/forms/show";
import { LandMap, type LandShape } from "@core/map/land-map";
import { acresWords, cornersOf } from "@core/map/shape";
import { AppSwitch } from "@core/ui/app-switch";
import { ButtonLink } from "@core/ui/button";
import { EmptyState } from "@core/ui/empty-state";
import { PageHeader } from "@core/ui/page-header";
import { FIELD_USE, LIST } from "../config/limits";
import { hayOnHand } from "../domain/grass";
import { loadHome, type Home } from "../services/load-home";
import { HayTabs } from "./hay-tabs";
import { JobList } from "./job-list";
import { StateBadges } from "./state-badges";

export const homeMetadata: Metadata = { title: "HayField" };
const tone = (s: Home["states"] extends Map<string, infer S> ? S | undefined : never): LandShape["tone"] => (s?.keepOff ? "red" : s?.restUntil ? "gold" : "teal");

function Fields({ h }: { h: Home }) {
  const shapes = h.fields.map((f): LandShape => ({ id: f.id, label: f.name, corners: cornersOf(f.map_json), tone: tone(h.states.get(f.id)), href: `/hay/fields/${f.id}` })).filter((s) => s.corners.length);
  return (
    <>
      {shapes.length > 0 && <LandMap label="Map of your fields" shapes={shapes} />}
      <ul className="grid gap-3">
        {h.fields.map((f) => (
          <li key={f.id} className="grid gap-2 rounded-[14px] border border-line bg-card px-4 py-3">
            <Link href={`/hay/fields/${f.id}`} className="inline-flex min-h-12 items-center text-[17px] font-semibold underline long-text">{f.name}</Link>
            <p className="text-[15px] text-muted">{facts(FIELD_USE[f.field_use as keyof typeof FIELD_USE], f.acres !== null && acresWords(Number(f.acres)), f.crop)}</p>
            {f.field_use !== "hay" && f.field_use !== "crop" || h.states.get(f.id)?.hayWait ? <StateBadges state={h.states.get(f.id)} today={h.today} /> : null}
          </li>
        ))}
      </ul>
    </>
  );
}
async function Body() {
  const h = await loadHome();
  if (!h) return null;
  const hay = hayOnHand(h.lots), names = new Map(h.fields.map((f) => [f.id, f.name]));
  return (
    <div className="mx-auto grid max-w-3xl grid-cols-[minmax(0,1fr)] gap-6">
      <div className="min-w-0"><PageHeader title="HayField" sub="Your fields, the work on them, grazing, hay and water." action={<ButtonLink href="/hay/fields/new" variant="primary" icon="plus">Add a field</ButtonLink>} /><HayTabs current="fields" /></div>
      {h.failed && <p role="alert" className="error-box">Part of this page didn&apos;t load. Reload to try again.</p>}
      {h.fields.length === 0 ? <EmptyState icon="sun" title="No fields yet" body="Add a hay field or a pasture. Draw it on the map and the acres fill in." action={{ label: "Add your first field", href: "/hay/fields/new" }} /> : <Fields h={h} />}
      {h.todo.length > 0 && <section className="grid gap-3" aria-labelledby="todo"><h2 id="todo">Work coming up</h2><JobList jobs={h.todo.slice(0, LIST.shownJobs)} mayEdit={(j) => h.mayEdit.has(j.field_id)} today={h.today} fieldNames={names} /></section>}
      {h.waters.length > 0 && (
        <section className="grid gap-2" aria-labelledby="turns"><h2 id="turns">Next water turns</h2>
          <ul className="grid gap-1">{h.waters.map((w) => <li key={w.id}><Link href="/hay/water" className="inline-flex min-h-12 items-center underline long-text">{w.name}: {dueWords(w.next_turn_on ?? h.today, h.today)}</Link></li>)}</ul>
        </section>
      )}
      <section className="grid gap-1" aria-labelledby="onhand"><h2 id="onhand">Hay on hand</h2>
        <p>{hay.lots === 0 ? "None written down." : `${hay.tons.toLocaleString("en-US", { maximumFractionDigits: 1 })} tons in ${hay.lots === 1 ? "1 lot" : `${hay.lots} lots`}${hay.unknown ? `, and ${hay.unknown} with no weight yet` : ""}.`}</p>
        <Link href="/hay/stock" className="inline-flex min-h-12 items-center font-semibold underline">Open the hay list</Link>
      </section>
    </div>
  );
}
export const HomePage = () => <AppSwitch on="app_hayfield" name="HayField">{Body}</AppSwitch>;
