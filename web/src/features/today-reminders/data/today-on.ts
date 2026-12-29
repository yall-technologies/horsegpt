import "server-only";
import { readLiveFlag } from "@core/policy/live-flag";

/** Is Today on? Admin's app_today_reminders switch. Missing or off keeps the app closed. */
export const todayOn = () => readLiveFlag("app_today_reminders");
export const OFF_NOTE = "Today is switched off right now. Everything you saved is kept.";
