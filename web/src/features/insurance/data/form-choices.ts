import "server-only";
import { liveNumbers } from "@core/policy/live";
import { readLiveFlag } from "@core/policy/live-flag";
import type { Book, HorseChoice } from "@features/money";
import { horseChoices } from "@features/money/server";
import type { Choice } from "../domain/policy";
import type { Agent } from "../domain/quote";
import { agentsById, insuranceAgents } from "./agents";
import { coverChoices } from "./choices";
import { myPapers } from "./papers";

export type FormChoices = { kinds: Choice[]; covers: Choice[]; horses: HorseChoice[]; agents: Agent[]; papers: { id: string; title: string }[]; usualHours: number; badge: boolean; badgeStart: boolean; reader: boolean };

/** Everything the policy form lets a member pick from. now: what the policy already has, so an older pick stays in its list. */
export async function formChoices(book: Book, now?: { agentPageId: string | null; paperId: string | null }): Promise<FormChoices> {
  const [lists, horses, agents, kept, papers, numbers, badge, badgeStart, reader] = await Promise.all([
    coverChoices(), horseChoices(book.barnId), insuranceAgents(), agentsById(now?.agentPageId ? [now.agentPageId] : []), myPapers(now?.paperId),
    liveNumbers(["insurance_notice_hours"] as const), readLiveFlag("insurance_badge"), readLiveFlag("insurance_badge_default"), readLiveFlag("insurance_paper_read"),
  ]);
  const old = [...kept.values()].filter((a) => !agents.some((x) => x.id === a.id));
  return { ...lists, horses, agents: [...agents, ...old], papers: papers.map(({ id, title }) => ({ id, title })), usualHours: numbers.insurance_notice_hours, badge, badgeStart, reader };
}
