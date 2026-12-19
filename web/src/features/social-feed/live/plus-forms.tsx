"use client";
import { useActionState, type ReactNode } from "react";
import { buttonClass } from "@core/ui";
import { CAP_LINE, CAP_LONG, CAP_NAME, CAP_REF } from "../config/caps";
import { livePlusAction, type PlusState } from "./plus-actions";

// Forms for co-hosts, Q and A, clips, audio rooms and watch together (W41). Each says what happened.
function Said({ s }: { s: PlusState }) {
  return s.error ? <p role="alert" className="basis-full text-[14.5px] text-error">{s.error}</p> : s.done ? <p role="status" className="basis-full text-[14.5px]">{s.done}</p> : null;
}
export function PlusForm({ what, hidden, children, className }: { what: string; hidden?: Record<string, string>; children: (pending: boolean) => ReactNode; className?: string }) {
  const [s, run, pending] = useActionState<PlusState, FormData>(livePlusAction, {});
  return (
    <form action={run} className={className ?? "flex flex-wrap items-center gap-2"}>
      <input type="hidden" name="do" value={what} />
      {Object.entries(hidden ?? {}).map(([k, v]) => <input key={k} type="hidden" name={k} value={v} />)}
      {children(pending)}
      <Said s={s} />
    </form>
  );
}
export function Tap({ what, hidden, label, primary }: { what: string; hidden: Record<string, string>; label: string; primary?: boolean }) {
  return <PlusForm what={what} hidden={hidden}>{(p) => <button type="submit" disabled={p} className={buttonClass(primary ? "primary" : "ghost", "sm", "rounded-full")}>{label}</button>}</PlusForm>;
}
function Line({ what, hidden, name, label, button, max, type }: { what: string; hidden?: Record<string, string>; name: string; label: string; button: string; max: number; type?: string }) {
  return (
    <PlusForm what={what} hidden={hidden}>
      {(p) => (<>
        <label className="grow"><span className="sr-only">{label}</span><input name={name} type={type} required={type !== "url"} maxLength={max} placeholder={label} className="input min-h-12 w-full" /></label>
        <button type="submit" disabled={p} className={buttonClass("secondary", "md")}>{button}</button>
      </>)}
    </PlusForm>
  );
}

export const AskForm = ({ stream }: { stream: string }) => <Line what="ask" hidden={{ stream }} name="body" label="Ask the host a question" button="Ask" max={CAP_LINE} />;
export const SayForm = ({ party }: { party: string }) => <Line what="say" hidden={{ party }} name="body" label="Say something" button="Send" max={CAP_LINE} />;
export const ReplayForm = ({ stream }: { stream: string }) => <Line what="replay" hidden={{ stream }} name="replay_url" type="url" label="Replay address (https://)" button="Save replay" max={CAP_LONG} />;

export function InviteForm({ stream }: { stream: string }) {
  return (
    <PlusForm what="invite" hidden={{ stream }}>
      {(p) => (<>
        <label className="grow"><span className="sr-only">Member page link</span><input name="who" required maxLength={CAP_REF} placeholder="Paste their member page link" className="input min-h-12 w-full" /></label>
        <select name="role" aria-label="As" className="input min-h-12"><option value="cohost">Co-host</option><option value="guest">Guest</option></select>
        <button type="submit" disabled={p} className={buttonClass("secondary", "md")}>Invite</button>
      </>)}
    </PlusForm>
  );
}

export function ClipForm({ stream }: { stream: string }) {
  return (
    <PlusForm what="clip" hidden={{ stream }}>
      {(p) => (<>
        <input name="title" required maxLength={CAP_NAME} placeholder="Clip name" aria-label="Clip name" className="input min-h-12 grow" />
        <input name="start_s" required inputMode="numeric" placeholder="Start (seconds)" aria-label="Start in seconds" className="input min-h-12 w-36" />
        <input name="end_s" required inputMode="numeric" placeholder="End (seconds)" aria-label="End in seconds" className="input min-h-12 w-36" />
        <button type="submit" disabled={p} className={buttonClass("secondary", "md")}>Save clip</button>
      </>)}
    </PlusForm>
  );
}

export function RoomForm() {
  return (
    <PlusForm what="room" className="grid gap-2 rounded-[14px] border border-line p-3">
      {(p) => (<>
        <label className="grid gap-1 font-semibold">Room name<input name="title" required maxLength={CAP_NAME} className="input min-h-12" /></label>
        <label className="grid gap-1 font-semibold">What it&rsquo;s about (optional)<input name="about" maxLength={CAP_LONG} className="input min-h-12" /></label>
        <button type="submit" disabled={p} className={buttonClass("primary", "md", "justify-self-start")}>Open a room</button>
      </>)}
    </PlusForm>
  );
}

export function PartyForm({ streams }: { streams: { id: string; title: string }[] }) {
  return (
    <PlusForm what="party" className="grid gap-2 rounded-[14px] border border-line p-3">
      {(p) => (<>
        <label className="grid gap-1 font-semibold">Name<input name="title" required maxLength={CAP_NAME} className="input min-h-12" /></label>
        <label className="grid gap-1 font-semibold">Watch
          <select name="stream" required className="input min-h-12">{streams.map((s) => <option key={s.id} value={s.id}>{s.title}</option>)}</select>
        </label>
        <button type="submit" disabled={p || !streams.length} className={buttonClass("primary", "md", "justify-self-start")}>Start watching together</button>
      </>)}
    </PlusForm>
  );
}
