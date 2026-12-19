"use client";
import { useActionState, useState } from "react";
import { KINDS, KIND_LABEL, type Kind, type Profile } from "@/lib/profiles";
import { US_STATES } from "@core/config/states";
import type { PState } from "@/app/(app)/profiles/actions";

type Props = { action: (s: PState, f: FormData) => Promise<PState>; profile?: Profile; defaultKind?: Kind; submitLabel: string };

export function ProfileForm({ action, profile, defaultKind, submitLabel }: Props) {
  const [s, formAction, pending] = useActionState<PState, FormData>(action, {});
  const [kind, setKind] = useState<Kind>(profile?.kind ?? defaultKind ?? "farm");
  const [minor, setMinor] = useState(profile?.is_minor ?? false);
  const bad = (f: string) => s.field === f || undefined;
  return (
    <form action={formAction} className="grid gap-4 max-w-xl" noValidate>
      {profile && <input type="hidden" name="slug" value={profile.slug} />}
      {s.error && <p role="alert" className="error-box">{s.error}</p>}
      <fieldset className="grid gap-2">
        <legend className="label mb-1">What kind of page?</legend>
        <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
          {KINDS.map((k) => (
            <label key={k} className={`panel flex items-center gap-2 min-h-11 px-3 cursor-pointer ${kind === k ? "border-teal border-2" : ""}`}>
              <input type="radio" name="kind" value={k} checked={kind === k} onChange={() => setKind(k)}  disabled={Boolean(profile)} />
              {KIND_LABEL[k]}
            </label>
          ))}
        </div>
        {profile && <input type="hidden" name="kind" value={profile.kind} />}
      </fieldset>
      {kind === "rider" && (
        <label className="flex items-start gap-3 min-h-11">
          <input type="checkbox" name="is_minor" value="yes" checked={minor} onChange={(e) => setMinor(e.target.checked)} className="mt-1 h-6 w-6 accent-teal" />
          <span>This rider is under 18. <span className="text-muted">Their page shows initials only, like J. D., never a full name.</span></span>
        </label>
      )}
      <div className="field">
        <label htmlFor="name">{minor ? "Initials" : "Name"}</label>
        <input id="name" name="name" className="input" required maxLength={120} defaultValue={profile?.name} aria-invalid={bad("name")}
          placeholder={minor ? "J. D." : undefined} />
      </div>
      <div className="grid gap-4 sm:grid-cols-2">
        <div className="field">
          <label htmlFor="city">Town or city</label>
          <input id="city" name="city" className="input" maxLength={80} defaultValue={profile?.city ?? ""} />
        </div>
        <div className="field">
          <label htmlFor="state">State</label>
          <select id="state" name="state" className="input" defaultValue={profile?.state ?? ""} aria-invalid={bad("state")}>
            <option value="">Not listed</option>
            {US_STATES.map(([c, n]) => <option key={c} value={c}>{n}</option>)}
          </select>
        </div>
      </div>
      {kind === "event" && (
        <div className="grid gap-4 sm:grid-cols-3">
          <div className="field"><label htmlFor="event_start">Starts</label>
            <input id="event_start" name="event_start" type="date" className="input" defaultValue={profile?.event_start ?? ""} /></div>
          <div className="field"><label htmlFor="event_end">Ends</label>
            <input id="event_end" name="event_end" type="date" className="input" defaultValue={profile?.event_end ?? ""} aria-invalid={bad("event_end")} /></div>
          <div className="field"><label htmlFor="venue">Venue</label>
            <input id="venue" name="venue" className="input" maxLength={120} defaultValue={profile?.venue ?? ""} /></div>
        </div>
      )}
      <div className="field">
        <label htmlFor="disciplines">Disciplines</label>
        <span className="hint" id="disc-hint">Separate with commas, like: barrel racing, roping</span>
        <input id="disciplines" name="disciplines" className="input" aria-describedby="disc-hint" defaultValue={profile?.disciplines.join(", ")} />
      </div>
      {!minor && (
        <div className="field">
          <label htmlFor="website">Website</label>
          <input id="website" name="website" type="url" className="input" placeholder="https://" defaultValue={profile?.website ?? ""} aria-invalid={bad("website")} />
        </div>
      )}
      <div className="field">
        <label htmlFor="about">About</label>
        <textarea id="about" name="about" rows={4} maxLength={2000} className="input" defaultValue={profile?.about ?? ""} />
      </div>
      <fieldset className="grid gap-2">
        <legend className="label">Who can see this page?</legend>
        <label className="flex min-h-12 cursor-pointer items-center gap-3 rounded-[14px] border-[1.5px] border-line bg-card px-4 has-[:checked]:border-ink has-[:checked]:bg-soft"><input type="radio" name="visibility" value="members" defaultChecked={profile?.visibility !== "private"}  /> All HorseGPT members</label>
        <label className="flex min-h-12 cursor-pointer items-center gap-3 rounded-[14px] border-[1.5px] border-line bg-card px-4 has-[:checked]:border-ink has-[:checked]:bg-soft"><input type="radio" name="visibility" value="private" defaultChecked={profile?.visibility === "private"}  /> Only me</label>
      </fieldset>
      <button className="btn btn-primary justify-self-start" disabled={pending}>{pending ? "Saving…" : submitLabel}</button>
    </form>
  );
}
