import type { Metadata } from "next";
import { PageHeader } from "@core/ui/page-header";
import { PageLinks } from "../components/ride/page-links";
import { loadRideRules } from "../data/load-rules";
import { ridePagesOn } from "../domain/ride-pages";

export const moreMetadata: Metadata = { title: "More riding" };

export async function MorePage() {
  const { on } = await loadRideRules();
  return (
    <>
      <PageHeader title="More riding" sub="Everything else you can do with your rides." />
      <PageLinks pages={ridePagesOn(on).filter((p) => !p.tab)} />
    </>
  );
}
