import type { ReactNode } from "react";
import { db } from "@core/data/db";
import { DoorRow, Rows } from "@core/desk/bits";
import { DeskFrame, NoPageYet } from "@core/desk/desk-frame";
import { deskPage, type DeskPage } from "@core/desk/pages";
import { proDesk } from "../data/desk";
import { proSwitches } from "../data/switches";
import type { Desk } from "../domain/types";
import { WaitingNote } from "./offline/waiting-note";
import { SetupForm } from "./setup-form";

export type ProQuery = { searchParams: Promise<Record<string, string | undefined>> };
type Key = "today" | "horses" | "papers" | "stock" | "setup";
export type ProScreen = { page: DeskPage; desk: Desk; member: string; on: Awaited<ReturnType<typeof proSwitches>> };
type Props = { asked: string | undefined; tab: Key; title: string; sub?: string; path: string; back?: { href: string; label: string }; children: (screen: ProScreen) => Promise<ReactNode> };

const TABS = [["today", "Today", "/pro"], ["horses", "Horses", "/pro/horses"], ["papers", "Papers", "/pro/papers"], ["stock", "Stock", "/pro/stock"], ["setup", "Set-up", "/pro/setup"]] as const;

/** Finds the page this office is for, asks for the set-up first, then draws one screen around it. */
export async function ProFrame({ asked, tab, title, sub, path, back = { href: "/business", label: "Business" }, children }: Props) {
  const [{ page, pages }, on, { userId }] = await Promise.all([deskPage(asked), proSwitches(), db()]);
  if (!page || !userId) return <DeskFrame title={title} back={back}><NoPageYet what="ProDesk" /><Rows label="For horse owners"><DoorRow href="/pro/records" icon="horse" title="Records for my horse" words="Say yes or no when a professional wants to add a visit." /></Rows></DeskFrame>;
  const desk = await proDesk(page.id), set = desk.rows[0];
  const items = TABS.map(([key, label, href]) => ({ key, label, href: `${href}?page=${page.id}` }));
  return (
    <DeskFrame title={title} sub={sub} back={back} tabs={set ? { label: "ProDesk", current: tab, items } : undefined} which={{ page, pages, path }}>
      <WaitingNote member={userId} />
      {desk.state !== "ok" ? <p role="alert" className="error-box">Your office didn&rsquo;t load. Reload the page to try again.</p>
        : set ? await children({ page, desk: set, member: userId, on })
          : <><p className="notice">Set up your office first. It takes a minute, and you can change it later.</p><SetupForm page={page.id} /></>}
    </DeskFrame>
  );
}
