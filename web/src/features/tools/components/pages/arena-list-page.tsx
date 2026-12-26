import type { Metadata } from "next";
import { LayoutList, NewLayout } from "../arena/arena-list";
import { NotSwitchedOn } from "@/components/riding/dialog";
import { ErrorState } from "@core/ui/error-state";
import { PageHeader } from "@core/ui/page-header";
import { listLayouts } from "../../data/arena-layouts";
import { NUMBER_SETTINGS } from "../../config/tools-settings";
import { loadToolsRules } from "../../services/load-tools-rules";

export const arenaListMetadata: Metadata = { title: "Arena designer" };

export async function ArenaListPage() {
  // Read up to the highest the setting can ever be, so lowering it never hides a saved layout.
  const [layouts, { layoutsMax }] = await Promise.all([listLayouts(NUMBER_SETTINGS.tools_layouts_max.max), loadToolsRules()]);
  const full = layouts.rows.length >= layoutsMax;
  return (
    <>
      <PageHeader title="Arena and course designer" sub="Draw your arena, set barrels, jumps, poles and cones, and see the distances and strides between them." />
      {layouts.state === "missing" ? <NotSwitchedOn what="The arena designer" /> : (
        <div className="grid gap-6">
          <section aria-labelledby="h-new">
            <h2 id="h-new" className="mb-3">Start a new layout</h2>
            {full && <p role="status" className="mb-3 rounded-[12px] border border-gold-line bg-gold-soft px-3 py-2"><span>You have as many layouts as you can keep. Delete one to start another. The most is</span> <span>{layoutsMax}</span></p>}
            <NewLayout full={full} />
          </section>
          <section aria-labelledby="h-saved">
            <h2 id="h-saved" className="mb-3">Your layouts</h2>
            {layouts.state === "error" ? <ErrorState title="Your layouts didn't load." body="It may be a weak signal. Reload the page to try again." /> : <LayoutList layouts={layouts.rows} full={full} />}
          </section>
        </div>
      )}
    </>
  );
}
