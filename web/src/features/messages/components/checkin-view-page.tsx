import Link from "next/link";
import type { Metadata } from "next";
import { EmptyState, Icon } from "@core/ui";
import { getTz } from "@core/config/tz";
import { isUuid } from "../domain/is-uuid";
import { mapHref } from "../domain/location";
import { checkins } from "../services/checkins";
import { checkinCloseAction } from "../actions/checkin-close-action";
import { checkinPingAction } from "../actions/checkin-ping-action";
import { SpotSender } from "./spot-sender";

export const checkinViewMetadata: Metadata = { title: "Check In" };

// /messages/checkin/[id]: mine (I'm OK, Cancel, keeps sending my spot while open) or, for the contact, the alert with
// the last known spot.
export async function CheckinViewPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const [r, tz] = await Promise.all([isUuid(id) ? checkins(id) : null, getTz()]);
  const c = r?.rows[0];
  const when = (iso: string) => new Date(iso).toLocaleString("en-US", { timeZone: tz, dateStyle: "medium", timeStyle: "short" });
  const back = <Link href="/messages/checkin" className="inline-flex min-h-12 items-center gap-1 font-semibold"><Icon name="chevronLeft" size={18} />Check In</Link>;
  if (!c) return <div className="mx-auto max-w-[760px]">{back}<EmptyState icon="shield" title="This Check In isn't here" body="Only the member and the contact they picked can see it." /></div>;
  const running = c.status === "active" || c.status === "alerted";
  return (
    <div className="mx-auto grid max-w-[760px] gap-3">
      <div>{back}</div>
      <h1 className="text-[24px]">{c.mine ? "Your Check In" : `${c.member_name}'s Check In`}</h1>
      <p className="text-[16.5px]">
        {c.status === "alerted" ? (c.mine ? "You missed it. Your contact was alerted." : `${c.member_name} didn't check in.`)
          : c.status === "active" ? `Due ${when(c.due_at)}` : c.status === "ok" ? "Checked in OK." : "Cancelled."}
        {c.destination ? ` Going to ${c.destination}.` : ""}
      </p>
      {c.last_lat !== null && c.last_lng !== null && (
        <a href={mapHref(c.last_lat, c.last_lng)} target="_blank" rel="noopener noreferrer" className="btn btn-secondary min-h-12 justify-self-start">
          Last known spot{c.last_at ? ` (${when(c.last_at)})` : ""}
        </a>
      )}
      {c.mine && running && (
        <>
          <SpotSender id={c.id} send={checkinPingAction} />
          <div className="flex flex-wrap gap-2">
            <form action={checkinCloseAction}><input type="hidden" name="id" value={c.id} /><input type="hidden" name="ok" value="1" />
              <button type="submit" className="btn btn-primary min-h-14 text-[18px]">I&rsquo;m OK</button></form>
            <form action={checkinCloseAction}><input type="hidden" name="id" value={c.id} /><input type="hidden" name="ok" value="0" />
              <button type="submit" className="btn btn-ghost min-h-14">Cancel</button></form>
          </div>
        </>
      )}
    </div>
  );
}
