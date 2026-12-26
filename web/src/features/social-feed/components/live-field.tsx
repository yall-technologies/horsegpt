"use client";
import type { LiveKind } from "@/lib/social-more";
import { useBrowserValue } from "@core/ui/use-browser-value";
import { forTimeBox } from "../domain/compose";
import type { LiveDraft } from "../domain/extras";
import { Tick } from "./tick";

const KINDS: { key: LiveKind; label: string; hint: string }[] = [
  { key: "video", label: "Live video", hint: "Show a run, a lesson or a sale." }, { key: "sound", label: "Audio room", hint: "Talk with guests while others listen." }, { key: "together", label: "Watch together", hint: "Everybody watches the same video and talks about it." },
];

/** What a new live is, where its video comes from, and when it starts. */
export function LiveField({ value, onChange, phone }: { value: LiveDraft; onChange: (l: LiveDraft) => void; phone: boolean }) {
  const soonest = useBrowserValue(() => forTimeBox(new Date()), "");
  const kinds = KINDS.filter((k) => k.key !== "sound" || phone), needsLink = value.kind === "together" || !phone;
  return (
    <fieldset className="grid gap-4"><legend className="mb-2 text-[16.5px] font-bold">What kind of live?</legend>
      {kinds.map((k) => (
        <label key={k.key} className="flex min-h-14 cursor-pointer items-start gap-3 rounded-[14px] border-[1.5px] border-line bg-card px-4 py-3 has-[:checked]:border-ink has-[:checked]:bg-soft">
          <input type="radio" name="live-kind" checked={value.kind === k.key} onChange={() => onChange({ ...value, kind: k.key })} className="mt-1 h-5 w-5 accent-[var(--color-teal)]" />
          <span><span className="block font-semibold">{k.label}</span><span className="block text-[15px] text-muted">{k.hint}</span></span></label>))}
      {value.kind !== "sound" && (
        <div className="field"><label htmlFor="live-link">{needsLink ? "Link to the video" : "Link to the video (leave empty to use this phone)"}</label>
          <input id="live-link" type="url" pattern="https://.*" title="It must start with https://" required={needsLink} value={value.link} onChange={(e) => onChange({ ...value, link: e.target.value })} placeholder="https://" className="input min-h-12" />
          <p className="hint">{value.kind === "together" ? "YouTube and Vimeo videos play right on the post." : "Go live on YouTube or Vimeo, then paste the link here. It plays right on the post."}</p></div>)}
      <div className="field"><label htmlFor="live-at">Starts (leave empty to start now)</label>
        <input id="live-at" type="datetime-local" min={soonest} value={value.startsAt} onChange={(e) => onChange({ ...value, startsAt: e.target.value })} className="input min-h-12" /><p className="hint">People can ask to be reminded. It goes live when you tap Start.</p></div>
      <Tick on={value.questions} onChange={(questions) => onChange({ ...value, questions })} hint="Questions people ask are listed on their own.">Take questions</Tick>
    </fieldset>
  );
}
