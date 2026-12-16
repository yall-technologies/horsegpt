import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { ArenaEditor } from "@/components/riding/arena-editor";
import { NotSwitchedOn } from "@/components/riding/dialog";
import { ErrorState } from "@/components/ui/error-state";
import { getLayout } from "@/lib/data/riding";

export const metadata: Metadata = { title: "Arena designer" };

export default async function ArenaEditPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const { layout, state } = await getLayout(id);
  if (state === "missing") return <NotSwitchedOn what="The arena designer" />;
  if (state === "error") return <ErrorState title="This layout didn't load." body="It may be a weak signal. Reload the page to try again." />;
  if (!layout) notFound();
  const l = { name: layout.name, kind: layout.kind, unit: layout.unit, width: layout.width, length: layout.length, stride: layout.stride, elements: layout.elements };
  return (
    <>
      <h1 className="mb-4 mt-1 long-text">{layout.name}</h1>
      <ArenaEditor key={layout.updatedAt} id={layout.id} initial={l} />
    </>
  );
}
