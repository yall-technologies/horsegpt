import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { BackLink } from "@/components/entities/bits";
import { LandMap } from "@core/map/land-map";
import { AppSwitch } from "@core/ui/app-switch";
import { MoreBox } from "@core/ui/more-box";
import { PageHeader } from "@core/ui/page-header";
import { SureForm } from "@core/ui/sure-form";
import { removeRanchRow } from "../actions/remove";
import { KIND, kindOf } from "../config/limits";
import { amount } from "../domain/words";
import { loadDevice, type OneDevice } from "../services/load-device";
import { HandledAlerts, OpenAlerts } from "./alert-list";
import { DeviceForm } from "./device-form";
import { DeviceNow, stateWord } from "./device-words";
import { GadgetPart } from "./gadget-part";
import { ReadingsPart } from "./readings-part";

export const deviceMetadata: Metadata = { title: "RanchWatch" };
type Props = { params: Promise<{ id: string }> };

const Fact = ({ label, children }: { label: string; children: React.ReactNode }) => <div className="flex flex-wrap gap-x-2"><dt className="text-muted">{label}</dt><dd className="font-semibold long-text">{children}</dd></div>;
function Facts({ d, choices }: Pick<OneDevice, "d" | "choices">) {
  const land = choices.land.find((x) => x.id === d.parcel_id), camera = choices.cameras.find((x) => x.id === d.camera_id);
  return (
    <dl className="grid gap-1">
      {d.holds !== null && <Fact label="It holds">{amount(d.holds, d.unit)}</Fact>}
      {d.low_at !== null && <Fact label="Low at">{amount(d.low_at, d.unit)}</Fact>}
      {d.high_at !== null && <Fact label="High at">{amount(d.high_at, d.unit)}</Fact>}
      {d.state_wanted && <Fact label="Should be">{stateWord(d.state_wanted, d.kind)}</Fact>}
      {d.quiet_hours !== null && <Fact label="Hours before it counts as quiet">{d.quiet_hours}</Fact>}
      {d.supplier && <Fact label="Filled or fixed by">{d.supplier}</Fact>}
      {d.supplier_phone && <Fact label="Phone"><a href={`tel:${d.supplier_phone.replace(/[^\d+]/g, "")}`} className="underline">{d.supplier_phone}</a></Fact>}
      {land && <Fact label="On land"><Link href={`/acres/${land.id}`} className="underline">{land.name}</Link></Fact>}
      {camera && <Fact label="Camera"><Link href={`/connect/cameras/${camera.id}`} className="underline">{camera.name}</Link></Fact>}
      {d.notes && <Fact label="Notes">{d.notes}</Fact>}
    </dl>
  );
}
async function Body({ id }: { id: string }) {
  const one = await loadDevice(id);
  if (!one) notFound();
  const { d, tz } = one;
  return (
    <div className="mx-auto grid max-w-3xl grid-cols-[minmax(0,1fr)] gap-6">
      <BackLink href="/ranch/watch">RanchWatch</BackLink>
      <PageHeader title={d.name} sub={d.status === "active" ? KIND[kindOf(d.kind)].label : "Not watched any more"} />
      {one.failed && <p role="alert" className="error-box">Part of this page didn&apos;t load. Reload to try again.</p>}
      <DeviceNow d={d} now={one.now} tz={tz} />
      {one.open.length > 0 && <section className="grid gap-3" aria-labelledby="look"><h2 id="look">Needs a look</h2><OpenAlerts alerts={one.open} people={one.people} me={one.me} tz={tz} linked={false} /></section>}
      <ReadingsPart one={one} />
      <section className="grid gap-3" aria-labelledby="about"><h2 id="about">About it</h2><Facts d={d} choices={one.choices} />
        {d.lat !== null && d.lng !== null && <LandMap label={`Map of ${d.name}`} shapes={[]} pins={[{ id: d.id, label: d.name, lat: Number(d.lat), lng: Number(d.lng) }]} />}</section>
      {one.handled.length > 0 && <MoreBox title="Handled before" count={one.handled.length}><HandledAlerts alerts={one.handled} me={one.me} tz={tz} /></MoreBox>}
      {one.runs && <GadgetPart one={one} />}
      {one.mayEdit ? <MoreBox title="Change it">
        <div className="grid gap-4"><DeviceForm kind={kindOf(d.kind)} d={d} choices={one.choices} />
          <SureForm action={removeRanchRow} hidden={{ id: d.id, what: "device" }} label="Delete it and all its readings" sure="Tap again to delete it all" /></div>
      </MoreBox> : <p className="text-muted">You can add readings here, but the person who runs the farm sets it up.</p>}
    </div>
  );
}
export async function DevicePage({ params }: Props) {
  const { id } = await params;
  return <AppSwitch on="app_ranchwatch" name="RanchWatch">{() => <Body id={id} />}</AppSwitch>;
}
