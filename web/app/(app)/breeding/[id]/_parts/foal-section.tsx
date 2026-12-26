import { shortDate } from "@/lib/care-dates";
import { foalMilestones, growthWords, iggFlag, typicalWeight, type BreedingRules } from "@/lib/breeding/dates";
import type { BreedingRecord } from "@/lib/data/breeding";
import { Card } from "@core/ui/card";
import { Icon } from "@core/ui/icons";
import { Field, Select, TextArea, TextInput } from "@/components/care/fields";
import { ActionForm } from "@/components/breeding/action-form";
import { Disclosure, Section } from "@/components/breeding/bits";
import { GrowthChart } from "@/components/breeding/growth-chart";
import { addFoalMilestoneAction } from "../../actions-foal";
import { FoalTie, type FoalOption } from "@features/breeding-stallions/server";

type Props = {
  foaledOn: string; today: string; rules: BreedingRules; foalRecs: BreedingRecord[];
  growth: { months: number; lb: number; on: string }[]; hidden: Record<string, string>;
  /** Set until the breeding has its foal. */
  tie: { breedingId: string; foals: FoalOption[] } | null;
};

export function FoalSection({ foaledOn, today, rules, foalRecs, growth, hidden, tie }: Props) {
  return (
    <Section id="foal-h" title="Foal milestones and growth">
      {tie && <FoalTie {...tie} />}
      <ul className="grid gap-2 md:grid-cols-2">
        {foalMilestones(foaledOn, rules).filter((m) => m.key !== "stand").map((m) => {
          const done = foalRecs.find((x) => x.details.milestone === m.key || (m.key === "register" && x.kind === "foal_registration"));
          const igg = done && typeof done.details.igg_mg_dl === "number" ? iggFlag(Number(done.details.igg_mg_dl)) : null;
          return (
            <li key={m.key} className="rounded-[14px] border border-line bg-card px-4 py-3">
              <p className="flex items-center gap-2 font-semibold">{done ? <Icon name="check" size={18} className="text-ok" /> : <Icon name="clock" size={18} className="text-muted" />}{m.label}<span className="sr-only">{done ? " (done)" : " (to do)"}</span></p>
              <p className="text-[15px] text-muted">{done ? `Done ${shortDate(done.occurred_on, today)}${igg ? `: ${done.details.igg_mg_dl} mg/dL. ${igg.words}` : ""}` : `Around ${shortDate(m.on, today)}. ${m.why}`}</p>
            </li>
          );
        })}
      </ul>
      {growth.length > 0 && (
        <Card className="grid gap-3">
          <h3>Weight</h3>
          <GrowthChart points={growth} />
          <table className="w-full text-left text-[15px]">
            <caption className="sr-only">Weighings against the typical line</caption>
            <thead><tr className="text-muted"><th className="py-1 font-semibold">Date</th><th className="py-1 font-semibold">Age</th><th className="py-1 font-semibold">Weight</th><th className="py-1 font-semibold">Compared</th></tr></thead>
            <tbody>{growth.map((g) => <tr key={g.on} className="border-t border-line"><td className="py-1.5">{shortDate(g.on, today)}</td><td>{g.months.toFixed(1)} mo</td><td>{g.lb} lb</td><td>{growthWords(g.lb, typicalWeight(g.months, 1100))}</td></tr>)}</tbody>
          </table>
        </Card>
      )}
      <Disclosure summary="Log a foal milestone, weight or height" open={!foalRecs.length}>
        <ActionForm action={addFoalMilestoneAction} submit="Save" hidden={hidden}>
          <div className="grid gap-4 md:grid-cols-2">
            <Field label="What" htmlFor="m-k"><Select id="m-k" name="milestone" defaultValue="igg">
              <option value="igg">IgG test</option><option value="vet">Vet check</option><option value="growth">Weight and height</option><option value="shots">First shots</option>
              <option value="wean">Weaned</option><option value="register">Registered</option><option value="check">Other foal check</option></Select></Field>
            <Field label="Date" htmlFor="m-on"><TextInput id="m-on" name="on" type="date" max={today} defaultValue={today} /></Field>
            <Field label="IgG (mg/dL)" htmlFor="m-igg"><TextInput id="m-igg" name="igg" inputMode="numeric" maxLength={5} /></Field>
            <Field label="Weight (lb)" htmlFor="m-w"><TextInput id="m-w" name="weight_lb" inputMode="decimal" maxLength={6} /></Field>
            <Field label="Height (hands)" htmlFor="m-h"><TextInput id="m-h" name="height_hands" inputMode="decimal" maxLength={5} placeholder="12.2" /></Field>
            <Field label="Registry (when registered)" htmlFor="m-r"><TextInput id="m-r" name="registry" maxLength={60} placeholder="AQHA, APHA…" /></Field>
          </div>
          <Field label="Notes" htmlFor="m-n"><TextArea id="m-n" name="notes" maxLength={1000} /></Field>
        </ActionForm>
      </Disclosure>
    </Section>
  );
}
