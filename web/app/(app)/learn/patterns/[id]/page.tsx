import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { deletePatternAction } from "@/app/(app)/learn/actions";
import { ActionButton } from "@/components/learn/action-button";
import { Crumb, LoadFailed } from "@/components/learn/parts";
import { PatternPlayer } from "@/components/learn/pattern-player";
import { Badge } from "@/components/ui/badge";
import { ButtonLink } from "@/components/ui/button";
import { PageHeader } from "@/components/ui/page-header";
import { getPattern } from "@/lib/data/learn";
import { ARENAS } from "@/lib/learn/arena";

export async function generateMetadata({ params }: { params: Promise<{ id: string }> }): Promise<Metadata> {
  const { pattern } = await getPattern((await params).id);
  return { title: pattern?.title ?? "Pattern" };
}

export default async function PatternPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const { pattern, state } = await getPattern(id);
  if (state === "error") return <><Crumb href="/learn/patterns" label="Patterns" /><LoadFailed what="This pattern" /></>;
  if (!pattern) notFound();
  return (
    <>
      <Crumb href="/learn/patterns" label="Patterns" />
      <PageHeader title={pattern.title}
        sub={<span className="flex flex-wrap items-center gap-1.5">{ARENAS.find((a) => a.kind === pattern.arena)?.label}
          {pattern.sample && <Badge tone="sample">Sample we wrote, not an official test</Badge>}{pattern.mine && pattern.shared && <Badge tone="teal">Shared</Badge>}</span>}
        action={<div className="flex flex-wrap gap-2">
          {pattern.mine ? <ButtonLink href={`/learn/patterns/${pattern.id}/edit`} icon="pencil">Edit</ButtonLink> : <ButtonLink href={`/learn/patterns/new?copy=${pattern.id}`} icon="copy">Make my own copy</ButtonLink>}
        </div>} />
      {pattern.notes && <p className="mb-4 max-w-prose text-muted">{pattern.notes}</p>}
      {pattern.steps.length ? <PatternPlayer kind={pattern.arena} steps={pattern.steps} title={pattern.title} /> : <p>This pattern has no steps yet.</p>}
      {pattern.mine && <div className="mt-6"><ActionButton run={deletePatternAction.bind(null, pattern.id)} label="Remove pattern" icon="trash" confirm="Tap again to remove" variant="danger" then="/learn/patterns" /></div>}
    </>
  );
}
