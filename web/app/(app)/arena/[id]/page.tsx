import { cache } from "react";
import { pageTitle } from "@core/data/page-title";
import { notFound } from "next/navigation";
import { ArenaEditor } from "@/components/riding/arena-editor";
import { NotSwitchedOn } from "@/components/riding/dialog";
import { ErrorState } from "@core/ui/error-state";
import { getLayout } from "@/lib/data/riding";

const readLayout = cache(getLayout);
export const generateMetadata = pageTitle<{ id: string }>("Arena designer", async ({ id }) => (await readLayout(id)).layout?.name);

export default async function ArenaEditPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const { layout, state } = await readLayout(id);
  if (state === "missing") return <NotSwitchedOn what="The arena designer" />;
  if (state === "error") return <ErrorState title="This layout didn't load." body="It may be a weak signal. Reload the page to try again." />;
  if (!layout) notFound();
  const l = { name: layout.name, kind: layout.kind, unit: layout.unit, width: layout.width, length: layout.length, stride: layout.stride, elements: layout.elements };
  return (
    <>
      <h1 className="mb-4 mt-1 long-text">{layout.name}</h1>
      <ArenaEditor key={layout.id} id={layout.id} initial={l} />
    </>
  );
}
