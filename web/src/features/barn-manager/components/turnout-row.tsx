"use client";
import { useState } from "react";
import { TextInput } from "@/components/care/fields";
import { Badge } from "@core/ui";
import { sendOrKeep } from "@features/barn-manager/offline/hooks/send-or-keep";
import { useOldPage } from "@features/barn-manager/offline/hooks/use-kept";
import { tickTurnout } from "../actions/tick-turnout";
import { RunButton } from "./tap-button";

export type TurnoutState = "waiting" | "out" | "in" | "kept";

/** One turnout group today: send them out, bring them in, or keep them in and say why. */
export function TurnoutButtons({ barn, group, name, state: said, kept }: { barn: string; group: string; name: string; state: TurnoutState; kept: string | null }) {
  // A page saved on another day says what happened that day, not what has happened today.
  const state = useOldPage() ? "waiting" : said;
  const [keeping, setKeeping] = useState(false);
  const [why, setWhy] = useState("");
  const mark = (step: Parameters<typeof tickTurnout>[2], because = "") => () => sendOrKeep({ kind: "turnout", target: `turnout:${group}`, label: name, args: { barn, group, step, why: because } }, () => tickTurnout(barn, group, step, because));
  return (
    <div className="flex flex-wrap items-center gap-2">
      {state === "waiting" && <RunButton label="They're out" variant="primary" icon="check" about={name} go={mark("out")} />}
      {state === "waiting" && !keeping && <RunButton label="Keep them in" about={name} go={async () => { setKeeping(true); return { ok: true, message: "Say why, so the next person knows." }; }} />}
      {state === "waiting" && keeping && (
        <>
          <TextInput aria-label={`Why ${name} stays in`} placeholder="Mud, vet visit, storm" maxLength={200} value={why} onChange={(e) => setWhy(e.target.value)} className="min-w-0 flex-1 basis-52" />
          <RunButton label="Keep them in today" go={mark("kept", why)} />
        </>
      )}
      {state === "out" && <><Badge tone="teal">Out now</Badge><RunButton label="They're in" variant="primary" icon="check" about={name} go={mark("in")} /></>}
      {state === "in" && <Badge tone="ok">Back in</Badge>}
      {state === "kept" && <Badge tone="warn">{kept || "Kept in"}</Badge>}
      {state !== "waiting" && <RunButton label="Undo" variant="ghost" about={name} go={mark("undo")} />}
    </div>
  );
}
