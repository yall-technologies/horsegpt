import type { Metadata } from "next";
import Link from "next/link";
import { nameCheck, type NameHit } from "@/lib/data/sales";
import { cleanQuery } from "@/lib/sales/format";
import { NAME_MAX, checkNameRules, normalizeName, suggestNames } from "@/lib/sales/names";
import { Badge } from "@/components/ui/badge";
import { buttonClass } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { EmptyState } from "@/components/ui/empty-state";
import { ErrorState } from "@/components/ui/error-state";
import { Icon } from "@/components/ui/icons";
import { PageHeader } from "@/components/ui/page-header";
import { Field, TextInput } from "@/components/care/fields";
import { SalesTabs } from "@/components/sales/parts";

export const metadata: Metadata = { title: "Name check" };

const AQHA = "https://www.aqha.com/";

// Registry name check: is the name already taken in the registry copy, close spellings, the common length and
// character rules, and name ideas from the sire and dam (each checked too). The breed association decides.
export default async function NameCheckPage({ searchParams }: { searchParams: Promise<{ name?: string; sire?: string; dam?: string }> }) {
  const sp = await searchParams;
  const name = normalizeName(cleanQuery(sp.name, 60));
  const sire = cleanQuery(sp.sire, 120);
  const dam = cleanQuery(sp.dam, 120);
  const ideas = suggestNames(sire, dam);
  const [r, ideaChecks] = await Promise.all([
    name ? nameCheck(name) : Promise.resolve(null),
    Promise.all(ideas.map(async (n) => ({ name: n, r: await nameCheck(n) }))),
  ]);
  const rules = name ? checkNameRules(name) : null;
  const exact = r?.rows.filter((h) => h.exact) ?? [];
  const close = r?.rows.filter((h) => !h.exact) ?? [];

  return (
    <div className="mx-auto grid max-w-[900px] gap-4">
      <PageHeader title="Sales" sub="Is a name taken in the registry copy, and does it follow the usual rules?" />
      <SalesTabs current="name" />
      <form method="get" role="search" aria-label="Check a name" className="grid grid-cols-2 gap-3 rounded-[16px] border border-line bg-card p-4">
        <Field label="Name to check" htmlFor="n-name" className="col-span-2" hint={`Up to ${NAME_MAX} characters, counting spaces.`}>
          <TextInput id="n-name" name="name" defaultValue={name} autoComplete="off" maxLength={60} placeholder="e.g. FAMOUS JET SETTER" aria-describedby="n-name-hint" />
        </Field>
        <Field label="Sire (for ideas)" htmlFor="n-sire"><TextInput id="n-sire" name="sire" defaultValue={sire} autoComplete="off" placeholder="Optional" /></Field>
        <Field label="Dam (for ideas)" htmlFor="n-dam"><TextInput id="n-dam" name="dam" defaultValue={dam} autoComplete="off" placeholder="Optional" /></Field>
        <button type="submit" className={buttonClass("primary", "md", "col-span-2 w-full md:w-auto md:justify-self-start")}><Icon name="search" size={20} />Check name</button>
      </form>

      {!name && !ideas.length && <EmptyState icon="search" title="Type a name to check" body="Add the sire and dam too and you'll get name ideas, each checked against the registry copy." />}

      {name && r && rules && (
        <section aria-labelledby="ans-h" className="grid gap-3">
          <h2 id="ans-h" className="sr-only">Result for {name}</h2>
          {r.state === "error" ? <ErrorState title="The registry copy can't be read right now" body="The rules check below still works. Try again in a minute." />
            : r.state === "missing" ? <p className="rounded-[12px] border border-gold-line bg-gold-soft px-3 py-2">The registry name check isn&apos;t switched on yet. The rules check below still works.</p>
            : (
              <Card className="grid gap-2">
                <p className="text-[14.5px] font-semibold text-muted">{name}</p>
                {exact.length ? (
                  <p className="flex flex-wrap items-center gap-2 text-[19px] font-semibold"><Badge tone="danger">Taken</Badge>Taken in the registry copy: {exact.length} {exact.length === 1 ? "horse" : "horses"}</p>
                ) : (
                  <p className="flex flex-wrap items-center gap-2 text-[19px] font-semibold"><Badge tone="ok">Not found</Badge>Not in the registry copy</p>
                )}
                {exact.length > 0 && <HitList rows={exact} label="Horses with this name" />}
                {!exact.length && <p className="text-[15px] text-muted">Our copy isn&apos;t the official registry and can be weeks behind. The breed association makes the final call.</p>}
              </Card>
            )}
          {close.length > 0 && (
            <Card className="grid gap-2">
              <h3 className="text-[17px]">Close spellings ({close.length})</h3>
              <p className="text-[15px] text-muted">Associations can turn down a name that&apos;s too close to another.</p>
              <HitList rows={close} label="Close spellings" />
            </Card>
          )}
          <Card className="grid gap-2">
            <h3 className="flex flex-wrap items-center gap-2 text-[17px]">{rules.ok ? <Badge tone="ok">Follows the rules</Badge> : <Badge tone="warn">Check the rules</Badge>}<span className="num">{rules.length} of {NAME_MAX} characters</span></h3>
            {rules.problems.length ? <ul className="grid list-disc gap-1 pl-5">{rules.problems.map((p) => <li key={p}>{p}</li>)}</ul> : <p>Letters, numbers and spaces only, {NAME_MAX} characters or fewer.</p>}
            <p className="text-[14.5px] text-muted">These are rules common to the American Quarter Horse Association; other breeds differ. <a href={AQHA} target="_blank" rel="noopener noreferrer">Check with your breed association</a> before you register.</p>
          </Card>
        </section>
      )}

      {ideas.length > 0 && (
        <section aria-labelledby="ideas-h" className="grid gap-2">
          <h2 id="ideas-h" className="text-[19px]">Name ideas from {[sire, dam].filter(Boolean).map((x) => x.toUpperCase()).join(" and ")}</h2>
          <ul className="grid gap-2 sm:grid-cols-2">
            {ideaChecks.map(({ name: n, r: c }) => {
              const taken = c.rows.filter((h) => h.exact).length;
              const p = new URLSearchParams({ name: n });
              if (sire) p.set("sire", sire);
              if (dam) p.set("dam", dam);
              return (
                <li key={n}>
                  <Link href={`/sales/name-check?${p}`} className="flex min-h-14 items-center gap-2 rounded-[14px] border border-line bg-card px-4 py-2 text-ink no-underline hover:bg-side">
                    <span className="min-w-0 flex-1 font-semibold long-text">{n}</span>
                    {c.state !== "ok" ? <Badge>Not checked</Badge> : taken ? <Badge tone="danger">Taken ({taken})</Badge> : <Badge tone="ok">Not found</Badge>}
                  </Link>
                </li>
              );
            })}
          </ul>
          <p className="text-[14.5px] text-muted">Built from words in the sire&apos;s and dam&apos;s names. &quot;Not found&quot; means not in our registry copy; the association decides.</p>
        </section>
      )}
    </div>
  );
}

function HitList({ rows, label }: { rows: NameHit[]; label: string }) {
  return (
    <ul className="divide-y divide-line rounded-[12px] border border-line" aria-label={label}>
      {rows.map((h, i) => (
        <li key={`${h.horse_id}-${i}`} className="flex flex-wrap items-center gap-x-3 px-3 py-2">
          <span className="font-semibold long-text">{h.name}</span>
          <span className="text-[14.5px] text-muted">{[h.breed, h.foaled ? `foaled ${h.foaled.slice(0, 4)}` : null].filter(Boolean).join(" · ")}</span>
          {h.horse_id && <Link href={`/horses/${encodeURIComponent(h.horse_id)}?name=${encodeURIComponent(h.name)}`} className="ml-auto text-[14.5px]">Open<span className="sr-only"> {h.name}</span></Link>}
        </li>
      ))}
    </ul>
  );
}
