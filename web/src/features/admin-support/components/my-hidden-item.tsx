import { Card } from "@core/ui";
import { hiddenKind, hiddenReason } from "../domain/hidden-reason";
import type { HiddenItem } from "../server/fair-decisions";
import { day } from "./bits";
import { SecondLookAsk } from "./second-look-ask";

const LOOK = {
  open: "You asked for a second look. The answer will show here.",
  kept: "Staff looked again and kept it hidden.",
  put_back: "Staff looked again and put it back up.",
} as const;

export function MyHiddenItem({ item }: { item: HiddenItem }) {
  return (
    <Card className="grid gap-2">
      <h2 className="text-[17px]">{hiddenKind(item.target_kind)}</h2>
      {item.label && <p className="whitespace-pre-wrap long-text" data-no-translate>{item.label}</p>}
      <p>{hiddenReason(item.reason)}</p>
      <p className="flex flex-wrap gap-1 text-[15px] text-muted"><span>Hidden on</span><span className="tabular-nums">{day(item.hidden_at)}</span></p>
      {item.look_status ? (
        <div className="notice grid gap-1">
          <p className="font-semibold">{LOOK[item.look_status]}</p>
          {item.look_answer && <p className="whitespace-pre-wrap long-text" data-no-translate>{item.look_answer}</p>}
        </div>
      ) : item.can_ask ? <SecondLookAsk reportId={item.report_id} />
        : <p className="text-[15px] text-muted">A second look can&rsquo;t be asked for on this one now. If you think it is wrong, email support@horsegpt.com.</p>}
    </Card>
  );
}
