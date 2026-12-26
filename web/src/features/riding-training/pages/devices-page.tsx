import type { Metadata } from "next";
import { getTz } from "@core/config/tz";
import { Card } from "@core/ui/card";
import { EmptyState } from "@core/ui/empty-state";
import { ErrorState } from "@core/ui/error-state";
import { PageHeader } from "@core/ui/page-header";
import { callName, listHorses } from "@/lib/data/care";
import { DeviceRow, type DeviceView } from "../components/devices/device-row";
import { StrapPanel } from "../components/devices/strap-panel";
import { TagForm } from "../components/devices/tag-form";
import { listDevices, type RideDevice } from "../data/devices";
import { loadRideRules } from "../data/load-rules";

export const devicesMetadata: Metadata = { title: "Straps and tags" };

export async function DevicesPage() {
  const header = <PageHeader title="Straps and tags" sub="Heart-rate straps, and tags that show which horse is which." />;
  const { on } = await loadRideRules();
  if (!on.sensors) return <>{header}<EmptyState title="This is switched off right now" body="Straps and tags aren't available at the moment." /></>;
  const [devices, horses, tz] = await Promise.all([listDevices(), listHorses(), getTz()]);
  const options = horses.rows.map((h) => ({ id: h.id, name: callName(h) }));
  const when = (at: string) => new Date(at).toLocaleString("en-US", { timeZone: tz, month: "short", day: "numeric", hour: "numeric", minute: "2-digit" });
  const view = (d: RideDevice): DeviceView => ({ id: d.id, kind: d.kind, label: d.label, horseId: d.animal_id, seen: d.last_seen_at ? when(d.last_seen_at) : null, lat: d.last_lat, lng: d.last_lng });
  const group = (kind: RideDevice["kind"], empty: string) => {
    const list = devices.rows.filter((d) => d.kind === kind);
    if (devices.failed) return <ErrorState title="Your list didn't load." body="Reload the page to try again." />;
    if (list.length === 0) return <p className="text-muted">{empty}</p>;
    return <ul className="grid gap-3">{list.map((d) => <li key={d.id}><DeviceRow d={view(d)} horses={options} /></li>)}</ul>;
  };
  return (
    <>
      {header}
      <div className="grid gap-6 lg:grid-cols-2">
        <section aria-labelledby="straps-h" className="grid content-start gap-3">
          <h2 id="straps-h">Heart-rate straps</h2>
          <StrapPanel horses={options} saved={devices.rows.filter((d) => d.kind === "strap").map((d) => ({ ref: d.device_ref, label: d.label }))} />
          {group("strap", "No straps saved yet. A chest strap that speaks Bluetooth heart rate will work.")}
        </section>
        <section aria-labelledby="tags-h" className="grid content-start gap-3">
          <h2 id="tags-h">Horse tags</h2>
          <p className="text-[15px] text-muted">A web app can&rsquo;t listen for tags in the background. When you see a tagged horse, tap &ldquo;I see it now&rdquo; and your phone notes the time and place.</p>
          {group("tag", "No tags yet. Add the tag on a halter or saddle and say which horse it goes with.")}
          <Card><h3 className="mb-3">Add a tag</h3><TagForm horses={options} /></Card>
        </section>
      </div>
    </>
  );
}
