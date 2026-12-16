import type { Metadata } from "next";
import Link from "next/link";
import { ASSOCIATIONS, checkedLabel } from "@/lib/rules/associations";
import { OutLink, chatHref } from "@/components/rules/rule-search";
import { ButtonLink, buttonClass } from "@/components/ui/button";
import { Icon } from "@/components/ui/icons";
import { PageHeader } from "@/components/ui/page-header";
import { Field, TextInput } from "@/components/care/fields";

export const metadata: Metadata = { title: "Medication rules" };

// What kind of medication rule each association publishes: short facts cited from the official pages, never doses
// or withdrawal times.
export default async function MedicationRules({ searchParams }: { searchParams: Promise<{ drug?: string }> }) {
  const { drug = "" } = await searchParams;
  const withMed = ASSOCIATIONS.filter((a) => a.medication);
  const without = ASSOCIATIONS.filter((a) => !a.medication);
  const d = drug.trim().slice(0, 80);
  return (
    <div className="mx-auto grid max-w-[900px] gap-5">
      <p><Link href="/rules" className="inline-flex min-h-12 items-center gap-1 font-semibold"><Icon name="chevronLeft" size={18} />All rules</Link></p>
      <PageHeader title="Medication rules for competing" sub="What kind of medication rule each association has, in plain words, with the official link." />

      <div role="note" className="flex gap-3 rounded-[16px] border-2 border-gold-line bg-gold-soft p-4" data-testid="check-vet">
        <Icon name="alert" className="mt-0.5 shrink-0 text-gold-ink" />
        <p><strong>Always check the current rule with the association and your vet.</strong> Rules, prohibited lists and limits change every year. HorseGPT doesn&rsquo;t give doses or withdrawal times.</p>
      </div>

      <form method="get" action="/chat" className="grid gap-2 rounded-[16px] border border-line bg-card p-4" aria-labelledby="ask-drug-h">
        <h2 id="ask-drug-h" className="text-[19px]">Ask in chat about a drug</h2>
        <div className="flex flex-wrap items-end gap-2">
          <Field label="Drug or product name" htmlFor="drug" className="min-w-0 flex-1">
            <TextInput id="drug" name="q" defaultValue={d ? `Is ${d} allowed when showing? ` : ""} autoComplete="off" maxLength={300} placeholder="e.g. Is bute allowed at a USEF show?" />
          </Field>
          <button type="submit" className={buttonClass("primary", "md", "w-full md:w-auto")}><Icon name="chat" size={20} />Ask in chat</button>
        </div>
        <p className="text-[14px] text-muted">Chat answers with sources and says when to check with your vet or the association.</p>
      </form>

      <section aria-labelledby="by-assoc-h" className="grid gap-3">
        <h2 id="by-assoc-h" className="text-[19px]">By association</h2>
        {withMed.map((a) => (
          <article key={a.key} id={a.key} className="grid scroll-mt-20 gap-2 rounded-[16px] border border-line bg-card p-4 md:p-5">
            <div className="flex flex-wrap items-baseline gap-2">
              <h3 className="text-[18px]">{a.short}</h3>
              <span className="text-[15px] text-muted">{a.name}</span>
            </div>
            <p className="font-semibold">{a.medication!.kind}</p>
            <ul className="grid list-disc gap-1.5 pl-6">
              {a.medication!.facts.map((f) => (
                <li key={f.text}>
                  {f.text}{" "}
                  <span className="text-[14px] text-muted">
                    (<a href={f.source.url} target="_blank" rel="noopener noreferrer" className="inline-block py-1">{f.source.label}</a>, checked {checkedLabel(f.source.checked)})
                  </span>
                </li>
              ))}
            </ul>
            <ul className="grid gap-1">{a.medication!.links.map((l) => <li key={l.url}><OutLink link={l} /></li>)}</ul>
            <div><ButtonLink href={chatHref(`${a.short} medication rules: `)} variant="secondary" size="sm" icon="chat">Ask in chat about {a.short} rules</ButtonLink></div>
          </article>
        ))}
      </section>

      <section aria-labelledby="others-h" className="grid gap-2">
        <h2 id="others-h" className="text-[19px]">Other associations</h2>
        <p className="text-muted">We didn&rsquo;t find a medication summary we could cite for these, so none is shown. Check their rulebook:</p>
        <ul className="flex flex-wrap gap-2">
          {without.map((a) => (
            <li key={a.key}><Link href={`/rules/${a.key}`} className="inline-flex min-h-11 items-center rounded-full border border-line bg-side px-4 font-semibold no-underline">{a.short} rulebook</Link></li>
          ))}
        </ul>
      </section>
    </div>
  );
}
