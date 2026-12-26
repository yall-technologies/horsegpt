import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { ArenaEditor } from "../arena/arena-editor";
import { NotSwitchedOn } from "@/components/riding/dialog";
import { ErrorState } from "@core/ui/error-state";
import { getLayout } from "../../data/arena-layouts";

export const arenaEditMetadata: Metadata = { title: "Arena designer" };

export async function ArenaEditPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const { layout, state } = await getLayout(id);
  if (state === "missing") return <NotSwitchedOn what="The arena designer" />;
  if (state === "error") return <ErrorState title="This layout didn't load." body="It may be a weak signal. Reload the page to try again." />;
  if (!layout) notFound();
  return (
    <>
      <h1 className="mb-4 mt-1 long-text">{layout.name}</h1>
      <ArenaEditor key={layout.id} saved={layout} />
    </>
  );
}
