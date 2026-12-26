import { Field, Select, TextArea, TextInput } from "@/components/care/fields";
import type { Series } from "../data/series-read";

const COUNTS: [Series["counts_for"], string][] = [["team", "Rider and horse together"], ["rider", "The rider"], ["horse", "The horse"]];

/** The boxes for making or changing a series. bestShows is the starting number for a new one. */
export function SeriesFields({ s, bestShows }: { s?: Series; bestShows?: number }) {
  return (
    <div className="grid gap-3">
      <Field label="Series name" htmlFor="se-name"><TextInput id="se-name" name="name" required minLength={2} maxLength={120} defaultValue={s?.name} autoComplete="off" /></Field>
      <Field label="About (optional)" htmlFor="se-about"><TextArea id="se-about" name="about" maxLength={1000} defaultValue={s?.about ?? ""} /></Field>
      <Field label="Points for each place" htmlFor="se-points" hint={s ? "First place first, with commas between." : "First place first, with commas between. Leave empty for the usual points."}>
        <TextInput id="se-points" name="points" inputMode="text" defaultValue={s?.points.map(Number).join(", ")} aria-describedby="se-points-hint" />
      </Field>
      <Field label="Who earns the points" htmlFor="se-counts">
        <Select id="se-counts" name="counts_for" defaultValue={s?.counts_for ?? "team"}>
          {COUNTS.map(([k, l]) => <option key={k} value={k}>{l}</option>)}
        </Select>
      </Field>
      <div className="grid gap-3 md:grid-cols-2">
        <Field label="Best shows that count" htmlFor="se-best" hint="Leave empty to count every show.">
          <TextInput id="se-best" name="best_shows" inputMode="numeric" defaultValue={s ? s.best_shows ?? "" : bestShows} aria-describedby="se-best-hint" />
        </Field>
        <Field label="Fewest shows to place" htmlFor="se-min"><TextInput id="se-min" name="min_shows" inputMode="numeric" defaultValue={s?.min_shows} /></Field>
      </div>
      <label className="flex min-h-12 items-start gap-3">
        <input type="checkbox" name="is_public" defaultChecked={s?.is_public ?? true} className="mt-1 h-5 w-5 shrink-0" />
        <span>Members can see this series and its standings.</span>
      </label>
    </div>
  );
}
