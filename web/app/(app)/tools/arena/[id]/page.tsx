import type { Metadata } from "next";
import { ArenaEditor } from "@/components/tools/arena-editor";
import { BackLink } from "@/components/tools/back-link";
import { EmptyState } from "@/components/ui/empty-state";
import { PageHeader } from "@/components/ui/page-header";
import { getDesign, getUnits } from "@/lib/data/tools";

export const metadata: Metadata = { title: "Arena design" };

export default async function DesignPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const [d, units] = await Promise.all([getDesign(id), getUnits()]);
  if (!d) return <EmptyState className="mt-4" icon="areas" title="That design isn't here" body="It may have been deleted, or the link is wrong." action={{ label: "See your designs", href: "/tools/arena" }} />;
  return (
    <>
      <BackLink href="/tools/arena" label="All designs" />
      <PageHeader title={d.title} sub={`Last saved ${new Date(d.updatedAt).toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" })}.`} />
      <ArenaEditor initial={d} id={d.id} units={units} />
    </>
  );
}
