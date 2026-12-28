import { notFound } from "next/navigation";
import type { ReactNode } from "react";
import { DeskFrame } from "@core/desk/desk-frame";
import { clubFor, type Club } from "../data/club";
import { clubSwitches } from "../data/switches";

export type ClubParams = { params: Promise<{ id: string }> };
export type ClubTab = "home" | "riders" | "meetings" | "dues" | "service" | "camps";
const INSIDE_TABS: readonly ClubTab[] = ["meetings", "camps"];
export const NotInside = () => <p className="notice">Meetings, camps and updates open once a leader says yes to you or your child. Ask on the Riders tab.</p>;
type On = Awaited<ReturnType<typeof clubSwitches>>;
type Props = { id: string; tab: ClubTab; title: string; camps?: boolean; children: (club: Club, on: On) => Promise<ReactNode> };

/** Finds the club for this viewer and draws one of its screens inside the club's tabs. */
export async function ClubFrame({ id, tab, title, camps, children }: Props) {
  const [club, on] = await Promise.all([clubFor(id), clubSwitches()]);
  if (!club) notFound();
  const at = `/clubs/${club.id}`;
  const items = [
    { key: "home", label: "Home", href: at }, { key: "riders", label: "Riders", href: `${at}/riders` },
    { key: "meetings", label: "Meetings", href: `${at}/meetings` }, { key: "dues", label: "Dues", href: `${at}/dues` },
    { key: "service", label: "Service", href: `${at}/service` }, ...(on.camps ? [{ key: "camps", label: "Camps", href: `${at}/camps` }] : []),
  ];
  return (
    <DeskFrame title={title} sub={club.name} back={{ href: "/clubs", label: "My clubs" }} tabs={{ label: "Club", current: tab, items }}>
      {camps && !on.camps ? <p className="notice">This part is switched off right now. What you saved is kept.</p>
        : !club.office && tab !== "home" ? <p className="notice">This group has no club office yet. A leader opens it from the Home tab.</p>
        : club.office && !club.board.inside && INSIDE_TABS.includes(tab) ? <NotInside />
        : await children(club, on)}
    </DeskFrame>
  );
}
