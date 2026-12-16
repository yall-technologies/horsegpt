import type { Metadata } from "next";
import { ArenaEditor } from "@/components/tools/arena-editor";
import { BackLink } from "@/components/tools/back-link";
import { PageHeader } from "@/components/ui/page-header";
import { getUnits } from "@/lib/data/tools";
import { PRESETS, presetByKey } from "@/lib/tools/arena";

export const metadata: Metadata = { title: "New arena design" };

export default async function NewDesign({ searchParams }: { searchParams: Promise<{ preset?: string }> }) {
  const { preset } = await searchParams;
  const p = presetByKey(preset ?? "") ?? PRESETS[PRESETS.length - 1];
  const units = await getUnits();
  return (
    <>
      <BackLink href="/tools/arena" label="All designs" />
      <PageHeader title={`New: ${p.title}`} sub={p.about} />
      <ArenaEditor initial={p.build()} id={null} units={units} />
    </>
  );
}
