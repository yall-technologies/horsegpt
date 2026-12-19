import type { Metadata } from "next";
import { supabaseServer } from "@core/supabase/server";
import { Card } from "@core/ui";
import { myHorsesAdminAction } from "../../actions/admin-action";
import { GIVE_LEVELS, levelLabel } from "../../domain/access-words";
import { sourceWords } from "../../domain/fact-words";
import { MyHorsesAdminShell } from "./admin-shell";

export const presetsAdminMetadata: Metadata = { title: "Presets and sources (admin)" };
const BACK = "/admin/my-horses/lists";
const AREAS = ["health", "vaccines", "farrier", "dental", "breeding"] as const;
const ROLES = ["vet", "care", "trainer", "rider", "staff", "agent", "other"] as const;
const LOCKERS = ["registry", "dna_lab", "admin"] as const;
type Preset = { key: string; label: string; tie_role: string; level: string; health_all: boolean; health_areas: string[]; money: boolean; days: number | null; sees: string; sort: number; active: boolean };

// /admin/my-horses/lists: helper presets owners pick from, which source wins per field group, and which fields lock.
export async function PresetsAdminPage({ searchParams }: { searchParams: Promise<{ saved?: string; error?: string }> }) {
  const note = await searchParams;
  const sb = await supabaseServer();
  const [presets, ranks, locks, fields] = await Promise.all([
    sb.from("helper_presets").select("*").order("sort"), sb.from("fact_source_rank").select("grp,source,rank").order("grp").order("rank", { ascending: false }),
    sb.from("locked_fields").select("field,locks_when,active"), sb.from("fact_fields").select("field,label,grp"),
  ]);
  const label = Object.fromEntries(((fields.data ?? []) as { field: string; label: string }[]).map((f) => [f.field, f.label]));
  const hid = (tool: string) => <><input type="hidden" name="back" value={BACK} /><input type="hidden" name="tool" value={tool} /></>;
  return (
    <MyHorsesAdminShell here={BACK} title="Presets and sources" sub="The helper choices owners see, which source wins, and which fields lock." note={note}>
      <section aria-labelledby="presets-h" className="grid gap-3">
        <h2 id="presets-h">Helper presets</h2>
        {((presets.data ?? []) as Preset[]).map((p) => (
          <Card key={p.key}><form action={myHorsesAdminAction} className="grid gap-2 sm:grid-cols-2">
            {hid("preset")}<input type="hidden" name="key" value={p.key} />
            <div className="grid gap-1"><label htmlFor={`pl-${p.key}`} className="font-semibold">Name</label><input id={`pl-${p.key}`} name="label" defaultValue={p.label} className="input min-h-12" /></div>
            <div className="grid gap-1"><label htmlFor={`pv-${p.key}`} className="font-semibold">Can</label>
              <select id={`pv-${p.key}`} name="level" defaultValue={p.level} className="input min-h-12">{GIVE_LEVELS.map((l) => <option key={l} value={l}>{levelLabel(l)}</option>)}</select></div>
            <div className="grid gap-1"><label htmlFor={`pr-${p.key}`} className="font-semibold">People-list role</label>
              <select id={`pr-${p.key}`} name="tie_role" defaultValue={p.tie_role} className="input min-h-12">{ROLES.map((r) => <option key={r} value={r}>{r}</option>)}</select></div>
            <div className="grid gap-1"><label htmlFor={`pd-${p.key}`} className="font-semibold">Ends after (days, empty for never)</label><input id={`pd-${p.key}`} name="days" type="number" min={1} defaultValue={p.days ?? ""} className="input min-h-12" /></div>
            <div className="grid gap-1 sm:col-span-2"><label htmlFor={`ps-${p.key}`} className="font-semibold">What they see (owners read this)</label><input id={`ps-${p.key}`} name="sees" defaultValue={p.sees} className="input min-h-12" /></div>
            <fieldset className="flex flex-wrap gap-x-4 sm:col-span-2"><legend className="font-semibold">Health and money</legend>
              <label className="flex min-h-11 items-center gap-2"><input type="checkbox" name="health_all" defaultChecked={p.health_all} className="h-5 w-5" />All health</label>
              {AREAS.map((a) => <label key={a} className="flex min-h-11 items-center gap-2"><input type="checkbox" name="health_areas" value={a} defaultChecked={p.health_areas.includes(a)} className="h-5 w-5" />{a}</label>)}
              <label className="flex min-h-11 items-center gap-2"><input type="checkbox" name="money" defaultChecked={p.money} className="h-5 w-5" />Money</label>
              <label className="flex min-h-11 items-center gap-2"><input type="checkbox" name="active" defaultChecked={p.active} className="h-5 w-5" />Offered</label></fieldset>
            <input type="hidden" name="sort" value={p.sort} />
            <button type="submit" className="btn btn-primary min-h-11 justify-self-start">Save {p.label}</button>
          </form></Card>
        ))}
      </section>
      <section aria-labelledby="ranks-h" className="grid gap-2">
        <h2 id="ranks-h">Which source wins</h2>
        <p className="text-muted">Higher wins. The AI and unread papers only ever suggest, whatever their number.</p>
        <ul className="grid gap-2 sm:grid-cols-2">
          {((ranks.data ?? []) as { grp: string; source: string; rank: number }[]).map((r) => (
            <li key={`${r.grp}-${r.source}`}><form action={myHorsesAdminAction} className="flex items-end gap-2 rounded-[12px] border border-line bg-card px-3 py-2">
              {hid("rank")}<input type="hidden" name="grp" value={r.grp} /><input type="hidden" name="source" value={r.source} />
              <div className="grid flex-1 gap-1"><label htmlFor={`rk-${r.grp}-${r.source}`}>{r.grp === "identity" ? "Papers facts" : "Barn facts"}: {sourceWords(r.source)}</label>
                <input id={`rk-${r.grp}-${r.source}`} name="rank" type="number" min={0} max={10} defaultValue={r.rank} className="input min-h-11" /></div>
              <button type="submit" className="btn btn-secondary min-h-11">Save</button>
            </form></li>
          ))}
        </ul>
      </section>
      <section aria-labelledby="locks-h" className="grid gap-2">
        <h2 id="locks-h">Fields that lock</h2>
        <ul className="grid gap-2">
          {((locks.data ?? []) as { field: string; locks_when: string[]; active: boolean }[]).map((l) => (
            <li key={l.field}><form action={myHorsesAdminAction} className="flex flex-wrap items-center gap-3 rounded-[12px] border border-line bg-card px-3 py-2">
              {hid("lock")}<input type="hidden" name="field" value={l.field} />
              <span className="min-w-[160px] font-semibold">{label[l.field] ?? l.field}</span>
              {LOCKERS.map((s) => <label key={s} className="flex min-h-11 items-center gap-2"><input type="checkbox" name="locks_when" value={s} defaultChecked={l.locks_when.includes(s)} className="h-5 w-5" />{sourceWords(s)}</label>)}
              <label className="flex min-h-11 items-center gap-2"><input type="checkbox" name="active" defaultChecked={l.active} className="h-5 w-5" />Locks</label>
              <button type="submit" className="btn btn-secondary min-h-11">Save</button>
            </form></li>
          ))}
        </ul>
      </section>
    </MyHorsesAdminShell>
  );
}
