import type { Metadata } from "next";
import { newHorseAudience } from "@/lib/data/horse-privacy";
import { AddHorseForm } from "@features/my-horses";
import { identityRules } from "@features/my-horses/server";
import { ButtonLink, PageHeader } from "@core/ui";

export const metadata: Metadata = { title: "Add a horse" };

export default async function NewHorse() {
  return (
    <div className="mx-auto grid w-full max-w-[640px] gap-5">
      <PageHeader title="Add a horse" sub="Only the name is needed. Fill in the rest any time." />
      <p><ButtonLink href="/horses" variant="secondary" icon="search">It&rsquo;s registered? Look it up first</ButtonLink></p>
      <AddHorseForm back="/horses" seenBy={await newHorseAudience()} colors={(await identityRules()).colors} />
    </div>
  );
}
