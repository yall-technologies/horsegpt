import "server-only";
import { liveText } from "@core/policy/live";

/** Whether Admin has phone alerts on. While it's off, no screen offers them, because nothing would be sent. */
export async function phoneAlertsOn(): Promise<boolean> {
  return (await liveText("phone_alerts")).trim().toLowerCase() === "on";
}
