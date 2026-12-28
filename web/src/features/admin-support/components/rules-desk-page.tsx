import type { Metadata } from "next";
import Link from "next/link";
import { Button, EmptyState, ErrorState, PageHeader } from "@core/ui";
import { findRules, groupRules, readRuleId } from "../domain/rule-desk";
import { requireAdmin } from "../server/admin";
import { amOwner } from "../server/fair-decisions";
import { deskRules, rulePlans } from "../server/rules";
import { NotOnYet } from "./bits";
import { RuleGroup } from "./rule-group";
import { RulePage } from "./rule-page";
import { RulePlans } from "./rule-plans";
import { RulesBackTo } from "./rules-back-to";

export const rulesDeskMetadata: Metadata = { title: "Rules and settings" };
const Q_MAX = 80;
// A search that finds this few shows its groups already open.
const FEW = 12;

type Search = { q?: string; rule?: string; at?: string };

/** Every switch, limit, setting and AI instruction the app runs on, in one place, with who changed it and a way back. */
export async function RulesDesk({ searchParams }: { searchParams: Promise<Search> }) {
  await requireAdmin();
  const { q = "", rule = "", at = "" } = await searchParams;
  const [list, plans, isOwner] = await Promise.all([deskRules(), rulePlans(), amOwner()]);
  if (list.state === "missing") return <><PageHeader title="Rules and settings" /><NotOnYet what="The rules page" /></>;
  if (list.state === "error") return <><PageHeader title="Rules and settings" /><ErrorState title="The rules didn't load" body="Reload the page to try again." /></>;
  const id = readRuleId(rule);
  const one = id && list.rows.find((r) => r.source === id.source && r.rule_key === id.key);
  if (one) return <RulePage rule={one} isOwner={isOwner} />;
  const asked = q.trim().slice(0, Q_MAX);
  const found = findRules(list.rows, asked);
  return (
    <>
      <PageHeader title="Rules and settings" sub="Every switch, limit and setting the app runs on. A change works right away, is checked against its allowed range, and is saved in the audit log." />
      {rule && <p role="alert" className="notice mb-4">That rule isn&apos;t here anymore.</p>}
      <form action="/admin/settings" role="search" className="mb-4 flex flex-wrap items-end gap-2">
        <div className="field min-w-0 flex-1">
          <label htmlFor="rules-q">Find a rule by a word in its name or what it does</label>
          <input id="rules-q" name="q" type="search" className="input" defaultValue={asked} maxLength={Q_MAX} />
        </div>
        <Button type="submit">Search</Button>
      </form>
      {asked && (
        <p role="status" className="mb-3">
          {found.length === 1 ? "1 rule found." : `${found.length} rules found.`} <Link href="/admin/settings" className="inline-flex min-h-11 items-center font-semibold">Show all</Link>
        </p>
      )}
      {!asked && <RulePlans rows={plans.rows} isOwner={isOwner} />}
      {found.length === 0 ? <EmptyState icon="search" title="No rule has those words" body="Try one shorter word." />
        : groupRules(found).map(([title, rows]) => <RuleGroup key={title} title={title} rows={rows} open={asked !== "" && found.length <= FEW} />)}
      <p className="mb-8 text-[15px] text-muted">Each plan&apos;s questions a day, AI limits and storage are on <Link href="/admin/plans">Plans</Link>. How data sources run is on <Link href="/admin/sources">Data Sources</Link>.</p>
      {!asked && <RulesBackTo at={at} rules={list.rows} isOwner={isOwner} />}
    </>
  );
}
