import type { ReactNode } from "react";
import { EmptyState } from "@core/ui/empty-state";
import { todayOn } from "../data/today-on";

/** Every Today, Calendar and Reminders page sits inside this, so the app_today_reminders switch in Admin closes them all. */
export async function TodayGate({ children }: { children: ReactNode }) {
  if (await todayOn()) return children;
  return (
    <div className="grid grid-cols-1 gap-4">
      <EmptyState icon="clock" title="Today is switched off right now" body="Your dates, reminders and summaries are kept. Check back soon." />
    </div>
  );
}
