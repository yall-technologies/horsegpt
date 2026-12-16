import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { BackLink } from "@/components/tools/back-link";
import { DressagePlayer } from "@/components/tools/dressage-player";
import { PageHeader } from "@/components/ui/page-header";
import { testBySlug } from "@/lib/tools/dressage";

export async function generateMetadata({ params }: { params: Promise<{ slug: string }> }): Promise<Metadata> {
  const { slug } = await params;
  return { title: testBySlug(slug)?.title ?? "Dressage practice test" };
}

export default async function DressageTestPage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const t = testBySlug(slug);
  if (!t) notFound();
  return (
    <>
      <BackLink href="/tools/dressage" label="All practice tests" />
      <PageHeader title={t.title} sub={`${t.level}. ${t.about} Not an official test.`} />
      <div className="max-w-3xl"><DressagePlayer test={t} /></div>
    </>
  );
}
