import "server-only";
import { me } from "@/lib/data/barn-team";
import { mineOnly } from "@/lib/data/land-rights";
import { getTz } from "@core/config/tz";
import { db } from "@core/data/db";
import { runDoor } from "@core/data/rows";
import { loadRows } from "@core/data/safe";
import { LIST } from "../config/limits";
import { farmPeople } from "./farm-people";
import { COLS, type Alert, type Device } from "./rows";

/** Every device, what needs a look, and what was handled lately. Devices gone quiet are found first, so they are in the list. */
export async function loadHome() {
  const [{ sb }, userId, tz, mine] = await Promise.all([db(), me(), getTz(), mineOnly()]);
  if (!userId) return null;
  const quiet = await runDoor("ranch_quiet_check", {});
  const [devices, open, handled] = await Promise.all([
    loadRows<Device>(sb.from("ranchwatch_devices").select(COLS.device).order("name").limit(LIST.devices)),
    loadRows<Alert>(sb.from("ranchwatch_alerts").select(COLS.alert).or(mine).eq("status", "open").order("created_at", { ascending: false }).limit(LIST.alerts)),
    loadRows<Alert>(sb.from("ranchwatch_alerts").select(COLS.alert).or(mine).eq("status", "acked").order("handled_at", { ascending: false, nullsFirst: false }).limit(LIST.handled)),
  ]);
  return {
    me: userId, tz, now: Date.now(), people: await farmPeople(open.rows), open: open.rows, handled: handled.rows,
    devices: devices.rows.filter((d) => d.status === "active"), retired: devices.rows.filter((d) => d.status !== "active"),
    failed: !quiet.ok || [devices, open, handled].some((r) => r.state === "error"),
  };
}
export type Home = NonNullable<Awaited<ReturnType<typeof loadHome>>>;
