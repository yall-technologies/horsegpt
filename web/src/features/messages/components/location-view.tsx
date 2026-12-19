import { mapHref, type SharedLocation } from "../domain/location";
import { locationStopAction } from "../actions/location-stop-action";
import { locationPingAction } from "../actions/location-ping-action";
import { SpotSender } from "./spot-sender";

const hhmm = (iso: string) => new Date(iso).toLocaleTimeString("en-US", { hour: "numeric", minute: "2-digit" });

// A shared pin or live location inside a bubble (BarnLine M19). My own live share keeps sending while this is open.
export function LocationView({ threadId, l }: { threadId: string; l: SharedLocation }) {
  const ended = l.kind === "live" && !l.live;
  return (
    <div className="grid gap-1 rounded-[12px] border border-line bg-card px-3 py-2">
      <span className="font-semibold">{l.label ?? (l.kind === "live" ? "Live location" : "Location")}</span>
      {ended ? <span className="text-[14px] text-muted">Live location ended</span>
        : l.lat !== null && l.lng !== null && (
          <a href={mapHref(l.lat, l.lng)} target="_blank" rel="noopener noreferrer" className="inline-flex min-h-11 items-center font-semibold">Open in maps</a>
        )}
      {l.live && l.expires_at && <span className="text-[14px] text-muted">Live until {hhmm(l.expires_at)} · updated {hhmm(l.updated_at)}</span>}
      {l.live && l.mine && (
        <>
          <SpotSender id={l.message_id} send={locationPingAction} />
          <form action={locationStopAction}>
            <input type="hidden" name="message" value={l.message_id} /><input type="hidden" name="thread" value={threadId} />
            <button type="submit" className="btn btn-secondary min-h-11">Stop sharing now</button>
          </form>
        </>
      )}
    </div>
  );
}
