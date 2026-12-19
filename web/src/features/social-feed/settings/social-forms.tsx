"use client";
import { useActionState } from "react";
import { circleHideAction, saveFieldsAction, savePrefsAction, type SettingsState } from "./settings-actions";
import { FIELD_LEVELS, MEMBER_FIELDS, POST_DEFAULTS, type FieldLevel, type PostDefault } from "../config/fields";
import { Button, Icon, buttonClass, cx } from "@core/ui";

function Status({ s }: { s: SettingsState }) {
  return <p role="status" className={cx("text-[14.5px] empty:hidden", s.error ? "text-error" : "font-semibold text-ok")}>{s.error ?? (s.saved ? "Saved." : "")}</p>;
}

// Set once: who sees new posts, and whether following a page shares my contact.
export function PrefsForm({ audience, share }: { audience: PostDefault; share: boolean }) {
  const [s, action, pending] = useActionState<SettingsState, FormData>(savePrefsAction, {});
  return (
    <form action={action} className="grid gap-4">
      <fieldset className="grid gap-2">
        <legend className="mb-1 font-semibold">Who sees my new posts</legend>
        {POST_DEFAULTS.map((p) => (
          <label key={p.value} className="flex min-h-12 items-center gap-3 rounded-[14px] border-[1.5px] border-line bg-card px-4 has-[:checked]:border-ink has-[:checked]:bg-soft">
            <input type="radio" name="post_audience" value={p.value} defaultChecked={audience === p.value} className="size-5 accent-teal" />
            {p.label}
          </label>
        ))}
        <p className="text-[14.5px] text-muted">You can still change it on any one post.</p>
      </fieldset>
      <label className="flex min-h-12 items-start gap-3">
        <input type="checkbox" name="share_on_follow" defaultChecked={share} className="mt-1 size-6 shrink-0 accent-teal" />
        <span><span className="font-semibold">Share my contact when I follow a page</span>
          <span className="block text-[14.5px] text-muted">Your name, phone and email go to the page owner. Change it per page any time.</span></span>
      </label>
      <Button type="submit" variant="primary" disabled={pending} className="justify-self-start">{pending ? "Saving…" : "Save"}</Button>
      <Status s={s} />
    </form>
  );
}

// Every field on my member page, each with its own level.
export function FieldsForm({ levels }: { levels: Record<string, FieldLevel> }) {
  const [s, action, pending] = useActionState<SettingsState, FormData>(saveFieldsAction, {});
  return (
    <form action={action} className="grid gap-3">
      {MEMBER_FIELDS.map((f) => (
        <div key={f.key} className="field">
          <label htmlFor={`field-${f.key}`}>{f.label}</label>
          <select id={`field-${f.key}`} name={f.key} defaultValue={levels[f.key]} className="input">
            {FIELD_LEVELS.map((l) => <option key={l.value} value={l.value}>{l.label}</option>)}
          </select>
        </div>
      ))}
      <Button type="submit" variant="primary" disabled={pending} className="justify-self-start">{pending ? "Saving…" : "Save"}</Button>
      <Status s={s} />
    </form>
  );
}

// SO-16: sits beside Report and Block. The person isn't told; they stop seeing my Followers-only posts.
export function CircleHideButton({ userId, hidden, name }: { userId: string; hidden: boolean; name: string }) {
  const [s, action, pending] = useActionState<SettingsState, FormData>(circleHideAction, {});
  const on = s.saved ? !hidden : hidden;
  return (
    <form action={action} className="grid gap-1">
      <input type="hidden" name="user" value={userId} />
      <input type="hidden" name="on" value={on ? "0" : "1"} />
      <button type="submit" disabled={pending} aria-pressed={on} className={buttonClass("secondary", "sm")}
        aria-label={on ? `${name} is hidden from your circle. Tap to show them again` : `Hide ${name} from your circle`}>
        <Icon name={on ? "eye" : "eyeOff"} size={18} />{on ? "Show in my circle" : "Hide from my circle"}
      </button>
      {s.error && <p role="alert" className="text-[14.5px] text-error">{s.error}</p>}
    </form>
  );
}
