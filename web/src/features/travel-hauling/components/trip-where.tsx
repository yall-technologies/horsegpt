"use client";
import { useState } from "react";
import { Button } from "@core/ui";

const PLACES = 5, TIMEOUT_MS = 20_000, MAX_AGE_MS = 30_000;
type Where = { t: "idle" } | { t: "busy" } | { t: "ok"; lat: string; lng: string } | { t: "error"; msg: string };

// Reads the phone's GPS only when tapped, and puts it in the check-in form's hidden fields.
export function TripWhere() {
  const [at, setAt] = useState<Where>({ t: "idle" });
  const find = () => {
    if (!navigator.geolocation) { setAt({ t: "error", msg: "This phone or browser can't share location. Put the road and the nearest mile marker or exit in your note." }); return; }
    setAt({ t: "busy" });
    navigator.geolocation.getCurrentPosition(
      (p) => setAt({ t: "ok", lat: p.coords.latitude.toFixed(PLACES), lng: p.coords.longitude.toFixed(PLACES) }),
      (e) => setAt({ t: "error", msg: e.code === 1
        ? "Location is turned off for this site. Turn it on in your phone's settings, or put the road and the nearest mile marker or exit in your note."
        : "Couldn't find your location. Step out from under cover if it's safe, and try again." }),
      { enableHighAccuracy: true, timeout: TIMEOUT_MS, maximumAge: MAX_AGE_MS },
    );
  };
  return (
    <div className="grid gap-2">
      {at.t === "ok" && <><input type="hidden" name="lat" value={at.lat} /><input type="hidden" name="lng" value={at.lng} /></>}
      <div className="flex flex-wrap gap-2">
        <Button size="sm" icon="pin" onClick={find} disabled={at.t === "busy"}>{at.t === "busy" ? "Finding you…" : "Add where I am"}</Button>
        {at.t === "ok" && <Button size="sm" variant="ghost" onClick={() => setAt({ t: "idle" })}>Leave my place off</Button>}
      </div>
      <div role="status" aria-live="polite">
        {at.t === "ok" && <p>Your place is added. It goes with your next check-in.</p>}
        {at.t === "error" && <p className="error-box">{at.msg}</p>}
      </div>
    </div>
  );
}
