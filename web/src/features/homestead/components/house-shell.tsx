import type { ReactNode } from "react";
import Link from "next/link";
import { AppSwitch } from "@core/ui/app-switch";
import { PageHeader } from "@core/ui/page-header";
import { Tabs } from "@core/ui/tabs";
import { loadHouse, type House } from "../services/load-house";
import { Asks, Shut, StartHome } from "./start-home";

export type HomeProps = { searchParams: Promise<{ home?: string }> };
type Tab = "home" | "lists" | "meals" | "chores" | "dates" | "people";
const TABS: { key: Tab; label: string; path: string }[] = [
  { key: "home", label: "This week", path: "" }, { key: "lists", label: "Lists", path: "/lists" }, { key: "meals", label: "Meals", path: "/meals" }, { key: "chores", label: "Chores", path: "/chores" }, { key: "dates", label: "Dates and rides", path: "/dates" }, { key: "people", label: "People", path: "/people" },
];
/** The address of a household screen, keeping the picked household when the member has more than one. */
export const homeHref = (h: Pick<House, "here" | "others">, path = "") => `/homestead${path}${h.others.length ? `?home=${h.here.id}` : ""}`;
async function Inside({ asked, tab, children }: { asked: string | null; tab: Tab; children: (h: House) => Promise<ReactNode> }) {
  const h = await loadHouse(asked);
  if (!h) return null;
  const { here } = h;
  if (!here) {
    return <div className="mx-auto grid max-w-3xl grid-cols-[minmax(0,1fr)] gap-6"><PageHeader title="Homestead" sub="One place for your household: lists, meals, chores, dates and rides." />
      {h.failed && <p role="alert" className="error-box">Part of this page didn&apos;t load. Reload to try again.</p>}<Shut ids={h.shut} /><Asks asks={h.asks} /><StartHome first={h.asks.length + h.shut.length === 0} /></div>;
  }
  const house: House = { ...h, here };
  return (
    <div className="mx-auto grid max-w-3xl grid-cols-[minmax(0,1fr)] gap-6">
      <div><PageHeader title={here.place_label} sub="Homestead" /><Tabs label="Homestead" items={TABS.map((t) => ({ key: t.key, label: t.label, href: homeHref(house, t.path) }))} current={tab} /></div>
      {h.others.length > 0 && <p><span className="text-muted">Your other households:</span> {h.others.map((o) => <Link key={o.id} href={`/homestead?home=${o.id}`} className="mr-3 inline-flex min-h-12 items-center font-semibold underline long-text">{o.place_label}</Link>)}</p>}
      {h.failed && <p role="alert" className="error-box">Part of this page didn&apos;t load. Reload to try again.</p>}
      <Shut ids={h.shut} />
      <Asks asks={h.asks} />
      {await children(house)}
    </div>
  );
}
/** Every household screen: the Admin switch, the household being looked at, its tabs, and what the screen adds. */
export async function HouseShell({ searchParams, tab, children }: HomeProps & { tab: Tab; children: (h: House) => Promise<ReactNode> }) {
  const { home } = await searchParams;
  return <AppSwitch on="app_homestead" name="Homestead">{() => <Inside asked={home ?? null} tab={tab}>{children}</Inside>}</AppSwitch>;
}
