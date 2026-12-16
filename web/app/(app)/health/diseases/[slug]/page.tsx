import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { PageHeader } from "@/components/ui/page-header";
import { DISEASES, TRAVEL_NOTE, diseaseBySlug } from "@/lib/outbreak";

export function generateStaticParams() { return DISEASES.map((d) => ({ slug: d.slug })); }
export async function generateMetadata({ params }: { params: Promise<{ slug: string }> }): Promise<Metadata> {
  const d = diseaseBySlug((await params).slug);
  return { title: d ? d.name : "Horse disease" };
}

function Block({ id, title, items }: { id: string; title: string; items: string[] }) {
  return (
    <section aria-labelledby={id}>
      <h2 id={id} className="mb-2 text-[19px]">{title}</h2>
      <ul className="grid list-disc gap-1.5 pl-5">{items.map((x) => <li key={x}>{x}</li>)}</ul>
    </section>
  );
}

export default async function DiseasePage({ params }: { params: Promise<{ slug: string }> }) {
  const d = diseaseBySlug((await params).slug);
  if (!d) notFound();
  return (
    <>
      <p className="mt-1"><Link href="/health/diseases">All diseases</Link> · <Link href="/health/alerts">Outbreak alerts</Link></p>
      <PageHeader title={d.name} sub={d.also} />
      <div className="grid max-w-3xl gap-6">
        <p role="note" className="rounded-[16px] border border-[#E7B8B1] bg-error-soft p-4 font-semibold">{d.vetNow}</p>
        <Block id="d-signs" title="Signs" items={d.signs} />
        <Block id="d-spread" title="How it spreads" items={d.spread} />
        <Block id="d-vax" title="Vaccine" items={d.vaccine} />
        <Block id="d-q" title="Quarantine steps" items={d.quarantine} />
        <Block id="d-travel" title="Travel" items={d.travel} />
        <p className="text-[14.5px] text-muted">{TRAVEL_NOTE}</p>
        {d.gaps && <p className="rounded-[12px] border border-gold-line bg-gold-soft p-3">{d.gaps}</p>}
        <section aria-labelledby="d-src">
          <h2 id="d-src" className="mb-2 text-[19px]">Sources</h2>
          <ul className="grid list-disc gap-1 pl-5">{d.sources.map((s) => <li key={s.href}><a href={s.href} target="_blank" rel="noopener noreferrer">{s.label}</a> <span className="text-[14.5px] text-muted">({s.checked})</span></li>)}</ul>
          <p className="mt-2 text-[14.5px] text-muted">Written by HorseGPT in our own words. Your vet and your state animal health office have the final word.</p>
        </section>
      </div>
    </>
  );
}
