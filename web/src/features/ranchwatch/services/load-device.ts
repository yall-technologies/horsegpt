import "server-only";
import { landRights } from "@/lib/data/land-rights";
import { getTz } from "@core/config/tz";
import { db } from "@core/data/db";
import { loadRows } from "@core/data/safe";
import { isUuid } from "@core/forms/read";
import { readLiveFlag } from "@core/policy/live-flag";
import { LIST } from "../config/limits";
import { farmPeople } from "./farm-people";
import { loadChoices } from "./load-choices";
import { loadRules } from "./load-rules";
import { COLS, type Alert, type Device, type Reading } from "./rows";

/** One device with its newest readings and its alerts. Null when it isn't there or isn't the member's to see. */
export async function loadDevice(id: string) {
  if (!isUuid(id)) return null;
  const [{ sb }, tz, rules, rights, gadgets] = await Promise.all([db(), getTz(), loadRules(), landRights(), readLiveFlag("ranch_gadget_posts")]);
  const [device, readings, alerts, choices] = await Promise.all([
    loadRows<Device>(sb.from("ranchwatch_devices").select(COLS.device).eq("id", id).limit(1)),
    loadRows<Reading>(sb.from("ranchwatch_readings").select(COLS.reading).eq("device_id", id).order("read_at", { ascending: false }).limit(rules.shown)),
    loadRows<Alert>(sb.from("ranchwatch_alerts").select(COLS.alert).eq("device_id", id).order("created_at", { ascending: false }).limit(LIST.handled)),
    loadChoices(),
  ]);
  const d = device.rows[0];
  if (!d) return null;
  const open = alerts.rows.filter((a) => a.status === "open");
  return {
    d, tz, now: Date.now(), gadgets, choices, me: rights.me ?? "", mayEdit: rights.may(d), runs: rights.runs(d), readings: readings.rows, open, handled: alerts.rows.filter((a) => a.status !== "open"),
    people: await farmPeople(open), failed: readings.state === "error" || alerts.state === "error",
  };
}
export type OneDevice = NonNullable<Awaited<ReturnType<typeof loadDevice>>>;
