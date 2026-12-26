"use client";
import { useState } from "react";
import { TextInput } from "@/components/care/fields";
import { Badge } from "@core/ui";
import { tickTurnout } from "../actions/tick-turnout";
import { RunButton } from "./tap-button";

export type TurnoutState = "waiting" | "out" | "in" | "kept";

/** One turnout group today: send them out, bring them in, or keep them in and say why. */
export function TurnoutButtons({ barn, group, name, state, kept }: { barn: string; group: string; name: string; state: TurnoutState; kept: string | null }) {
  const [keeping, setKeeping] = useState(false);
  const [why, setWhy] = useState("");
  return (
    <div className="flex flex-wrap items-center gap-2">
      {state === "waiting" && <RunButton label="They're out" variant="primary" icon="check" aria={`${name}: they're out`} go={() => tickTurnout(barn, group, "out")} />}
      {state === "waiting" && !keeping && <RunButton label="Keep them in" aria={`${name}: keep them in`} go={async () => { setKeeping(true); return { ok: true, message: "Say why, so the next person knows." }; }} />}
      {state === "waiting" && keeping && (
        <>
          <TextInput aria-label={`Why ${name} stays in`} placeholder="Mud, vet visit, storm" maxLength={200} value={why} onChange={(e) => setWhy(e.target.value)} className="min-w-0 flex-1 basis-52" />
          <RunButton label="Keep them in today" go={() => tickTurnout(barn, group, "kept", why)} />
        </>
      )}
      {state === "out" && <><Badge tone="teal">Out now</Badge><RunButton label="They're in" variant="primary" icon="check" aria={`${name}: they're in`} go={() => tickTurnout(barn, group, "in")} /></>}
      {state === "in" && <Badge tone="ok">Back in</Badge>}
      {state === "kept" && <Badge tone="warn">{kept || "Kept in"}</Badge>}
      {state !== "waiting" && <RunButton label="Undo" variant="ghost" aria={`${name}: undo`} go={() => tickTurnout(barn, group, "undo")} />}
    </div>
  );
}
