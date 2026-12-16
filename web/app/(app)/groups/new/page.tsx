import Link from "next/link";
import type { Metadata } from "next";
import { myOwnedHorses } from "@/lib/data/groups";
import { Icon, PageHeader } from "@/components/ui";
import { NewGroupForm } from "@/components/groups/forms";

export const metadata: Metadata = { title: "Start a group" };

export default async function NewGroupPage() {
  const horses = await myOwnedHorses();
  return (
    <div className="mx-auto max-w-[680px]">
      <Link href="/groups" className="mb-1 inline-flex min-h-12 items-center gap-1 font-semibold"><Icon name="chevronLeft" size={18} />Groups</Link>
      <PageHeader title="Start a group" sub="A club, team, riding group, horse owners group, rescue or therapy program." />
      <NewGroupForm horses={horses.rows} />
    </div>
  );
}
