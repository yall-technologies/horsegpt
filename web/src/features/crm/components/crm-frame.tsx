import type { ReactNode } from "react";
import { DeskFrame, NoPageYet } from "@core/desk/desk-frame";
import { deskPage, type DeskPage } from "@core/desk/pages";
import { crmSwitches } from "../data/switches";

type Key = "people" | "new" | "import" | "message";
type On = Awaited<ReturnType<typeof crmSwitches>>;
type Props = { asked?: string; tab: Key; title: string; sub: string; needs?: keyof On; back?: { href: string; label: string }; switcher?: boolean; children: (page: DeskPage, on: On) => Promise<ReactNode> };
const PATHS: Record<Key, string> = { people: "/crm", new: "/crm/new", import: "/crm/import", message: "/crm/message" };
const BUSINESS = { href: "/business", label: "Business" };

/** Finds the page the list belongs to and what is switched on, then draws one screen around it. */
export async function CrmFrame({ asked, tab, title, sub, needs, back = BUSINESS, switcher = true, children }: Props) {
  const [{ page, pages }, on] = await Promise.all([deskPage(asked), crmSwitches()]);
  if (!page) return <DeskFrame title={title} back={BUSINESS}><NoPageYet what="Your contact list" /></DeskFrame>;
  const to = (key: Key) => `${PATHS[key]}?page=${page.id}`;
  const items = [
    { key: "people", label: "People", href: to("people") },
    { key: "new", label: "Add", href: to("new") },
    ...(on.bringIn ? [{ key: "import", label: "Bring in", href: to("import") }] : []),
    ...(on.message ? [{ key: "message", label: "Message", href: to("message") }] : []),
  ];
  return (
    <DeskFrame title={title} sub={sub} back={back} tabs={{ label: "Contact list", current: tab, items }} which={switcher ? { page, pages, path: PATHS[tab] } : undefined}>
      {needs && !on[needs] ? <p className="notice">This part is switched off right now. What you saved is kept.</p> : await children(page, on)}
    </DeskFrame>
  );
}
