import type { Metadata } from "next";
import Link from "next/link";
import { Field as Box, TextInput } from "@/components/care/fields";
import { ActionForm } from "@/components/community/action-form";
import { FarmPick } from "@/components/land/farm-pick";
import { LandMap, type LandPin } from "@core/map/land-map";
import { AppSwitch } from "@core/ui/app-switch";
import { ButtonLink } from "@core/ui/button";
import { EmptyState } from "@core/ui/empty-state";
import { MoreBox } from "@core/ui/more-box";
import { PageHeader } from "@core/ui/page-header";
import { addNote } from "../actions/add-note";
import { FIELD, KIND, kindOf } from "../config/limits";
import { lookOf } from "../domain/device-now";
import { loadHome, type Home } from "../services/load-home";
import type { Device } from "../services/rows";
import { HandledAlerts, OpenAlerts } from "./alert-list";
import { DeviceNow, looksWrong } from "./device-words";

export const homeMetadata: Metadata = { title: "RanchWatch" };

function DeviceList({ devices, h }: { devices: Device[]; h: Home }) {
  return (
    <ul className="grid gap-3 sm:grid-cols-2">
      {devices.map((d) => (
        <li key={d.id} className="grid content-start gap-1 rounded-[14px] border border-line bg-card px-4 py-3">
          <Link href={`/ranch/watch/${d.id}`} className="inline-flex min-h-12 items-center text-[17px] font-semibold underline long-text">{d.name}</Link>
          <p className="text-[15px] text-muted">{KIND[kindOf(d.kind)].label}</p>
          <DeviceNow d={d} now={h.now} tz={h.tz} />
        </li>
      ))}
    </ul>
  );
}
async function Body() {
  const h = await loadHome();
  if (!h) return null;
  const pins = h.devices.flatMap((d): LandPin[] => (d.lat !== null && d.lng !== null
    ? [{ id: d.id, label: d.name, lat: Number(d.lat), lng: Number(d.lng), href: `/ranch/watch/${d.id}`, tone: looksWrong(lookOf(d, h.now)) ? "red" : "teal" }] : []));
  return (
    <div className="mx-auto grid max-w-3xl grid-cols-[minmax(0,1fr)] gap-6">
      <PageHeader title="RanchWatch" sub="Tanks, fences, gates, power and fuel, and one list of what needs a look." action={<ButtonLink href="/ranch/watch/new" variant="primary" icon="plus">Add something to watch</ButtonLink>} />
      {h.failed && <p role="alert" className="error-box">Part of this page didn&apos;t load. Reload to try again.</p>}
      <section className="grid gap-3" aria-labelledby="look"><h2 id="look">Needs a look</h2>
        {h.open.length === 0 ? <p className="text-muted">Nothing needs a look right now.</p> : <OpenAlerts alerts={h.open} people={h.people} me={h.me} tz={h.tz} />}
        <MoreBox title="Add something to check">
          <ActionForm action={addNote} submit="Put it on the list" className="gap-4">
            <Box label="What needs a look" htmlFor="note-title"><TextInput id="note-title" name="title" required maxLength={FIELD.title} placeholder="Fence down by the creek" /></Box>
            <FarmPick id="note-farm" />
          </ActionForm>
        </MoreBox>
      </section>
      <section className="grid gap-3" aria-labelledby="devices"><h2 id="devices">What you watch</h2>
        {pins.length > 0 && <LandMap label="Map of what you watch" shapes={[]} pins={pins} />}
        {h.devices.length === 0 ? <EmptyState icon="eye" title="Nothing to watch yet" body="Add a water tank, a fence or a gate. Type what it reads when you check it, and you'll be told when it's low." action={{ label: "Add your first one", href: "/ranch/watch/new" }} /> : <DeviceList devices={h.devices} h={h} />}
        <Link href="/connect/cameras" className="inline-flex min-h-12 items-center justify-self-start font-semibold underline">Open your cameras</Link>
      </section>
      {h.handled.length > 0 && <MoreBox title="Handled lately" count={h.handled.length}><HandledAlerts alerts={h.handled} me={h.me} tz={h.tz} /></MoreBox>}
      {h.retired.length > 0 && <MoreBox title="Not watched any more" count={h.retired.length}><DeviceList devices={h.retired} h={h} /></MoreBox>}
    </div>
  );
}
export const HomePage = () => <AppSwitch on="app_ranchwatch" name="RanchWatch">{Body}</AppSwitch>;
