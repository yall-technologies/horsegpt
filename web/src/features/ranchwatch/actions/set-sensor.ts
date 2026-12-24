"use server";
import { revalidatePath } from "next/cache";
import { getMe, supabaseServer } from "@core/supabase/server";

/** "take" says you are on it, so the crew isn't called. "remove" switches the sensor's key off and keeps what it reported. */
export async function setSensorAction(_: string | null, form: FormData): Promise<string | null> {
  if (!(await getMe())) return "Sign in again to do that.";
  const { error } = await (await supabaseServer()).rpc("sensor_set", { p_sensor: String(form.get("sensor") ?? ""), p_do: String(form.get("do") ?? "") });
  if (error) return "That didn't save. Check your signal and try again.";
  revalidatePath("/connect/cameras");
  return null;
}
