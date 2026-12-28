import { Button } from "@core/ui/button";
import type { useHeartStrap } from "../devices/use-heart-strap";

/** Connects a heart-rate strap for this ride. Hidden where the browser has no Bluetooth. */
export function StrapButton({ strap }: { strap: ReturnType<typeof useHeartStrap> }) {
  if (!strap.supported || strap.state === "on") return null;
  return (
    <div className="grid gap-1">
      <Button icon="heart" disabled={strap.state === "connecting"} onClick={() => void strap.connect()}>{strap.state === "connecting" ? "Connecting…" : "Connect a heart strap"}</Button>
      {strap.state === "lost" && <p role="status" className="text-[15px]">The strap dropped out. Connect it again to keep recording.</p>}
    </div>
  );
}
