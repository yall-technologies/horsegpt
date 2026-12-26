import { notFound } from "next/navigation";
import type { ReactNode } from "react";
import { Tabs } from "@core/ui/tabs";
import { isId } from "../data/form";
import { myBusiness } from "../data/pages";
import type { MyBusiness } from "../domain/types";
import { BizFrame } from "./frame";

const TABS = [["", "Overview"], ["/page", "My page"], ["/asks", "Requests"], ["/jobs", "Jobs"], ["/clients", "Clients"]] as const;
export type ProTab = "" | "page" | "asks" | "jobs" | "clients";

/** One of my businesses by its id, or "not found" for anybody who doesn't run it. */
export async function needBusiness(id: string): Promise<MyBusiness> {
  const b = isId(id) ? await myBusiness(id) : null;
  if (!b) notFound();
  return b;
}
/** The shell around everything a business does for itself. */
export function ProFrame({ b, tab, action, children }: { b: MyBusiness; tab: ProTab; action?: ReactNode; children: ReactNode }) {
  return (
    <BizFrame title={b.name} back={{ href: "/directory/pro", label: "My businesses" }} action={action}>
      <Tabs label={`${b.name} sections`} current={tab} items={TABS.map(([at, label]) => ({ key: at.slice(1), href: `/directory/pro/${b.id}${at}`, label }))} />
      {children}
    </BizFrame>
  );
}
