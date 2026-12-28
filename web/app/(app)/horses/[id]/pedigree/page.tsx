import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ParentForm, compareValue, crossOf, femaleLine, namedPage, recordPage, treeSizes } from "@features/my-horses";
import { AncestorTree, FamilyList, InbreedingCard, loadPedigree, loadSiblings, loadTiedFoals, pedigreeRules } from "@features/my-horses/server";
import { BackLink } from "@/components/entities/bits";
import { PrintButton } from "@/components/riding/print-button";
import { PrintStyles } from "@/components/tools/print-styles";
import { normName } from "@/lib/breeding/inbreeding";
import { getHorse, getHorseAccess } from "@/lib/data/horses";
import { PageHeader } from "@core/ui";

export const metadata: Metadata = { title: "Pedigree" };
const link = "inline-flex min-h-12 items-center underline";

export default async function PedigreePage({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ name?: string; back?: string }> }) {
  const [{ id }, sp, rules] = await Promise.all([params, searchParams, pedigreeRules()]);
  const ref = decodeURIComponent(id);
  const [access, { horse }] = await Promise.all([getHorseAccess(ref), getHorse(ref, sp.name)]);
  if (!horse) notFound();
  const { sizes, depth } = treeSizes(sp.back, rules.first, rules.most);
  const animalId = horse.source === "member" ? access.animalId : null;
  const { byPath, links, problem } = await loadPedigree(horse, animalId, depth);
  const names = new Map([...byPath].flatMap(([p, a]) => (a.ancestor_name ? [[p, a.ancestor_name] as [string, string]] : [])));
  const sire = names.get("S");
  const dam = names.get("D");
  const cross = crossOf(names, depth);
  const [family, tied] = await Promise.all([loadSiblings(ref, sire, dam), animalId ? loadTiedFoals(animalId) : null]);
  const query = (n: number) => `?${new URLSearchParams({ ...(sp.name ? { name: sp.name } : {}), back: String(n) })}`;
  const page = `/horses/${encodeURIComponent(ref)}${sp.name ? `?name=${encodeURIComponent(sp.name)}` : ""}`;
  const line = femaleLine(names);
  const kin = (rows: typeof family.full) => rows.map((f) => ({ href: recordPage(f.horse_id, f.name), name: f.name, year: f.foaled }));
  const call = horse.callName || horse.name;
  const sex = horse.sex?.toLowerCase() ?? "";
  const female = ["mare", "filly"].includes(sex);
  return (
    <div className="mx-auto grid w-full max-w-[1100px] gap-8">
      <PrintStyles />
      <div className="grid gap-4"><BackLink href={page}>Back to the horse</BackLink>
        <PageHeader title={`Pedigree of ${call}`} sub="Every ancestor on file, who shows up twice, and the brothers and sisters." /></div>
      <nav aria-label="Generations" className="flex flex-wrap items-center gap-2">
        {sizes.map((n) => <Link key={n} href={query(n)} aria-current={n === depth ? "true" : undefined} className={`inline-flex min-h-12 items-center rounded-full border px-4 font-semibold no-underline ${n === depth ? "border-teal bg-teal-soft text-ink" : "border-line bg-card text-ink"}`}>{n} generations</Link>)}
        <PrintButton />
        <a href={`/horses/${encodeURIComponent(ref)}/pedigree/picture${query(depth)}`} download className="inline-flex min-h-12 items-center rounded-full border border-line bg-card px-4 font-semibold text-ink no-underline">Download as a picture</a>
      </nav>
      {problem && <p role="alert" className="error-box">{problem} What did load is below.</p>}
      <section aria-labelledby="tree" className="grid gap-3" data-print><h2 id="tree">{horse.name}</h2>
        {names.size ? <AncestorTree byPath={byPath} links={links} shared={new Set(cross?.common.map((c) => c.name) ?? [])} depth={depth} named={rules.named} /> : <p>No ancestors on file yet.{access.canEdit ? " Add the sire and dam below." : ""}</p>}</section>
      {cross ? <InbreedingCard a={cross} known={names.size} all={2 ** (depth + 1) - 2} /> : names.size > 0 && <p>Inbreeding shows once both the sire and the dam are on file.</p>}
      {access.canEdit && animalId && (
        <section aria-labelledby="fill" className="grid gap-3"><h2 id="fill">Fill in or fix an ancestor</h2>
          <p>Pick the real horse and its own pedigree comes along with it.</p>
          <ParentForm animalId={animalId} names={Object.fromEntries(names)} /></section>
      )}
      {line.length > 0 && (
        <section aria-labelledby="female" className="grid gap-2"><h2 id="female">Female family</h2>
          <ol className="flex flex-wrap items-center gap-x-2" data-testid="female-line">{line.map((n, i) => <li key={i}>{i > 0 && <span className="text-muted">out of </span>}<Link href={links.get("D".repeat(i + 1)) ?? (rules.named ? namedPage(n) : `/horses?foals=${encodeURIComponent(n)}`)} className={link}>{n}</Link></li>)}</ol></section>
      )}
      <section aria-labelledby="kin" className="grid gap-4"><h2 id="kin">Brothers and sisters</h2>
        {family.problem && <p role="alert" className="error-box">Registry brothers and sisters didn&rsquo;t load: {family.problem}</p>}
        <FamilyList title="Same sire and dam" rows={kin(family.full)} most={rules.siblings} rest={dam && `/horses?foals=${encodeURIComponent(dam)}`} />
        <FamilyList title="Same dam" rows={kin(family.dam)} most={rules.siblings} rest={dam && `/horses?foals=${encodeURIComponent(dam)}`} />
        {!family.problem && !family.full.length && !family.dam.length && <p className="text-muted">None on file{dam ? ` out of ${dam}` : " until the dam is filled in"}.</p>}
        {sire && family.sireOnly > 0 && <p><Link href={`/horses?foals=${encodeURIComponent(sire)}`} className={link}>{family.sireOnly} more by {sire}</Link></p>}
        {(family.full.length > 0 || family.dam.length > 0) && <p className="text-[15px] text-muted">Found in the registry by the parents&rsquo; names. Two horses can share a name.</p>}
      </section>
      {tied && (tied.failed ? <p role="alert" className="error-box">Its foals in HorseGPT didn&rsquo;t load. Reload the page.</p> : <FamilyList title="Its foals in HorseGPT" rows={tied.rows} most={rules.siblings} note="Their owners named this horse as the parent." />)}
      <section aria-labelledby="next" className="grid gap-2"><h2 id="next">Go further</h2>
        <ul className="flex flex-wrap gap-x-5">
          {(!sex || female || ["stallion", "colt"].includes(sex)) && <li><Link href={`/breeding/plan?${female ? "mn" : "sn"}=${encodeURIComponent(horse.name)}`} className={link}>Try a cross</Link></li>}
          <li><Link href={`/horses/compare?h=${encodeURIComponent(compareValue(ref, horse.name))}`} className={link}>Compare with another horse</Link></li>
          <li><Link href={`/horses?foals=${encodeURIComponent(horse.name)}`} className={link}>All foals in the registry</Link></li>
          {!female && <li><Link href={`/sires?q=${encodeURIComponent(horse.name)}`} className={link}>How its foals have done</Link></li>}
        </ul></section>
    </div>
  );
}
