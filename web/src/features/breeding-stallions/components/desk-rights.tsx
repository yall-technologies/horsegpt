import { ActionForm } from "@/components/breeding/action-form";
import { Disclosure, Section } from "@/components/breeding/bits";
import { Field, TextInput } from "@/components/care/fields";
import type { Breeding } from "@/lib/data/breeding-types";
import { ErrorState } from "@core/ui/error-state";
import { removeRight } from "../actions/remove-right";
import { saveRight } from "../actions/save-right";
import { TEXT } from "../config/limits";
import { isBooked } from "../domain/season-sum";
import { loadRights } from "../services/load-rights";
import { DeskRightCount, type CountedBreeding } from "./desk-right-count";

export async function DeskRights({ stallion, year, breedings }: { stallion: string; year: number; breedings: Breeding[] }) {
  const r = await loadRights(stallion);
  const season = (breedings as CountedBreeding[]).filter((b) => b.season_year === year && isBooked(b));
  return (
    <Section id="rights-h" title="Breeding rights" sub="People who hold a right to breed to him each year.">
      {r.state === "error" && <ErrorState title="Breeding rights can't be read right now" body="Try again in a minute." />}
      {r.state !== "error" && !r.rows.length && <p className="text-muted">None written down. Add one below if someone holds a right to him.</p>}
      {r.rows.length > 0 && (
        <ul className="divide-y divide-line rounded-[16px] border border-line bg-card">
          {r.rows.map((x) => (
            <li key={x.id} className="grid gap-2 px-4 py-3 md:px-5">
              <div className="min-w-0">
                <p className="long-text font-semibold">{x.holder_name}</p>
                <p className="num text-[15px] text-muted">{x.a_year} a year, {x.to_year ? `${x.from_year} to ${x.to_year}` : `from ${x.from_year}`} · {x.used.filter((u) => u.season_year === year).length} of {x.a_year} used in {year}</p>
                {x.note && <p className="long-text text-[15px]">{x.note}</p>}
              </div>
              <Disclosure summary="Remove"><ActionForm action={removeRight} submit="Remove this right" icon="trash" variant="secondary" hidden={{ stallion, right: x.id }} /></Disclosure>
            </li>
          ))}
        </ul>
      )}
      {r.rows.length > 0 && <DeskRightCount stallion={stallion} year={year} season={season} rights={r.rows} />}
      <Disclosure summary="Add a breeding right">
        <ActionForm action={saveRight} submit="Save right" hidden={{ stallion }}>
          <div className="grid gap-4 md:grid-cols-2">
            <Field label="Who holds it" htmlFor="rt-holder"><TextInput id="rt-holder" name="holder_name" required maxLength={TEXT.name} autoComplete="off" /></Field>
            <Field label="Mares a year" htmlFor="rt-a"><TextInput id="rt-a" name="a_year" inputMode="numeric" maxLength={3} defaultValue="1" /></Field>
            <Field label="First year" htmlFor="rt-from"><TextInput id="rt-from" name="from_year" inputMode="numeric" maxLength={4} defaultValue={year} /></Field>
            <Field label="Last year (blank if it has no end)" htmlFor="rt-to"><TextInput id="rt-to" name="to_year" inputMode="numeric" maxLength={4} /></Field>
            <Field label="Note" htmlFor="rt-note" className="md:col-span-2"><TextInput id="rt-note" name="note" maxLength={TEXT.note} /></Field>
          </div>
        </ActionForm>
      </Disclosure>
    </Section>
  );
}
