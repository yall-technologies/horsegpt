import type { Metadata } from "next";
import { newHorseAudience } from "@/lib/data/horse-privacy";
import { AddHorseForm, NAME_MAX } from "@features/my-horses";
import { identityRules } from "@features/my-horses/server";
import { ButtonLink, PageHeader } from "@core/ui";

export const metadata: Metadata = { title: "Add a horse" };

export default async function NewHorse({ searchParams }: { searchParams: Promise<{ name?: string }> }) {
  const { name } = await searchParams;
  const typed = typeof name === "string" ? name.slice(0, NAME_MAX) : "";
  return (
    <div className="mx-auto grid w-full max-w-[640px] gap-5">
      <PageHeader title="Add a horse" sub="Only the name is needed. Fill in the rest any time." />
      <p className="flex flex-wrap gap-2">
        <ButtonLink href="/horses" variant="secondary" icon="search">It&rsquo;s registered? Look it up first</ButtonLink>
        <ButtonLink href="/chat?attach=1" variant="secondary" icon="camera">Take a photo of its papers</ButtonLink>
      </p>
      <AddHorseForm back="/horses" start={typed ? { name: typed } : undefined} seenBy={await newHorseAudience()} colors={(await identityRules()).colors} />
    </div>
  );
}
