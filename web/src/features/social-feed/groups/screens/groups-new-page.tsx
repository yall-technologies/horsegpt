import { socialLimits } from "../../config/limits";
import Link from "next/link";
import type { Metadata } from "next";
import { myOwnedHorses } from "../groups-data";
import { Icon, PageHeader } from "@core/ui";
import { NewGroupForm } from "../forms";

export const groupsNewMetadata: Metadata = { title: "Start a group" };

export async function GroupsNewScreen() {
  const L = await socialLimits();
  const horses = await myOwnedHorses();
  return (
    <div className="mx-auto max-w-[680px]">
      <Link href="/groups" className="mb-1 inline-flex min-h-12 items-center gap-1 font-semibold"><Icon name="chevronLeft" size={18} />Groups</Link>
      <PageHeader title="Start a group" sub="A club, team, riding group, horse owners group, rescue or therapy program." />
      <NewGroupForm horses={horses.rows} nameMax={L.social_group_name_max} aboutMax={L.social_group_about_max} />
    </div>
  );
}
