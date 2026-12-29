import "server-only";
import { appSwitch } from "@core/switches/app-switch";
import type { ActionResult } from "@/components/community/action-form";

/** Is Race picks on? The app_racing_fan switch in Admin. The database asks the same switch itself (horsegpt.race_on), so this only decides what a member is told. */
export const raceOn = () => appSwitch("app_racing_fan");
export const OFF_NOTE = "Race picks is switched off right now. Everything you saved is kept.";
export const OFF: ActionResult = { ok: false, message: OFF_NOTE };
