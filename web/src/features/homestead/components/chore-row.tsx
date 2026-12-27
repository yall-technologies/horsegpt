import { ActionForm } from "@/components/community/action-form";
import { Due } from "@/components/land/day-words";
import { Facts } from "@/components/land/facts";
import { dollars } from "@core/forms/show";
import { choreDone } from "../actions/chore-done";
import { choreOk } from "../actions/chore-ok";
import type { House } from "../services/load-house";
import type { Chore } from "../services/rows";
import { CARD, Remove } from "./bits";

/** One chore: who does it, when, what it pays, and the button for where it stands. `checks` is true when the member answers for whoever did it. */
export function ChoreRow({ c, h, checks = false, full = false }: { c: Chore; h: House; checks?: boolean; full?: boolean }) {
  const mine = h.adult || c.person_id === null || c.person_id === h.self?.id;
  return (
    <li className={CARD}>
      <p className="text-[17px] font-semibold long-text">{c.title}</p>
      <p className="text-[15px] text-muted long-text"><Facts parts={[c.person_id && h.nameOf.get(c.person_id), <Due key="due" on={c.due_on} today={h.today} />, c.allowance_cents !== null && dollars(c.allowance_cents), full && c.every_days !== null && <><span>Every so many days:</span> <span>{c.every_days}</span></>]} /></p>
      {c.done_at === null ? mine && <ActionForm action={choreDone} submit="Done" variant="secondary" hidden={{ id: c.id }} /> : (
        checks ? <div className="flex flex-wrap gap-2"><ActionForm action={choreOk} submit="Looks good, pay it" hidden={{ id: c.id, yes: "1" }} /><ActionForm action={choreOk} submit="Not done yet" variant="secondary" hidden={{ id: c.id }} /></div>
          : <p className="font-semibold">Done, waiting to be checked</p>
      )}
      {full && h.adult && <Remove id={c.id} what="chore" />}
    </li>
  );
}
