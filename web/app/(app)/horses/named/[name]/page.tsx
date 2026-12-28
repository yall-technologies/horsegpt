import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { FamilyList, loadNamed, pedigreeRules } from "@features/my-horses/server";
import { BackLink } from "@/components/entities/bits";
import { ButtonLink, EmptyState, PageHeader } from "@core/ui";

export const metadata: Metadata = { title: "A horse named in pedigrees" };
const link = "inline-flex min-h-12 items-center underline";

/** The address can arrive still encoded, and a name may hold a lone percent sign. */
function readName(raw: string): string {
  try { return decodeURIComponent(raw).trim(); } catch { return raw.trim(); }
}

export default async function NamedHorsePage({ params, searchParams }: { params: Promise<{ name: string }>; searchParams: Promise<{ all?: string }> }) {
  const [{ name: raw }, sp, rules] = await Promise.all([params, searchParams, pedigreeRules()]);
  const name = readName(raw);
  if (!name) notFound();
  const q = encodeURIComponent(name);
  if (!rules.named) return (
    <div className="mx-auto grid w-full max-w-[820px] gap-8">
      <EmptyState title="Horse name pages are switched off" body="You can still search for this name." action={{ label: "Search for this name", href: `/horses?q=${q}` }} />
    </div>
  );
  const found = await loadNamed(name);
  const exact = found.hits.filter((h) => h.exact).length;
  const most = (rows: unknown[]) => (sp.all ? rows.length : rules.siblings);
  const foals = found.foalsHere.length + found.foalsRegistry.length;
  return (
    <div className="mx-auto grid w-full max-w-[820px] gap-8">
      <div className="grid gap-4"><BackLink href="/horses">Back to horses</BackLink>
        <PageHeader title={name} sub={exact ? "A horse named in pedigrees." : "A horse named in pedigrees. Nobody has added its own page yet."} /></div>
      <section aria-labelledby="who" className="grid gap-3"><h2 id="who">Is it one of these?</h2>
        {found.hitsHereFailed && <p role="alert" className="error-box">Horses in HorseGPT didn&rsquo;t load. Reload the page to try again.</p>}
        {found.recordsProblem && <p role="alert" className="error-box">Registry records didn&rsquo;t load. Reload the page to try again.</p>}
        {exact === 1 && !found.hitsHereFailed && !found.recordsProblem && <p className="notice">One horse below has exactly this name. Two horses can share a name, so check that it is the same one.</p>}
        {found.hits.length > 0 ? (
          <ul className="grid gap-2" data-testid="named-hits">{found.hits.map((h) => (
            <li key={h.href}><Link href={h.href} className="grid min-h-12 rounded-[12px] border border-line bg-card px-4 py-2 text-ink no-underline hover:bg-side hover:text-ink">
              <span className="font-semibold long-text">{h.name}</span><span className="text-muted">{h.line}</span></Link></li>
          ))}</ul>
        ) : !found.hitsHereFailed && !found.recordsProblem && <p className="text-muted">No horse with this name or one like it.</p>}
      </section>
      <section aria-labelledby="foals" className="grid gap-4" data-testid="named-foals"><h2 id="foals">Its foals</h2>
        {found.foalsHereFailed && <p role="alert" className="error-box">Its foals in HorseGPT didn&rsquo;t load. Reload the page.</p>}
        {found.foalsProblem && <p role="alert" className="error-box">Its foals in the registry didn&rsquo;t load. Reload the page to try again.</p>}
        <FamilyList title="Its foals in HorseGPT" rows={found.foalsHere} most={most(found.foalsHere)} rest={`/horses/named/${q}?all=1`} />
        <FamilyList title="Its foals in the registry" rows={found.foalsRegistry} most={most(found.foalsRegistry)} rest={`/horses?foals=${q}`} />
        {!foals && !found.foalsHereFailed && !found.foalsProblem && <p className="text-muted">No foals on file under this name.</p>}
      </section>
      <section aria-labelledby="next" className="grid justify-items-start gap-3"><h2 id="next">Go further</h2>
        <ul className="flex flex-wrap gap-x-5">
          <li><Link href={`/sires?q=${q}`} className={link}>How its foals have done</Link></li>
          <li><Link href={`/horses?foals=${q}`} className={link}>All foals in the registry</Link></li>
        </ul>
        <ButtonLink href={`/horses/new?name=${q}`} variant="primary">Add this horse to my horses</ButtonLink></section>
    </div>
  );
}
