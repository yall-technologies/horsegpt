"use server";
import { revalidatePath } from "next/cache";
import { getMe, supabaseServer } from "@core/supabase/server";
import { parseFlyerText } from "../domain/flyer-import";

export type FlyerResult = { ok: true; message: string } | { ok: false; message: string };

export async function saveFlyerAction(_: FlyerResult | null, form: FormData): Promise<FlyerResult> {
  const me = await getMe();
  if (!me) return { ok: false, message: "Sign in first." };
  const text = String(form.get("flyerText") ?? "").trim();
  if (!text) return { ok: false, message: "Paste the flyer text." };
  const parsed = parseFlyerText(text);
  const sb = await supabaseServer();
  const { error } = await sb.from("lane2_flyers").insert({
    producer_id: me.userId, parsed_json: { text, ...parsed }, status: "imported",
  });
  if (error) return { ok: false, message: "The flyer didn't save. Try again." };
  revalidatePath("/showoffice");
  return { ok: true, message: "Flyer imported." };
}
