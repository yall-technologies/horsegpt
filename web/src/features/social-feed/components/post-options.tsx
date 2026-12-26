"use client";
import type { WhoComments } from "@/lib/social-card";
import { useBrowserValue } from "@core/ui/use-browser-value";
import { forTimeBox } from "../domain/compose";

const PLACE_MAX = 80;
const COMMENTERS: { value: WhoComments; label: string }[] = [
  { value: "everyone", label: "Everyone who sees it" }, { value: "followers", label: "My followers" }, { value: "friends", label: "My friends" }, { value: "nobody", label: "Nobody" },
];
export type Options = { place: string; whoComments: WhoComments; hideCounts: boolean; later: string };

export function WhoCommentsSelect({ id, value, onChange, name }: { id: string; name?: string; value?: WhoComments; onChange?: (v: WhoComments) => void }) {
  return (
    <select id={id} name={name} {...(onChange ? { value, onChange: (e) => onChange(e.target.value as WhoComments) } : { defaultValue: value })} className="input min-h-12">
      {COMMENTERS.map((c) => <option key={c.value} value={c.value}>{c.label}</option>)}
    </select>
  );
}

/** Place, who can comment, hidden counts and posting later. Folded away: most posts don't need them. */
export function PostOptions({ value, onChange, schedule }: { value: Options; onChange: (o: Options) => void; schedule: boolean }) {
  const soonest = useBrowserValue(() => forTimeBox(new Date()), "");
  return (
    <details className="rounded-[14px] border border-line bg-card" open={Boolean(value.later || value.place)}>
      <summary className="flex min-h-14 cursor-pointer items-center px-4 font-semibold">Place, comments and timing</summary>
      <div className="grid gap-4 px-4 pb-4">
        <div className="field">
          <label htmlFor="post-place">Where (optional)</label>
          <input id="post-place" value={value.place} maxLength={PLACE_MAX} onChange={(e) => onChange({ ...value, place: e.target.value })} placeholder="Arena, town or state" className="input min-h-12" />
        </div>
        <div className="field">
          <label htmlFor="post-comments">Who can comment</label>
          <WhoCommentsSelect id="post-comments" value={value.whoComments} onChange={(whoComments) => onChange({ ...value, whoComments })} />
        </div>
        <label className="flex min-h-12 items-center gap-3"><input type="checkbox" checked={value.hideCounts} onChange={(e) => onChange({ ...value, hideCounts: e.target.checked })} className="h-5 w-5 accent-[var(--color-teal)]" />Hide reaction counts from others</label>
        {schedule && (
          <div className="field">
            <label htmlFor="post-later">Post it later (optional)</label>
            <input id="post-later" type="datetime-local" min={soonest} value={value.later} onChange={(e) => onChange({ ...value, later: e.target.value })} className="input min-h-12" />
            <p className="hint">Leave it empty to post now.</p>
          </div>
        )}
      </div>
    </details>
  );
}
