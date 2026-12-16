import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { findAssociation, checkedLabel, domainOf } from "@/lib/rules/associations";
import { OutLink, RuleSearch } from "@/components/rules/rule-search";
import { Card } from "@/components/ui/card";
import { Icon } from "@/components/ui/icons";
import { PageHeader } from "@/components/ui/page-header";

export async function generateMetadata({ params }: { params: Promise<{ key: string }> }): Promise<Metadata> {
  const a = findAssociation((await params).key);
  return { title: a ? `${a.short} rules` : "Rules" };
}

// One association: its official rulebook (link out), what's in it, its patterns and medication rule, and a search.
export default async function AssociationRules({ params, searchParams }: { params: Promise<{ key: string }>; searchParams: Promise<{ q?: string }> }) {
  const a = findAssociation((await params).key);
  if (!a) notFound();
  const { q = "" } = await searchParams;
  return (
    <div className="mx-auto grid max-w-[900px] gap-5">
      <p><Link href="/rules" className="inline-flex min-h-12 items-center gap-1 font-semibold"><Icon name="chevronLeft" size={18} />All rules</Link></p>
      <PageHeader title={`${a.short} rules`} sub={`${a.name} · ${a.sports}`} />

      <Card className="grid gap-3">
        <h2 className="text-[19px]">Official rulebook</h2>
        <p>
          <a href={a.rulebook.url} target="_blank" rel="noopener noreferrer" className="text-[17px] font-semibold long-text" data-testid="rulebook-link">{a.rulebook.label}</a>
        </p>
        <p className="text-[15px] text-muted">Edition: {a.rulebook.edition} · {domainOf(a.rulebook.url)} · link checked {checkedLabel(a.rulebook.checked)}</p>
        {a.more && a.more.length > 0 && (
          <ul className="grid gap-1.5">
            {a.more.map((m) => <li key={m.url}><OutLink link={m} /></li>)}
          </ul>
        )}
      </Card>

      <section aria-labelledby="in-h" className="grid gap-2">
        <h2 id="in-h" className="text-[19px]">What&rsquo;s in it</h2>
        <ul className="grid list-disc gap-1 pl-6">{a.contents.map((c) => <li key={c}>{c}</li>)}</ul>
      </section>

      {(a.patterns || a.medication) && (
        <div className="grid gap-3 md:grid-cols-2">
          {a.patterns && (
            <Card tone="cream" className="grid content-start gap-2">
              <h2 className="text-[17px]">Patterns</h2>
              <ul className="grid gap-1.5">{a.patterns.map((p) => <li key={p.label}><OutLink link={p} /></li>)}</ul>
              <p><Link href="/rules/patterns" className="font-semibold">Practise standard speed patterns</Link></p>
            </Card>
          )}
          {a.medication && (
            <Card tone="cream" className="grid content-start gap-2">
              <h2 className="text-[17px]">Medication rule</h2>
              <p>{a.medication.kind}.</p>
              <p><Link href={`/rules/medication#${a.key}`} className="font-semibold">See the {a.short} medication summary</Link></p>
            </Card>
          )}
        </div>
      )}

      <RuleSearch q={q} action={`/rules/${a.key}`} only={{ short: a.short, name: a.name }} label={`Search ${a.short} rules`} askPrefix={`${a.short} rules: `} />
    </div>
  );
}
