import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { BackLink } from "../back-link";
import { DressagePlayer } from "../dressage-player";
import { StartTemplate } from "../arena/start-template";
import { PageHeader } from "@core/ui/page-header";
import { testBySlug } from "../../domain/dressage";

export async function dressageTestMetadata({ params }: { params: Promise<{ slug: string }> }): Promise<Metadata> {
  const { slug } = await params;
  return { title: testBySlug(slug)?.title ?? "Dressage practice test" };
}

export async function DressageTestPage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const t = testBySlug(slug);
  if (!t) notFound();
  return (
    <>
      <BackLink href="/tools/dressage" label="All practice tests" />
      <PageHeader title={t.title} sub={<><span>{t.level}</span>. <span>{t.about}</span></>} />
      <div className="grid max-w-3xl gap-4">
        <p className="rounded-[12px] border border-gold-line bg-gold-soft px-4 py-3 font-semibold">This is our own practice test, not an official one.</p>
        <DressagePlayer test={t} />
        <StartTemplate template={t.arena === "20x40" ? "dressage40" : "dressage60"} label="Draw this arena in the designer" />
      </div>
    </>
  );
}
