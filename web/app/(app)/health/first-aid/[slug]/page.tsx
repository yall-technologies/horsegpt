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
        <section aria-labelledby="fa-call" className="rounded-[16px] border border-[#E7B8B1] bg-error-soft p-4 md:p-5">
          <h2 id="fa-call" className="mb-2 flex items-center gap-2 text-[19px]"><Icon name="alert" className="text-error" />Call your vet now if</h2>
          <ul className="grid list-disc gap-1.5 pl-5">{t.callNow.map((x) => <li key={x}>{x}</li>)}</ul>
        </section>
        <section aria-labelledby="fa-do">
          <h2 id="fa-do" className="mb-2 text-[19px]">What to do</h2>
          <ol className="grid list-decimal gap-2 pl-5">{t.steps.map((x) => <li key={x}>{x}</li>)}</ol>
        </section>
        <section aria-labelledby="fa-dont">
          <h2 id="fa-dont" className="mb-2 text-[19px]">What not to do</h2>
          <ul className="grid list-disc gap-1.5 pl-5">{t.dont.map((x) => <li key={x}>{x}</li>)}</ul>
        </section>
        {t.watch && (
          <section aria-labelledby="fa-watch">
            <h2 id="fa-watch" className="mb-2 text-[19px]">Afterward</h2>
            <ul className="grid list-disc gap-1.5 pl-5">{t.watch.map((x) => <li key={x}>{x}</li>)}</ul>
          </section>
        )}
        <p role="note" className="rounded-[12px] border border-line bg-card p-3 font-semibold">{FIRST_AID_NOTE}</p>
        <section aria-labelledby="fa-src">
          <h2 id="fa-src" className="mb-2 text-[19px]">Sources and more reading</h2>
          <ul className="grid list-disc gap-1 pl-5">{t.sources.map((s) => <li key={s.href}><a href={s.href} target="_blank" rel="noopener noreferrer">{s.label}</a></li>)}</ul>
          <p className="mt-2 text-[14.5px] text-muted">Written by HorseGPT in our own words. Your vet has the final word.</p>
        </section>
        <p>Also: <Link href="/health/laminitis">laminitis checklist</Link>, <Link href="/health/alerts">outbreak alerts near you</Link>.</p>
      </div>
    </>
  );
}
