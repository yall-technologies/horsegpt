import Link from "next/link";
import type { Metadata } from "next";
import { ButtonLink, EmptyState, PageHeader } from "@core/ui";
import { socialLimits } from "../../config/limits";
import { socialSwitch } from "../../config/switches";
import { timeAgo } from "../../domain/social-core";
import { LoadFailed } from "../../posts/states";
import { AlertBanner } from "../alert-banner";
import { SpotForm } from "../local-forms";
import { localCheckins, mySpot } from "../local-data";
import { SocialMap, type MapPoint } from "../social-map";

export const localMetadata: Metadata = { title: "Local" };

// W36: what's happening near me: alerts, check-ins around my spot (or my state), and a map.
export async function LocalScreen() {
  const [on, mapOn, L] = await Promise.all([socialSwitch("social_local"), socialSwitch("social_map"), socialLimits()]);
  if (!on) return <EmptyState icon="search" title="Local is switched off" body="Your feed still works." action={{ label: "Back to the feed", href: "/feed" }} />;
  const [spot, near] = await Promise.all([mySpot(), localCheckins(L.social_feed_page_size)]);
  const now = new Date();
  const points: MapPoint[] = near.rows.flatMap((c) => (c.lat != null && c.lng != null ? [{ lat: c.lat, lng: c.lng, label: `${c.name} at ${c.place_name}`, kind: "checkin" as const, ...(c.handle ? { href: `/members/${c.handle}` } : {}) }] : []));
  return (
    <div className="mx-auto grid max-w-[680px] gap-4">
      <PageHeader title="Local" sub={spot.lat != null ? "Around your spot." : spot.state ? `In ${spot.state}. Set a spot to see what's close by.` : "Set a spot to see what's close by."}
        action={<ButtonLink href="/checkin/new" variant="primary" icon="plus">Check in</ButtonLink>} />
      <SpotForm has={spot.lat != null} />
      <AlertBanner />
      {mapOn && points.length > 0 && <SocialMap points={points} center={spot.lat != null && spot.lng != null ? { lat: spot.lat, lng: spot.lng } : null} label="Map of check-ins near you" />}
      <h2>Check-ins near you</h2>
      {near.state === "error" ? <LoadFailed what="check-ins" href="/local" /> : near.rows.length === 0 ? <p className="text-muted">No check-ins near you yet.</p> : (
        <ul className="grid gap-2">
          {near.rows.map((c) => (
            <li key={c.id} className="grid gap-0.5 rounded-[14px] border border-line bg-card p-3.5">
              <p>{c.handle ? <Link href={`/members/${c.handle}`} className="font-semibold">{c.name}</Link> : <strong>{c.name}</strong>} at <strong>{c.place_name}</strong></p>
              <p className="text-[14.5px] text-muted">{timeAgo(c.created_at, now)}{c.miles != null ? ` · ${Math.round(c.miles)} mi away` : ""}</p>
              {c.note && <p className="long-text">{c.note}</p>}
            </li>
          ))}
        </ul>
      )}
      <Link href="/footsteps" className="font-semibold underline">Your Footsteps</Link>
    </div>
  );
}
