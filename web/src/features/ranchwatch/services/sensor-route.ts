import "server-only";
import { NextResponse } from "next/server";
import { supabaseService } from "@core/supabase/service";
import { SensorReport } from "../domain/sensor-report";

const BAD = 400;
const UNAUTH = 401;
const UNAVAIL = 503;
const REFUSED = "42501";

/** The door a barn sensor knocks on, with its own key and no member session. 503 tells it to keep its alerts and try again. */
export async function sensorRoute(req: Request) {
  const key = /^Bearer\s+([A-Za-z0-9_-]{20,64})$/i.exec(req.headers.get("authorization") ?? "")?.[1];
  if (!key) return NextResponse.json({ error: "Sensor key required." }, { status: UNAUTH });
  const said = SensorReport.safeParse(await req.json().catch(() => null));
  if (!said.success) return NextResponse.json({ error: "That report can't be read." }, { status: BAD });
  const sb = supabaseService();
  if (!sb) return NextResponse.json({ error: "Sensors aren't switched on here yet." }, { status: UNAVAIL });
  const { data, error } = await sb.rpc("sensor_report", { p_key: key, p_battery: said.data.battery, p_alerts: said.data.alerts });
  if (error?.code === REFUSED) return NextResponse.json({ error: "Unknown sensor key." }, { status: UNAUTH });
  if (error) {
    console.error("[sensor report]", error.message);
    return NextResponse.json({ error: "Try again in a minute." }, { status: UNAVAIL });
  }
  return NextResponse.json(data);
}
