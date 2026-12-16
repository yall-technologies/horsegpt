import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Crumb, LoadFailed } from "@/components/learn/parts";
import { PatternBuilder } from "@/components/learn/pattern-builder";
import { PageHeader } from "@/components/ui/page-header";
import { getPattern } from "@/lib/data/learn";

export const metadata: Metadata = { title: "Edit pattern" };

export default async function EditPatternPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const { pattern, state } = await getPattern(id);
  if (state === "error") return <><Crumb href="/learn/patterns" label="Patterns" /><LoadFailed what="This pattern" /></>;
  if (!pattern || !pattern.mine) notFound();
  return (
    <>
      <Crumb href={`/learn/patterns/${pattern.id}`} label={pattern.title} />
      <PageHeader title="Edit pattern" />
      <PatternBuilder draft={pattern} />
    </>
  );
}
