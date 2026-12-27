import { Card, EmptyState, PageHeader } from "@core/ui";
import { getMe } from "@core/supabase/server";
import { APHIS_STATE_RULES_URL } from "@/lib/travel/trip";
import { US_STATES } from "@/lib/travel/states";
import { PlanBackLink } from "../components/plan-back-link";
import { StateRule } from "../components/state-rule";
import { StateRuleForm } from "../components/state-rule-form";
import { entryRules } from "../data/entry-rules";

export async function EntryRulesPage() {
  const [{ rules, failed }, me] = await Promise.all([entryRules(), getMe()]);
  const missing = US_STATES.filter(([code]) => !rules.has(code)).map(([, name]) => name);
  return (
    <div className="mx-auto grid max-w-[760px] gap-5">
      <PlanBackLink href="/travel" label="Travel" />
      <PageHeader title="State rules for horses" sub="What each state asks for before a horse comes in, with the official page." />
      <p className="rounded-[14px] border border-gold-line bg-gold-soft p-3">Rules change, sometimes overnight in a disease outbreak. Call the state&rsquo;s animal health office or your vet before you load.</p>
      {failed ? <p role="alert" className="error-box">The rules didn&rsquo;t load. Reload the page.</p>
        : rules.size === 0 ? <EmptyState icon="file" title="No state rules yet" body="Ask the state's animal health office, or see USDA's page below." />
          : <ul className="grid gap-2">{[...rules.values()].map((r) => <li key={r.state}><StateRule rule={r}>{me?.isAdmin && <StateRuleForm rule={r} />}</StateRule></li>)}</ul>}
      {!failed && missing.length > 0 && <p className="text-muted"><span className="font-semibold">Not checked yet:</span> {missing.join(", ")}. Look them up on <a href={APHIS_STATE_RULES_URL} target="_blank" rel="noopener noreferrer" className="font-semibold">USDA&rsquo;s page<span className="sr-only"> (opens in a new tab)</span></a>.</p>}
      {me?.isAdmin && missing.length > 0 && <Card><h2 className="text-[20px]">Add a state</h2><StateRuleForm /></Card>}
    </div>
  );
}
