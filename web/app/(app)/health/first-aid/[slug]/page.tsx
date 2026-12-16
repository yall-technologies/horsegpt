import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Icon } from "@/components/ui/icons";
import { PageHeader } from "@/components/ui/page-header";
import { FIRST_AID, FIRST_AID_NOTE, topicBySlug } from "@/lib/first-aid";

export function generateStaticParams() { return FIRST_AID.map((t) => ({ slug: t.slug })); }
export async function generateMetadata({ params }: { params: Promise<{ slug: string }> }): Promise<Metadata> {
  const t = topicBySlug((await params).slug);
  return { title: t ? `First aid: ${t.title}` : "First aid" };
}

export default async function FirstAidTopicPage({ params }: { params: Promise<{ slug: string }> }) {
  const t = topicBySlug((await params).slug);
  if (!t) notFound();
  return (
    <>
      <p className="mt-1"><Link href="/health/first-aid">All first aid guides</Link></p>
      <PageHeader title={t.title} sub={t.short} />
      <div className="grid max-w-3xl gap-6">
        {t.first && <p role="note" className="rounded-[16px] border border-[#E7B8B1] bg-error-soft p-4 text-[19px] font-semibold md:p-5">{t.first}</p>}
        <section aria-labelledby="fa-do">
          <h2 id="fa-do" className="mb-2 text-[19px]">Do now</h2>
          <ol className="grid list-decimal gap-2 pl-5">{t.doNow.map((x) => <li key={x}>{x}</li>)}</ol>
        </section>
        <section aria-labelledby="fa-dont" className="rounded-[16px] border border-line bg-card p-4">
          <h2 id="fa-dont" className="mb-2 text-[19px]">Don&apos;t</h2>
          <ul className="grid list-disc gap-1.5 pl-5">{t.dont.map((x) => <li key={x}>{x}</li>)}</ul>
        </section>
        <section aria-labelledby="fa-call" className="rounded-[16px] border border-[#E7B8B1] bg-error-soft p-4 md:p-5">
          <h2 id="fa-call" className="mb-2 flex items-center gap-2 text-[19px]"><Icon name="alert" className="text-error" />Call your vet now if</h2>
          <ul className="grid list-disc gap-1.5 pl-5">{t.callVet.map((x) => <li key={x}>{x}</li>)}</ul>
        </section>
        <section aria-labelledby="fa-tell">
          <h2 id="fa-tell" className="mb-2 text-[19px]">What to tell the vet</h2>
          <ul className="grid list-disc gap-1.5 pl-5">{t.tellVet.map((x) => <li key={x}>{x}</li>)}</ul>
          <p className="mt-2 text-[14.5px] text-muted">Have the <Link href="/health/first-aid/card">emergency card</Link> open: it holds your vet&apos;s number and your horse&apos;s normal numbers.</p>
        </section>
        {t.parts && (
          <section aria-labelledby="fa-parts">
            <h2 id="fa-parts" className="mb-2 text-[19px]">By where it is</h2>
            <ul className="grid gap-2">{t.parts.map((p) => <li key={p.title} className="rounded-[12px] border border-line bg-card p-3"><span className="font-semibold">{p.title}. </span>{p.lines.join(" ")}</li>)}</ul>
          </section>
        )}
        {t.afterward && (
          <section aria-labelledby="fa-after">
            <h2 id="fa-after" className="mb-2 text-[19px]">Afterward</h2>
            <ul className="grid list-disc gap-1.5 pl-5">{t.afterward.map((x) => <li key={x}>{x}</li>)}</ul>
          </section>
        )}
        <p role="note" className="rounded-[12px] border border-line bg-card p-3 font-semibold">{FIRST_AID_NOTE}</p>
        <section aria-labelledby="fa-src">
          <h2 id="fa-src" className="mb-2 text-[19px]">Sources</h2>
          <ul className="grid list-disc gap-1 pl-5">{t.sources.map((s) => <li key={s.href}><a href={s.href} target="_blank" rel="noopener noreferrer">{s.label}</a>{s.checked ? <span className="text-[14.5px] text-muted"> ({s.checked})</span> : null}</li>)}</ul>
          <p className="mt-2 text-[14.5px] text-muted">{t.sourceNote}</p>
          <p className="mt-1 text-[14.5px] text-muted">Written by HorseGPT in our own words. Your vet has the final word.</p>
        </section>
        <p>Also: <Link href="/health/laminitis">laminitis checklist</Link>, <Link href="/health/alerts">outbreak alerts near you</Link>, <Link href="/health/first-aid/kit">first-aid kit list</Link>.</p>
      </div>
    </>
  );
}
