"use client";
import { useSyncExternalStore } from "react";
import { when } from "@/lib/events-core";
import { Button } from "@core/ui/button";
import { Icon } from "@core/ui/icons";

const watch = (tell: () => void) => { window.addEventListener("online", tell); window.addEventListener("offline", tell); return () => { window.removeEventListener("online", tell); window.removeEventListener("offline", tell); }; };

/** Says when the packet was last fresh, and whether what's on screen is the saved copy. */
export function PacketTools({ at, tz }: { at: string; tz: string }) {
  const online = useSyncExternalStore(watch, () => navigator.onLine, () => true);
  return (
    <div className="flex flex-wrap items-center gap-3 print:hidden">
      <Button variant="secondary" size="sm" icon="file" onClick={() => window.print()}>Print</Button>
      <p role="status" className="flex items-center gap-2 text-[15px] text-muted"><Icon name={online ? "check" : "alert"} size={16} />{online ? "Kept on this phone. It opens without signal." : "No signal. This is your saved copy."} Updated {when(at, tz)}.</p>
    </div>
  );
}
