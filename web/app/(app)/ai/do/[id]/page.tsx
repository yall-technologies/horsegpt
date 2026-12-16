import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { AgentCard } from "@/components/agent/agent-card";
import { PageHeader } from "@/components/ui";
import { readAgent } from "../../actions";

export const metadata: Metadata = { title: "AI action" };

// One "do it for me" card on its own page (for links from notifications or the activity log).
export default async function AgentActionPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const row = await readAgent(id);
  if (!row) notFound();
  return (
    <>
      <PageHeader title="AI action" sub={<>Everything HorseGPT&apos;s AI did for you is on <Link href="/ai/activity">AI activity</Link>.</>} />
      <div className="max-w-xl"><AgentCard id={row.id} label={row.summary} initial={row} /></div>
    </>
  );
}
