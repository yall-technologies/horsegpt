"use client";
import { AUDIENCES } from "@/lib/social-core";
import { audienceAllowed, type ComposeChoices } from "../domain/compose";

const NAMED = { team: "teams", list: "lists" } as const;
const NONE = { team: "You're not on a farm or barn team yet.", list: "You have no list yet. Make one under My people." };
type Named = keyof typeof NAMED;
const named = (v: string): v is Named => v in NAMED;

/** Who can see a post. A farm team or a list also asks which one. */
export function AudienceField({ value, onChange, choices, asPage }: { value: string; onChange: (v: string) => void; choices: ComposeChoices; asPage: boolean }) {
  const [kind = "", ref] = value.split(":");
  const rows = (k: Named) => choices[NAMED[k]];
  return (
    <fieldset className="grid gap-2">
      <legend className="mb-2 text-[16.5px] font-bold">Who can see this?</legend>
      {AUDIENCES.filter((a) => audienceAllowed(a.value, asPage)).map((a) => {
        const none = named(a.value) && !rows(a.value).length ? NONE[a.value] : null;
        return (
          <label key={a.value} className={`flex min-h-14 items-start gap-3 rounded-[14px] border-[1.5px] border-line bg-card px-4 py-3 has-[:checked]:border-ink has-[:checked]:bg-soft ${none ? "" : "cursor-pointer"}`}>
            <input type="radio" name="audience" value={a.value} checked={kind === a.value} disabled={none !== null} onChange={() => onChange(named(a.value) ? `${a.value}:${rows(a.value)[0]?.id}` : a.value)} className="mt-1 h-5 w-5 accent-[var(--color-teal)]" />
            <span><span className="block font-semibold">{a.label}</span><span className="block text-[15px] text-muted">{none ?? (asPage && a.value === "followers" ? "Only people who follow the page." : a.hint)}</span></span>
          </label>
        );
      })}
      {named(kind) && (
        <div className="field">
          <label htmlFor="audience-ref">{kind === "team" ? "Which farm team" : "Which list"}</label>
          <select id="audience-ref" value={ref} onChange={(e) => onChange(`${kind}:${e.target.value}`)} className="input min-h-12">{rows(kind).map((t) => <option key={t.id} value={t.id}>{t.name}</option>)}</select>
        </div>
      )}
    </fieldset>
  );
}
