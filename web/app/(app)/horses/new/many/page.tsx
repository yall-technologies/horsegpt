import type { Metadata } from "next";
import { ManyForm } from "@features/my-horses";
import { findRules } from "@features/my-horses/server";
import { BackLink } from "@/components/entities/bits";
import { PageHeader } from "@core/ui";

export const metadata: Metadata = { title: "Add many horses" };

export default async function ManyHorses() {
  return (
    <div className="mx-auto grid w-full max-w-[720px] gap-5">
      <BackLink href="/horses">Horses</BackLink>
      <PageHeader title="Add many horses" sub="Everything is checked first. If a line has a problem, nothing is saved until it's fixed." />
      <ManyForm most={(await findRules()).bulkMax} />
    </div>
  );
}
