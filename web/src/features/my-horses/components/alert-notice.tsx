import type { ReactNode } from "react";
import { fmtDay } from "@/lib/care-dates";
import { alertWord, type HorseAlert } from "../domain/alert";

/** "Missing. Last seen May 1, 2026 at Sample Creek." Shown on the horse's page and on its tag. */
export function AlertNotice({ alert, name, children }: { alert: HorseAlert; name: string; children?: ReactNode }) {
  return (
    <div role="status" data-testid="alert-notice" className="error-box grid gap-1">
      <p className="text-[18px] font-bold long-text">{alertWord(alert.kind)}: {name}</p>
      <p className="long-text">Last seen {fmtDay(alert.seen_on)}, {alert.place}</p>
      {alert.details && <p className="long-text whitespace-pre-wrap">{alert.details}</p>}
      {children}
    </div>
  );
}
