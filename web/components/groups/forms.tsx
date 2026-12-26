"use client";
import { PersonPicker } from "@/components/people/person-picker";
import { useActionState, useEffect, useId, useRef, useState } from "react";
import {
  chatSendAction, createGroupAction, inviteAction, inviteOwnersAction, shareRideAction, type FormState,
} from "@/app/(app)/groups/actions";
import { announceAction } from "@/app/(app)/barn-announcements/actions";
import {
  ANNOUNCE_BODY_MAX, ANNOUNCE_TITLE_MAX, AUDIENCES, GROUP_KINDS, GROUP_MESSAGE_MAX, GROUP_NAME_MAX,
  GROUP_POST_MAX, milesFromMeters, minutesText,
} from "@/lib/groups-core";
import { Button, Icon, buttonClass, cx } from "@core/ui";
import { postToGroup } from "@features/social-feed";
import { GroupFields } from "./group-fields";
import { HorseOptions } from "@/components/horses/horse-options";

type Action = (s: FormState, f: FormData) => Promise<FormState>;

// Text box + Send. Keeps the text when sending fails, so trying again is one tap. Ctrl/Cmd+Enter sends.
export function TextSend({ action, hidden, label, placeholder, max, sendLabel, rows = 2, sticky }: {
  action: Action; hidden: Record<string, string>; label: string; placeholder: string; max: number; sendLabel: string;
  rows?: number; sticky?: boolean;
}) {
  const [s, run, pending] = useActionState<FormState, FormData>(action, {});
  const box = useRef<HTMLTextAreaElement>(null);
  const form = useRef<HTMLFormElement>(null);
  const id = useId();
  useEffect(() => {
    if (s.done && box.current) box.current.value = "";
  }, [s]);
  return (
    <form ref={form} action={run} className={cx("grid gap-2", sticky && "sticky bottom-0 -mx-4 border-t border-line bg-main px-4 pb-3 pt-3 md:mx-0 md:rounded-[16px] md:border md:px-3")}>
      {Object.entries(hidden).map(([k, v]) => <input key={k} type="hidden" name={k} value={v} />)}
      <label htmlFor={id} className="sr-only">{label}</label>
      {s.error && <p role="alert" className="error-box">{s.error}</p>}
      {s.done && s.note && <p role="status" className="font-semibold text-ok">{s.note}</p>}
      <div className="flex items-end gap-2">
        <textarea ref={box} id={id} name="body" rows={rows} maxLength={max} required placeholder={placeholder} defaultValue={s.text ?? ""}
          key={s.text ?? "fresh"}
          onKeyDown={(e) => { if (e.key === "Enter" && (e.metaKey || e.ctrlKey)) form.current?.requestSubmit(); }}
          className="input min-h-14 flex-1 resize-y py-3 text-[16.5px]" />
        <button type="submit" disabled={pending} className={buttonClass("primary", "md", "shrink-0")}>
          <Icon name="send" size={20} />{pending ? "Sending…" : sendLabel}
        </button>
      </div>
    </form>
  );
}

export function PostForm({ groupId }: { groupId: string }) {
  return <TextSend action={postToGroup} hidden={{ group: groupId }} label="Write a post for the group"
    placeholder="Share news, a question or a ride" max={GROUP_POST_MAX} sendLabel="Post" rows={3} />;
}

export function ChatForm({ groupId, slug }: { groupId: string; slug: string }) {
  return <TextSend action={chatSendAction} hidden={{ group: groupId, slug }} label="Write a message to the group"
    placeholder="Message the group" max={GROUP_MESSAGE_MAX} sendLabel="Send" sticky />;
}

function Status({ s }: { s: FormState }) {
  if (s.error) return <p role="alert" className="error-box">{s.error}</p>;
  if (s.done && s.note) return <p role="status" className="rounded-[12px] border border-line bg-side px-4 py-3">{s.note}</p>;
  return null;
}

export function InviteForm({ groupId, slug }: { groupId: string; slug: string }) {
  const [s, run, pending] = useActionState<FormState, FormData>(inviteAction, {});
  const id = useId();
  return (
    <form action={run} className="grid gap-2">
      <input type="hidden" name="group" value={groupId} /><input type="hidden" name="slug" value={slug} />
      <div className="field">
        <PersonPicker idPrefix={id} label="Invite someone" fieldName="person_handle" hint="Type a name, then tap the person. Members under 18 can only be invited by someone they follow." />
        <Button type="submit" variant="primary" disabled={pending} className="sm:justify-self-start">{pending ? "Sending…" : "Invite"}</Button>
      </div>
      <Status s={s} />
    </form>
  );
}

export function InviteOwnersForm({ groupId, slug }: { groupId: string; slug: string }) {
  const [s, run, pending] = useActionState<FormState, FormData>(inviteOwnersAction, {});
  return (
    <form action={run} className="grid gap-2">
      <input type="hidden" name="group" value={groupId} /><input type="hidden" name="slug" value={slug} />
      <Button type="submit" icon="invite" disabled={pending} className="justify-self-start">{pending ? "Inviting…" : "Invite the horse's other owners"}</Button>
      <Status s={s} />
    </form>
  );
}

export type RideOption = { id: string; on_date: string; kind: string; minutes: number | null; distance_m: number | null; horse_name: string | null };

// Share one ride (to this group or the feed) or this month's stats card (group only).
export function RideShareForm({ rides, groupId, slug }: { rides: RideOption[]; groupId?: string; slug?: string }) {
  const [s, run, pending] = useActionState<FormState, FormData>(shareRideAction, {});
  const [what, setWhat] = useState(rides.length ? "ride" : "stats");
  const id = useId();
  if (!groupId && !rides.length) return null;
  return (
    <form action={run} className="grid gap-3">
      {groupId && <input type="hidden" name="group" value={groupId} />}
      {slug && <input type="hidden" name="slug" value={slug} />}
      {groupId && (
        <fieldset className="flex flex-wrap gap-2">
          <legend className="sr-only">What to share</legend>
          {[["ride", "One ride"], ["stats", "This month's stats"]].map(([v = "", l]) => (
            <label key={v} className="flex min-h-12 cursor-pointer items-center gap-2 rounded-[12px] border border-line px-3 has-[:checked]:border-ink has-[:checked]:bg-soft">
              <input type="radio" name="what" value={v} checked={what === v} onChange={() => setWhat(v)} disabled={v === "ride" && !rides.length}
                className="h-5 w-5 accent-[var(--color-teal)]" />{l}
            </label>
          ))}
        </fieldset>
      )}
      {what === "ride" && (
        <div className="field">
          <label htmlFor={`${id}-ride`}>Ride</label>
          <select id={`${id}-ride`} name="ride" className="input" required>
            {rides.map((r) => (
              <option key={r.id} value={r.id}>
                {[r.on_date, r.horse_name, r.minutes ? minutesText(r.minutes) : null, r.distance_m ? `${milesFromMeters(r.distance_m)} mi` : null].filter(Boolean).join(" · ")}
              </option>
            ))}
          </select>
        </div>
      )}
      <div className="field">
        <label htmlFor={`${id}-note`}>Say something (optional)</label>
        <input id={`${id}-note`} name="note" maxLength={500} className="input" />
      </div>
      <Status s={s} />
      <Button type="submit" variant="primary" icon="share" disabled={pending} className="justify-self-start">
        {pending ? "Sharing…" : groupId ? "Share with the group" : "Share to my feed"}
      </Button>
    </form>
  );
}

export function NewGroupForm({ horses }: { horses: { id: string; name: string }[] }) {
  const [s, run, pending] = useActionState<FormState, FormData>(createGroupAction, {});
  const [kind, setKind] = useState("club");
  const id = useId();
  return (
    <form action={run} className="grid gap-5">
      <div className="field">
        <label htmlFor={`${id}-name`}>Group name</label>
        <input id={`${id}-name`} name="name" required minLength={2} maxLength={GROUP_NAME_MAX} className="input" autoComplete="off" />
      </div>
      <fieldset className="grid gap-2">
        <legend className="mb-1 font-semibold">What kind of group?</legend>
        <div className="grid gap-2 sm:grid-cols-2">
          {GROUP_KINDS.map((k) => (
            <label key={k.value} className="flex min-h-12 cursor-pointer items-center gap-3 rounded-[12px] border border-line px-3 has-[:checked]:border-ink has-[:checked]:bg-soft">
              <input type="radio" name="kind" value={k.value} checked={kind === k.value} onChange={() => setKind(k.value)} className="h-5 w-5 accent-[var(--color-teal)]" />
              {k.label}
            </label>
          ))}
        </div>
      </fieldset>
      {kind === "ownership" && (
        <div className="field">
          <label htmlFor={`${id}-horse`}>Which horse?</label>
          {horses.length ? (
            <select id={`${id}-horse`} name="animal" className="input" required>
              <HorseOptions horses={horses} />
            </select>
          ) : <p className="notice">Add your horse first. Only an owner of the horse can start its owners group.</p>}
          <p className="hint">Owners on file for this horse can be invited in one tap after you start the group.</p>
        </div>
      )}
      <GroupFields start={{ hidden: kind === "ownership" }} />
      {s.error && <p role="alert" className="error-box">{s.error}</p>}
      <Button type="submit" variant="primary" disabled={pending} className="justify-self-start">{pending ? "Starting…" : "Start the group"}</Button>
      <p className="text-[14.5px] text-muted">Groups are started by members 18 or older. You can remove posts, chat messages and members.</p>
    </form>
  );
}

export function AnnounceForm({ barns, barn }: { barns: { barn_id: string; name: string; clients: number; staff: number }[]; barn: string }) {
  const [s, run, pending] = useActionState<FormState, FormData>(announceAction, {});
  const form = useRef<HTMLFormElement>(null);
  const id = useId();
  useEffect(() => {
    if (s.done) form.current?.reset();
  }, [s]);
  return (
    <form ref={form} action={run} className="grid gap-4">
      {barns.length > 1 ? (
        <div className="field">
          <label htmlFor={`${id}-barn`}>Barn</label>
          <select id={`${id}-barn`} name="barn" defaultValue={barn} className="input">
            {barns.map((b) => <option key={b.barn_id} value={b.barn_id}>{b.name}</option>)}
          </select>
        </div>
      ) : <input type="hidden" name="barn" value={barns[0]?.barn_id ?? ""} />}
      <fieldset className="grid gap-2">
        <legend className="mb-1 font-semibold">Who is it for?</legend>
        <div className="flex flex-wrap gap-2">
          {AUDIENCES.map((a) => (
            <label key={a.value} className="flex min-h-12 cursor-pointer items-center gap-2 rounded-[12px] border border-line px-3 has-[:checked]:border-ink has-[:checked]:bg-soft">
              <input type="radio" name="audience" value={a.value} defaultChecked={a.value === "everyone"} className="h-5 w-5 accent-[var(--color-teal)]" />{a.label}
            </label>
          ))}
        </div>
      </fieldset>
      <div className="field">
        <label htmlFor={`${id}-title`}>Title</label>
        <input id={`${id}-title`} name="title" required maxLength={ANNOUNCE_TITLE_MAX} className="input" placeholder="Farrier on Tuesday" />
      </div>
      <div className="field">
        <label htmlFor={`${id}-body`}>Message</label>
        <textarea id={`${id}-body`} name="body" required rows={4} maxLength={ANNOUNCE_BODY_MAX} defaultValue={s.text ?? ""} key={s.text ?? "fresh"}
          className="input resize-y py-3" />
      </div>
      <Status s={s} />
      <Button type="submit" variant="primary" icon="send" disabled={pending} className="justify-self-start">{pending ? "Sending…" : "Send announcement"}</Button>
    </form>
  );
}
