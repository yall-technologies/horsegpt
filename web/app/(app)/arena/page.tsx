import type { Metadata } from "next";
import { LayoutList, NewLayout } from "@/components/riding/arena-list";
import { NotSwitchedOn } from "@/components/riding/dialog";
import { ErrorState } from "@/components/ui/error-state";
import { PageHeader } from "@/components/ui/page-header";
import { listLayouts } from "@/lib/data/riding";

export const metadata: Metadata = { title: "Arena designer" };

export default async function ArenaListPage() {
  const layouts = await listLayouts();
  return (
    <>
      <PageHeader title="Arena and course designer" sub="Draw your arena, set barrels, jumps, poles and cones, and see the distances and strides between them." />
      {layouts.state === "missing" ? <NotSwitchedOn what="The arena designer" /> : (
        <div className="grid gap-6">
          <section aria-labelledby="h-new"><h2 id="h-new" className="mb-3">Start a new layout</h2><NewLayout /></section>
          <section aria-labelledby="h-saved">
            <h2 id="h-saved" className="mb-3">Your layouts</h2>
            {layouts.state === "error" ? <ErrorState title="Your layouts didn't load." body="It may be a weak signal. Reload the page to try again." /> : <LayoutList layouts={layouts.rows} />}
          </section>
        </div>
      )}
    </>
  );
}
