import { METHODS } from "@/lib/data/breeding-types";
import { buttonClass } from "@core/ui/button";
import { Icon } from "@core/ui/icons";
import { Field, Select, TextInput } from "@/components/care/fields";

export type MatchFormValues = { mare: string; maxFee: string; method: string; state: string };

export function MatchForm({ mares, values }: { mares: { id: string; label: string }[]; values: MatchFormValues }) {
  return (
    <form method="get" aria-label="What to look for" className="grid gap-3 rounded-[16px] border border-line bg-side p-3.5 md:grid-cols-2 md:p-4">
      <Field label="Mare" htmlFor="mt-mare" className="md:col-span-2">
        <Select id="mt-mare" name="mare" required defaultValue={values.mare}>
          <option value="">Pick one of your mares</option>
          {mares.map((m) => <option key={m.id} value={m.id}>{m.label}</option>)}
        </Select>
      </Field>
      <Field label="Most you'd pay for the fee, in dollars (optional)" htmlFor="mt-fee">
        <TextInput id="mt-fee" name="max_fee" inputMode="decimal" maxLength={12} defaultValue={values.maxFee} />
      </Field>
      <Field label="How you want to breed (optional)" htmlFor="mt-method">
        <Select id="mt-method" name="method" defaultValue={values.method}>
          <option value="">Any way</option>
          {METHODS.map(([k, v]) => <option key={k} value={k}>{v}</option>)}
        </Select>
      </Field>
      <Field label="State, two letters (optional)" htmlFor="mt-state">
        <TextInput id="mt-state" name="state" maxLength={2} autoCapitalize="characters" autoComplete="off" defaultValue={values.state} />
      </Field>
      <button type="submit" className={buttonClass("primary", "md", "w-full self-end md:w-auto md:justify-self-start")}><Icon name="search" size={20} />Show stallions</button>
    </form>
  );
}
