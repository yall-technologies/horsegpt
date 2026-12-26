import { longDate } from "@/lib/care-dates";
import { Card } from "@core/ui/card";
import { moneyText } from "../domain/money";
import type { Visit } from "../domain/types";
import { NOTE_KEYS, NOTE_LABELS } from "../domain/visit-item";

/** A visit as read only words. `office` adds what the owner said, which stays in the office. */
export const VisitSheet = ({ visit: v, horse, office = true }: { visit: Visit; horse: string; office?: boolean }) => (
  <Card className="grid gap-2">
    <h2 className="text-[20px] long-text">{horse}, {longDate(v.visited_on)}</h2>
    {v.work.length > 0 && <p className="long-text"><strong>Work done:</strong> {v.work.join(", ")}</p>}
    {NOTE_KEYS.filter((k) => v[k] && (office || k !== "owner_said")).map((k) => <p key={k} className="whitespace-pre-wrap long-text"><strong>{NOTE_LABELS[k]}:</strong> {v[k]}</p>)}
    {v.charge_cents !== null && <p><strong>Price:</strong> {moneyText(v.charge_cents)}{v.paid_on ? `, paid ${longDate(v.paid_on)}` : ""}</p>}
    {v.next_on && <p><strong>Due back:</strong> {longDate(v.next_on)}</p>}
  </Card>
);
