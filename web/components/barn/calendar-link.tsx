"use client";
import { SureButton } from "@core/ui/confirm-button";
import { useActionState } from "react";
import { createFeedAction, revokeFeedAction } from "@features/accounts-signin";
import { Field, Select } from "@/components/care/fields";
import { Note } from "@/components/riding/dialog";
import { Button } from "@core/ui";
import { APPLE_STEPS, GOOGLE_STEPS } from "@/lib/barn-team";
import { CopyField } from "./copy-field";

export type FeedRow = { id: string; label: string | null; barnName: string | null; created: string; lastUsed: string | null };

// Settings card: turn the phone-calendar link on and off, copy it, and how to add it to Google or Apple Calendar.
export function CalendarLinkCard({ feeds, barns }: { feeds: FeedRow[]; barns: { id: string; name: string }[] }) {
  const [r, create, pending] = useActionState(createFeedAction, null);
  const [r2, revoke, pending2] = useActionState(revokeFeedAction, null);
  return (
    <div className="grid gap-5">
      <p>Your HorseGPT dates show up in the calendar app on your phone, and stay up to date. It is a one-way link: changes made in Google or Apple Calendar do not come back.</p>
      {feeds.length > 0 && (
        <ul className="grid gap-2" aria-label="Active calendar links">
          {feeds.map((f) => (
            <li key={f.id} className="flex flex-wrap items-center gap-3 rounded-[12px] border border-line bg-side p-3">
              <div className="min-w-0 flex-1">
                <p className="font-semibold">{f.label || "Calendar link"}{f.barnName ? ` (${f.barnName})` : " (all my dates)"}</p>
                <p className="text-[15px] text-muted">Made {f.created}. {f.lastUsed ? `Last used ${f.lastUsed}.` : "Not used yet."}</p>
              </div>
              <form action={revoke}>
                <input type="hidden" name="id" value={f.id} />
                <SureButton again="Tap again to turn off" type="submit" variant="danger" size="sm" icon="trash" disabled={pending2} aria-label={`Turn off ${f.label || "calendar link"}`}>Turn off</SureButton>
              </form>
            </li>
          ))}
        </ul>
      )}
      <Note r={r2} />
      <form action={create} className="grid gap-4">
        {barns.length > 0 && (
          <Field label="Which dates" htmlFor="feed-barn">
            <Select id="feed-barn" name="barn" defaultValue="">
              <option value="">All my dates</option>
              {barns.map((b) => <option key={b.id} value={b.id}>Only {b.name}</option>)}
            </Select>
          </Field>
        )}
        <div><Button type="submit" variant="primary" icon="link" disabled={pending}>{pending ? "Turning on..." : feeds.length ? "Make another link" : "Turn on calendar link"}</Button></div>
        <Note r={r} />
        {r?.ok && r.url && (
          <div className="grid gap-3">
            <CopyField label="Your calendar link" value={r.url} />
            <p className="text-[15px] text-muted">Keep it private. Anyone with this link can see your dates. If it gets out, turn it off and make a new one.</p>
          </div>
        )}
      </form>
      <details className="rounded-[12px] border border-line p-3">
        <summary className="min-h-12 cursor-pointer py-3 font-semibold">How to add it to Google Calendar</summary>
        <ol className="mb-2 ml-5 grid list-decimal gap-2">{GOOGLE_STEPS.map((s) => <li key={s}>{s}</li>)}</ol>
      </details>
      <details className="rounded-[12px] border border-line p-3">
        <summary className="min-h-12 cursor-pointer py-3 font-semibold">How to add it to Apple Calendar</summary>
        <ol className="mb-2 ml-5 grid list-decimal gap-2">{APPLE_STEPS.map((s) => <li key={s}>{s}</li>)}</ol>
      </details>
    </div>
  );
}
