import type { Metadata } from "next";
import { GearPage, MachinesPage } from "@features/barn-manager/server";

export const metadata: Metadata = { title: "Tools and machines" };

export default async function Page({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  return <GearPage searchParams={searchParams}><MachinesPage searchParams={searchParams} /></GearPage>;
}
