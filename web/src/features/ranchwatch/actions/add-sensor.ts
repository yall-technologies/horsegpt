"use server";
import { revalidatePath } from "next/cache";
import { getMe, supabaseServer } from "@core/supabase/server";
import { FIELD, SENSOR } from "../config/limits";

export type AddSensorResult = { key?: string; error?: string };

/** Adds a sensor. Its key comes back once and is never kept. */
export async function addSensorAction(_: AddSensorResult, form: FormData): Promise<AddSensorResult> {
  if (!(await getMe())) return { error: "Sign in to add a sensor." };
  const name = String(form.get("name") ?? "").trim();
  const watches = String(form.get("watches") ?? "").trim();
  if (!name || name.length > FIELD.name) return { error: "Give the sensor a name." };
  if (!watches || watches.length > SENSOR.watches) return { error: "Say what it watches, like a gate or a water trough." };
  const { data, error } = await (await supabaseServer()).rpc("sensor_add", { p_barn: String(form.get("barn") ?? "") || null, p_name: name, p_watches: watches });
  if (error) return { error: "It wasn't added. Check your signal and try again." };
  revalidatePath("/connect/cameras");
  return { key: String(data) };
}
