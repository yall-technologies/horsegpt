import Link from "next/link";
import type { Metadata } from "next";
import { Icon, PageHeader } from "@core/ui";
import { socialSwitch } from "../../config/switches";
import { LoadFailed } from "../../posts/states";
import { myFootsteps } from "../local-data";
import { SocialMap, type MapPoint } from "../social-map";

export const footstepsMetadata: Metadata = { title: "Footsteps" };

// W36: every place I've checked in, how often, and when last. Only I see this page.
export async function FootstepsScreen() {
  const [steps, mapOn] = await Promise.all([myFootsteps(), socialSwitch("social_map")]);
  const points: MapPoint[] = steps.rows.flatMap((s) => (s.lat != null && s.lng != null ? [{ lat: s.lat, lng: s.lng, label: `${s.place_name} (${s.visits})`, kind: "place" as const }] : []));
  return (
    <div className="mx-auto grid max-w-[680px] gap-4">
      <Link href="/local" className="inline-flex min-h-12 items-center gap-1 font-semibold"><Icon name="chevronLeft" size={18} />Local</Link>
      <PageHeader title="Footsteps" sub="Places you've checked in. Only you see this page." />
      {mapOn && points.length > 0 && <SocialMap points={points} label="Map of your check-ins" />}
      {steps.state === "error" ? <LoadFailed what="your Footsteps" href="/footsteps" /> : steps.rows.length === 0 ? <p className="text-muted">No check-ins yet.</p> : (
        <ul className="grid gap-2">
          {steps.rows.map((s) => (
            <li key={`${s.place_kind}-${s.place_id ?? s.place_name}`} className="flex justify-between gap-2 rounded-[14px] border border-line bg-card px-3.5 py-3">
              <span className="font-semibold">{s.place_name}{s.state ? `, ${s.state}` : ""}</span>
              <span className="text-muted">{s.visits === 1 ? "1 visit" : `${s.visits} visits`} · {new Date(s.last_at).toLocaleDateString()}</span>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
