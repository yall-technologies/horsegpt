"use client";
import { useRouter, useSearchParams } from "next/navigation";
import { useState } from "react";
import { Button } from "@/components/ui";

// "Near me": asks the browser for a rough location (rounded to about 1 km, never saved) and sorts by distance.
export function NearMeButton({ basePath = "/directory" }: { basePath?: string } = {}) {
  const router = useRouter();
  const sp = useSearchParams();
  const [msg, setMsg] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const on = sp.has("lat") && sp.has("lng");
  function go() {
    if (on) {
      const p = new URLSearchParams(sp.toString());
      p.delete("lat"); p.delete("lng");
      p.delete("page");
      router.push(`${basePath}${p.size ? `?${p}` : ""}`);
      return;
    }
    if (!("geolocation" in navigator)) { setMsg("This browser can't share a location. Pick your state and town instead."); return; }
    setBusy(true);
    navigator.geolocation.getCurrentPosition((pos) => {
      const p = new URLSearchParams(sp.toString());
      p.set("lat", pos.coords.latitude.toFixed(2));
      p.set("lng", pos.coords.longitude.toFixed(2));
      setBusy(false);
      p.delete("page");
      router.push(`${basePath}?${p}`);
    }, () => {
      setBusy(false);
      setMsg("Location is off for HorseGPT. Pick your state and town instead.");
    }, { maximumAge: 600_000, timeout: 10_000 });
  }
  return (
    <div className="grid gap-1">
      <Button type="button" variant={on ? "secondary" : "ghost"} icon="pin" onClick={go} disabled={busy} aria-pressed={on}>
        {busy ? "Finding you…" : on ? "Near me (on)" : "Near me"}
      </Button>
      {msg && <p role="status" className="text-[14.5px] text-muted">{msg}</p>}
    </div>
  );
}
