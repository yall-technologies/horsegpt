"use client";
import type { Sticker } from "@/lib/social-more";
import { forTimeBox } from "../domain/compose";

const KINDS = [["", "Nothing"], ["countdown", "A countdown"], ["link", "A link"], ["question", "A question to answer"]] as const;
const HINT = { countdown: "Finals night", link: "Enter the show", question: "Ask me about hauling" } as const;
const LABEL_MAX = 80, DAY_MS = 86_400_000;

/** Puts a countdown, a link or a question on a story. */
export function StickerField({ value, onChange }: { value: Sticker | null; onChange: (s: Sticker | null) => void }) {
  const pick = (kind: string) => onChange(kind ? { kind: kind as Sticker["kind"], label: value?.label ?? "", ...(kind === "countdown" && { at: new Date(Date.now() + DAY_MS).toISOString() }) } : null);
  return (
    <div className="grid gap-3">
      <div className="field"><label htmlFor="sticker-kind">Add to the story</label>
        <select id="sticker-kind" value={value?.kind ?? ""} onChange={(e) => pick(e.target.value)} className="input min-h-12">{KINDS.map(([v, l]) => <option key={v} value={v}>{l}</option>)}</select></div>
      {value && <div className="field"><label htmlFor="sticker-label">What it says</label><input id="sticker-label" required maxLength={LABEL_MAX} value={value.label} placeholder={HINT[value.kind]} onChange={(e) => onChange({ ...value, label: e.target.value })} className="input min-h-12" /></div>}
      {value?.kind === "countdown" && <div className="field"><label htmlFor="sticker-at">Counts down to</label><input id="sticker-at" type="datetime-local" required value={value.at ? forTimeBox(new Date(value.at)) : ""} onChange={(e) => onChange({ ...value, at: e.target.value ? new Date(e.target.value).toISOString() : undefined })} className="input min-h-12" /></div>}
      {value?.kind === "link" && <div className="field"><label htmlFor="sticker-url">Web address</label><input id="sticker-url" type="url" required pattern="https://.*" title="It must start with https://" value={value.url ?? ""} placeholder="https://" onChange={(e) => onChange({ ...value, url: e.target.value })} className="input min-h-12" /></div>}
    </div>
  );
}
