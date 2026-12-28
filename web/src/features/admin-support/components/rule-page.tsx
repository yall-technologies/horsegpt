import Link from "next/link";
import { ROLE_INFO } from "@features/accounts-signin";
import { PageHeader } from "@core/ui";
import { alwaysOn, isMoneyStop, onByPressesOnly, ruleName, ruleValueWords, type DeskRule } from "../domain/rule-desk";
import { appAudience, planChoices, ruleHistory } from "../server/rules";
import { AppAudienceForm } from "./app-audience-form";
import { Section, when } from "./bits";
import { RuleForm } from "./rule-form";
import { RuleHistory } from "./rule-history";
import { RuleLaterForm } from "./rule-later-form";

/** Why a switch that holds money still has no "later" form. */
function heldWords(stop: boolean, isOwner: boolean): string {
  if (stop) return isOwner ? "This stops money. You turn it off above, by pressing Save twice. It can\u2019t be planned for later."
    : "This stops money. Only the Owner can turn it off, so it can\u2019t be planned or asked for here.";
  return isOwner ? "This touches money. You turn it on above, by pressing Save twice. It can\u2019t be planned for later."
    : "This touches money. Only the Owner can turn it on, so it can\u2019t be planned or asked for here.";
}

/** One rule by itself: change it now, change it later, who sees the app, and every older value. */
export async function RulePage({ rule, isOwner }: { rule: DeskRule; isOwner: boolean }) {
  const isApp = rule.source === "switch" && rule.rule_key.startsWith("app_") && !alwaysOn(rule);
  const [history, audience, plans] = await Promise.all([
    ruleHistory(rule.source, rule.rule_key), isApp ? appAudience(rule.rule_key) : null, isApp ? planChoices() : null]);
  const locked = (rule.owner_only || rule.money) && !isOwner;
  const changed = rule.changed_at ? `Last changed ${when(rule.changed_at)}${rule.changed_by_name ? ` by ${rule.changed_by_name}` : ""}.` : "Never changed here.";
  return (
    <>
      <PageHeader title={ruleName(rule)} sub={`Now: ${ruleValueWords(rule.value, rule.unit)}. ${changed}`} />
      <p className="mb-4"><Link href="/admin/settings" className="inline-flex min-h-11 items-center font-semibold">All rules and settings</Link></p>
      {/* Owner-only rules can't be saved by a helper; one can still stop money in an emergency. */}
      {!(rule.owner_only && !isOwner) && <Section id="now" title="Change it now"><RuleForm rule={rule} /></Section>}
      {onByPressesOnly(rule) ? (
        <p className="notice mb-6">{heldWords(isMoneyStop(rule), isOwner)}</p>
      ) : !alwaysOn(rule) && (
        <Section id="later" title={locked ? "Ask the Owner" : "Change it later"}><RuleLaterForm rule={rule} askOwner={locked} /></Section>
      )}
      {audience && (
        <Section id="who" title="Who sees this app" sub="This counts while the switch is on. Staff always see it.">
          <AppAudienceForm appKey={rule.rule_key} percent={audience.percent} roles={audience.roles} plans={audience.plans}
            roleChoices={ROLE_INFO.map((r) => ({ value: r.key, label: r.label }))}
            planChoices={(plans?.rows ?? []).map((p) => ({ value: p.slug, label: p.name }))} />
        </Section>
      )}
      <Section id="older" title="Older values"><RuleHistory rule={rule} list={history} /></Section>
    </>
  );
}
