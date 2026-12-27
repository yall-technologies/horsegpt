import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { BackLink } from "@/components/entities/bits";
import { facts } from "@core/forms/show";
import { LandMap } from "@core/map/land-map";
import { acresWords, cornersOf } from "@core/map/shape";
import { AppSwitch } from "@core/ui/app-switch";
import { PageHeader } from "@core/ui/page-header";
import { SureForm } from "@core/ui/sure-form";
import { removeHayRow } from "../actions/remove";
import { FIELD_USE } from "../config/limits";
import { loadField } from "../services/load-field";
import { FieldForm } from "./field-form";
import { GrazingPart } from "./grazing-part";
import { JobForm } from "./job-form";
import { JobList } from "./job-list";
import { MoreBox } from "@core/ui/more-box";
import { StateBadges } from "./state-badges";

export const fieldMetadata: Metadata = { title: "Field" };
type Props = { params: Promise<{ id: string }> };

async function Body({ id }: { id: string }) {
  const d = await loadField(id);
  if (!d) notFound();
  const { f, mayEdit, today, jobs, lots, state } = d, corners = cornersOf(f.map_json);
  return (
    <div className="mx-auto grid max-w-3xl grid-cols-[minmax(0,1fr)] gap-6">
      <BackLink href="/hay">Fields</BackLink>
      <PageHeader title={f.name} sub={facts(FIELD_USE[f.field_use as keyof typeof FIELD_USE], f.acres !== null && acresWords(Number(f.acres)), f.crop, f.status === "retired" && "Not in use")} />
      <StateBadges state={state} today={today} />
      {d.failed && <p role="alert" className="error-box">Part of this page didn&apos;t load. Reload to try again.</p>}
      {corners.length > 0 && <LandMap label={`Map of ${f.name}`} shapes={[{ id: f.id, label: f.name, corners }]} />}
      {f.notes && <p className="long-text">{f.notes}</p>}
      <GrazingPart d={d} />
      <section className="grid gap-3" aria-labelledby="jobs-title">
        <h2 id="jobs-title">Work on this field</h2>
        {mayEdit && <MoreBox title="Add a job"><JobForm field={f.id} today={today} /></MoreBox>}
        {jobs.length === 0 ? <p className="text-muted">No jobs yet. Planned ones show in Today.</p> : <JobList jobs={jobs} today={today} mayEdit={() => mayEdit} />}
      </section>
      <section className="grid gap-3" aria-labelledby="hay-title">
        <h2 id="hay-title">Hay from this field</h2>
        {lots.length === 0 ? <p className="text-muted">No hay yet.</p> : <ul className="grid gap-2">{lots.map((l) => <li key={l.id} className="long-text">{l.lot_label}</li>)}</ul>}
        <p><Link href="/hay/stock" className="inline-flex min-h-12 items-center font-semibold underline">Open the hay list</Link></p>
      </section>
      {mayEdit ? <MoreBox title="Change this field">
        <div className="grid gap-4"><FieldForm f={f} restDays={d.rules.restDays} />
          <SureForm action={removeHayRow} hidden={{ id: f.id, what: "field" }} label="Delete this field, its jobs and its grazing" sure="Tap again to delete it all" /></div>
      </MoreBox> : <p className="text-muted">You can look at this field but not change it. The person who runs the farm decides that.</p>}
    </div>
  );
}
export async function FieldPage({ params }: Props) {
  const { id } = await params;
  return <AppSwitch on="app_hayfield" name="HayField">{() => <Body id={id} />}</AppSwitch>;
}
