import { Badge } from "@core/ui";
import { giveAccessAction } from "../actions/access-action";
import { GIVE_LEVELS, WHO_MAX, levelLabel } from "../domain/access-words";
import type { AccessRow, Preset } from "../services/access-reads";

// S12 "Give access": a member by @name with a preset (vet, farrier, trainer...) and, if wanted, another level or an
// end date; then who has access now, each with their level.
export function AccessPanel({ horse, back, horseName, presets, rows }: { horse: string; back: string; horseName: string; presets: Preset[]; rows: AccessRow[] }) {
  return (
    <section id="access" aria-labelledby="access-h" className="grid gap-3">
      <h2 id="access-h">Give a member access</h2>
      <form action={giveAccessAction} className="grid gap-3 rounded-[16px] border border-line bg-card p-4">
        <input type="hidden" name="horse" value={horse} /><input type="hidden" name="back" value={back} />
        <div className="grid gap-1"><label htmlFor="access-who" className="font-semibold">Their @name</label>
          <input id="access-who" name="who" required maxLength={WHO_MAX} autoComplete="off" placeholder="@name" className="input" /></div>
        <fieldset className="grid gap-2">
          <legend className="mb-1 font-semibold">Who are they to {horseName}?</legend>
          {presets.map((p, i) => (
            <label key={p.key} className="flex min-h-12 cursor-pointer items-start gap-3 rounded-[12px] border border-line px-3 py-2 has-[:checked]:border-teal">
              <input type="radio" name="preset" value={p.key} defaultChecked={i === 0} className="mt-1 h-5 w-5" />
              <span className="grid"><span className="font-semibold">{p.label} <span className="font-normal text-muted">· {levelLabel(p.level)}</span></span><span className="text-[15px] text-muted">{p.sees}</span></span>
            </label>
          ))}
        </fieldset>
        <div className="grid gap-3 sm:grid-cols-2">
          <div className="grid gap-1"><label htmlFor="access-level" className="font-semibold">What they can do</label>
            <select id="access-level" name="level" defaultValue="" className="input min-h-12">
              <option value="">What the choice above gives</option>
              {GIVE_LEVELS.map((l) => <option key={l} value={l}>{levelLabel(l)}</option>)}
            </select></div>
          <div className="grid gap-1"><label htmlFor="access-end" className="font-semibold">Ends (optional)</label>
            <input id="access-end" name="end" type="date" className="input min-h-12" /></div>
        </div>
        <button type="submit" className="btn btn-primary min-h-12 justify-self-start max-md:w-full">Give access</button>
      </form>
      {rows.length > 0 && (
        <ul aria-label="People with access" className="grid divide-y divide-line rounded-[16px] border border-line bg-card">
          {rows.map((r) => (
            <li key={r.id} className="flex min-h-14 flex-wrap items-center gap-3 px-4 py-2">
              <span className="min-w-0 flex-1 truncate font-semibold">{r.name ?? "A member"}</span>
              <Badge tone={r.level === "owner" ? "gold" : "teal"}>{levelLabel(r.level)}</Badge>
              {r.end_date && <span className="text-[14px] text-muted">Until {r.end_date}</span>}
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
