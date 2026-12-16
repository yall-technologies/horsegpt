import type { Metadata } from "next";
import { Crumb } from "@/components/learn/parts";
import { PatternBuilder } from "@/components/learn/pattern-builder";
import { PageHeader } from "@/components/ui/page-header";
import { getPattern } from "@/lib/data/learn";

export const metadata: Metadata = { title: "New pattern" };

export default async function NewPatternPage({ searchParams }: { searchParams: Promise<{ copy?: string }> }) {
  const { copy } = await searchParams;
  const from = copy ? (await getPattern(copy)).pattern : null;
  return (
    <>
      <Crumb href="/learn/patterns" label="Patterns" />
      <PageHeader title={from ? "Copy a pattern" : "New pattern"} sub="Pick the arena, then add each step: where, the gait, and what to do." />
      <PatternBuilder draft={from ? { title: `${from.title} (my copy)`.slice(0, 120), arena: from.arena, discipline: from.discipline, notes: from.notes, steps: from.steps, shared: false } : undefined} />
    </>
  );
}
