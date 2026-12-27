import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { BackLink } from "@/components/entities/bits";
import { facts } from "@core/forms/show";
import { LandMap, type LandPhoto } from "@core/map/land-map";
import { acresWords, cornersOf } from "@core/map/shape";
import { AppSwitch } from "@core/ui/app-switch";
import { MoreBox } from "@core/ui/more-box";
import { PageHeader } from "@core/ui/page-header";
import { SureForm } from "@core/ui/sure-form";
import { removeAcreRow } from "../actions/remove";
import { LAND_USE, PHOTO_CORNERS, wordOf } from "../config/limits";
import { loadParcel, type OneParcel } from "../services/load-parcel";
import { DatesPart } from "./dates-part";
import { LeasesPart } from "./leases-part";
import { ParcelFacts } from "./parcel-facts";
import { ParcelForm } from "./parcel-form";
import { PhotosPart } from "./photos-part";
import { ValuesPart } from "./values-part";

export const parcelMetadata: Metadata = { title: "Land" };
type Props = { params: Promise<{ id: string }> };

/** Photos with four saved corners, oldest first so the newest one lies on top. */
const laidOut = (d: OneParcel): LandPhoto[] => d.photos.flatMap((x) => {
  const corners = cornersOf({ corners: x.corners });
  return x.url && corners.length === PHOTO_CORNERS ? [{ id: x.id, url: x.url, corners: corners as LandPhoto["corners"] }] : [];
}).reverse();

async function Body({ id }: { id: string }) {
  const d = await loadParcel(id);
  if (!d) notFound();
  const { p } = d, corners = cornersOf(p.map_json), photos = laidOut(d);
  return (
    <div className="mx-auto grid max-w-3xl grid-cols-[minmax(0,1fr)] gap-6">
      <BackLink href="/acres">Land</BackLink>
      <PageHeader title={p.parcel_label} sub={facts(wordOf(LAND_USE, p.land_use), p.acres !== null && acresWords(Number(p.acres)), p.status !== "active" && "From before")} />
      {d.failed && <p role="alert" className="error-box">Part of this page didn&apos;t load. Reload to try again.</p>}
      {(corners.length > 0 || photos.length > 0) && <LandMap label={`Map of ${p.parcel_label}`} shapes={corners.length ? [{ id: p.id, label: p.parcel_label, corners }] : []} photos={photos} />}
      <ParcelFacts d={d} />
      <LeasesPart d={d} />
      <DatesPart d={d} />
      <ValuesPart d={d} />
      <PhotosPart d={d} />
      {d.fields.length > 0 && <section className="grid gap-1" aria-labelledby="fields-title"><h2 id="fields-title">Fields on it</h2>
        <ul className="grid gap-1">{d.fields.map((f) => <li key={f.id}><Link href={`/hay/fields/${f.id}`} className="inline-flex min-h-12 items-center underline long-text">{f.name}</Link></li>)}</ul></section>}
      {d.mayEdit ? <MoreBox title="Change this land">
        <div className="grid gap-4"><ParcelForm p={p} />
          <SureForm action={removeAcreRow} hidden={{ id: p.id, what: "parcel" }} label="Delete this land and everything saved with it" sure="Tap again to delete it all" /></div>
      </MoreBox> : <p className="text-muted">You can look at this land but not change it. The person who runs the farm decides that.</p>}
    </div>
  );
}
export async function ParcelPage({ params }: Props) {
  const { id } = await params;
  return <AppSwitch on="app_acrebook" name="AcreBook">{() => <Body id={id} />}</AppSwitch>;
}
