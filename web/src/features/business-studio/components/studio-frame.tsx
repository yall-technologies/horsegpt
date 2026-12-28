import type { ReactNode } from "react";
import { DeskFrame, NoPageYet } from "@core/desk/desk-frame";
import { deskPage, type DeskPage } from "@core/desk/pages";
import { studioSwitches } from "../data/switches";

export type StudioQuery = { searchParams: Promise<{ page?: string; edit?: string }> };
type Key = "board" | "offers" | "counter" | "questions" | "kits";
type On = Awaited<ReturnType<typeof studioSwitches>>;
const HOME = "/business/studio";

/** Finds the page the owner is working for and what is switched on, then draws one studio screen around it. */
export async function StudioFrame({ query, tab, title, sub, needs, children }: { query: { page?: string }; tab: Key; title: string; sub: string; needs?: keyof On; children: (page: DeskPage, on: On) => Promise<ReactNode> }) {
  const [{ page, pages }, on] = await Promise.all([deskPage(query.page), studioSwitches()]);
  if (!page) return <DeskFrame title={title} back={{ href: "/business", label: "Business" }}><NoPageYet what="Owner Studio" /></DeskFrame>;
  const path = tab === "board" ? HOME : `${HOME}/${tab}`, to = (at: string) => `${at}?page=${page.id}`;
  const items = [
    { key: "board", label: "Today", href: to(HOME) },
    ...(on.offers ? [{ key: "offers", label: "Offers", href: to(`${HOME}/offers`) }, { key: "counter", label: "Counter", href: to(`${HOME}/counter`) }] : []),
    ...(on.questions ? [{ key: "questions", label: "Questions", href: to(`${HOME}/questions`) }] : []),
    ...(on.kits ? [{ key: "kits", label: "Print kits", href: to(`${HOME}/kits`) }] : []),
  ];
  return (
    <DeskFrame title={title} sub={sub} back={{ href: "/business", label: "Business" }} tabs={{ label: "Owner Studio", current: tab, items }} which={{ page, pages, path }}>
      {needs && !on[needs] ? <p className="notice">This part is switched off right now. What you saved is kept.</p> : await children(page, on)}
    </DeskFrame>
  );
}
