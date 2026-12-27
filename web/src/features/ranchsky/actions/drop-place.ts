"use server";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { text, type FormResult } from "@features/travel-hauling/server";
import { dropWeatherPlace } from "../data/weather-places";

export async function dropPlaceAction(_: FormResult, f: FormData): Promise<FormResult> {
  const r = await dropWeatherPlace(text(f, "place"));
  if (!r.ok) return { ok: false, message: r.error };
  revalidatePath("/weather");
  redirect("/weather");
}
