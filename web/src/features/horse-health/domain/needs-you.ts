import type { IconName } from "@core/ui/icons";
import type { Ask } from "../data/asks";
import type { NearAlert } from "./near-alerts";
import type { PaperLine } from "./papers";
import type { PlanView } from "./plan-view";
import { supplyWords } from "./supply.ts";
import type { VetCall } from "./vet-calls";
import { longDate } from "../../../../lib/care-dates.ts";

export type Need = { key: string; icon: IconName; urgent: boolean; title: string; words: string; href: string; go: string };
type Note = { id: string; writer_name: string; health_shares: { animal_id: string } };
const s = (n: number) => (n === 1 ? "" : "s");

const CALL: Record<VetCall["what"], { said: string; href: (id: string) => string; go: string }> = {
  vitals: { said: "Vitals", href: (id) => `/care/${id}#vitals`, go: "See the numbers" },
  laminitis: { said: "Laminitis check", href: (id) => `/health/laminitis?horse=${id}#lam-hist`, go: "See the check" },
  feet: { said: "Foot check", href: (id) => `/health/laminitis?horse=${id}#lam-feet`, go: "See the check" },
};

/** What needs the member now, the urgent ones first. Pure, unit-tested in tests/unit/horse-health-home.test.mjs. */
export function needsYou(o: { papers: ReadonlyMap<string, PaperLine[]>; calls: VetCall[]; plans: PlanView[]; asks: Ask[]; notes: Note[]; alerts: NearAlert[]; names: ReadonlyMap<string, string> }): Need[] {
  const open = o.plans.filter((p) => !p.finished), counted = new Set<string>();
  const calls = o.calls.map((c): Need => ({ key: c.key, icon: "alert", urgent: true, title: `${o.names.get(c.horseId)}: call your vet`, words: `${CALL[c.what].said} saved on ${longDate(c.on)}.`, href: CALL[c.what].href(c.horseId), go: CALL[c.what].go }));
  const positive = [...o.papers].flatMap(([id, lines]) => lines.filter((l) => l.state === "positive").map((l): Need => ({ key: `coggins-${id}`, icon: "alert", urgent: true, title: `${o.names.get(id)}: positive Coggins test`, words: l.words, href: `/health/papers/${id}`, go: "See the paper" })));
  const missed = open.filter((p) => p.missed > 0).map((p): Need => ({ key: `missed-${p.id}`, icon: "clock", urgent: true, title: `${p.horseName}: ${p.missed} missed dose${s(p.missed)} of ${p.drug}`, words: "Never give two at once to catch up. Ask your vet if you aren't sure.", href: `/health/medicine#plan-${p.id}`, go: "Open the plan" }));
  const alerts = o.alerts.map((a): Need => ({ key: `alert-${a.id}`, icon: "alert", urgent: true, title: `${a.disease}: ${a.where.toLowerCase()}`, words: `${a.title}. Reported by ${a.sourceName}.`, href: "/health/alerts", go: "See the report" }));
  const refills = open.filter((p) => p.supply?.low && !counted.has(p.count.planId) && counted.add(p.count.planId)).map((p): Need => ({ key: `refill-${p.id}`, icon: "file", urgent: false, title: `${p.horseName}: refill ${p.drug}`, words: p.supply ? supplyWords(p.supply) : "", href: `/health/medicine#plan-${p.id}`, go: "Open the plan" }));
  const asks = o.asks.filter((a) => !a.mine && a.status === "waiting").map((a): Need => ({ key: `ask-${a.id}`, icon: "shield", urgent: false, title: `${a.asker} asked to see ${a.horse}'s records`, words: "You pick yes or no.", href: "/health/asks", go: "Answer" }));
  const notes = o.notes.filter((n) => o.names.has(n.health_shares.animal_id)).map((n): Need => ({ key: `note-${n.id}`, icon: "doc", urgent: false, title: `A note came back about ${o.names.get(n.health_shares.animal_id)}`, words: `From ${n.writer_name}. Read it, then put it on the horse.`, href: `/care/${n.health_shares.animal_id}/report#links`, go: "Read it" }));
  return [...calls, ...positive, ...missed, ...alerts, ...refills, ...asks, ...notes];
}
