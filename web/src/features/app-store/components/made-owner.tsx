"use client";
import { useRouter } from "next/navigation";
import { Button, ButtonLink } from "@core/ui/button";
import { manageMadeApp } from "../actions/made-manage";
import { sendMadeApp } from "../actions/made-send";
import type { MadeApp, ManageStep } from "../domain/made-app";
import { madeState } from "../domain/made-words";
import { SureButton } from "./sure-button";
import { useAppCall } from "./use-app-call";

/** The maker's own controls: change it, share it, pause it, go back a version or delete it. */
export function MadeOwner({ app, checked }: { app: MadeApp; checked: boolean }) {
  const router = useRouter();
  const { error, busy, run } = useAppCall();
  const waiting = app.open_version?.state === "in_review";
  const step = (what: ManageStep) => run(() => manageMadeApp(app.id, what), () => { if (what === "delete") router.push("/apps/made"); else router.refresh(); });
  const send = (on: boolean) => run(() => sendMadeApp(app.id, on), () => router.refresh());
  return (
    <section aria-labelledby="owner-h" className="grid gap-3 rounded-[16px] border border-line bg-side p-4">
      <h2 id="owner-h">Your app</h2>
      <p><span className="text-muted">Now:</span> <span className="font-semibold">{madeState({ state: app.state, open_state: app.open_version?.state ?? null }).words}</span></p>
      {app.open_version?.state === "sent_back" && app.open_version.note && <p className="notice long-text"><span className="font-semibold">What to change:</span> <span>{app.open_version.note}</span></p>}
      {app.state === "paused" && <p className="notice">{waiting ? "Staff paused it. It opens again when they pass your change." : "Staff paused it, so other members can’t use it. Change it and share it again."}</p>}
      {app.open_version && !waiting && <p className="text-muted">{checked ? "A person checks it before other members see it." : "Other members see it as soon as you share it."}</p>}
      {error && <p role="alert" className="error-box">{error}</p>}
      <div className="flex flex-wrap gap-2">
        {waiting ? <Button size="sm" disabled={busy} onClick={() => send(false)}>Take it back from checking</Button> : <ButtonLink href={`/apps/made/${app.id}/edit`} size="sm" icon="pencil">Change it</ButtonLink>}
        {app.open_version && !waiting && <Button size="sm" variant="primary" disabled={busy} onClick={() => send(true)}>{app.live_version ? "Share the change" : "Share it with everyone"}</Button>}
        {app.state === "live" && <Button size="sm" disabled={busy} onClick={() => step("pause")}>Stop sharing</Button>}
        {app.state === "private" && app.live_version !== null && <Button size="sm" disabled={busy} onClick={() => step("resume")}>Share again</Button>}
        {app.prior_version !== null && app.state !== "paused" && <SureButton label="Go back to the version before" sure="Tap again to go back" variant="secondary" busy={busy} onSure={() => step("go_back")} />}
        <SureButton label="Delete this app" sure="Tap again: it and your entries go" busy={busy} onSure={() => step("delete")} />
      </div>
    </section>
  );
}
