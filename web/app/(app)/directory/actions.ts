"use server";
import { revalidatePath } from "next/cache";
import { supabaseServer } from "@core/supabase/server";
import { isServiceKind } from "@/components/directory/kinds";
import { isState } from "@core/config/states";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
export type DirState = { error?: string; done?: string };

// Save a listed business to my own private pros list.
export async function savePro(_: DirState, form: FormData): Promise<DirState> {
  const id = String(form.get("profile") ?? "");
  if (!UUID.test(id)) return { error: "That couldn't be saved. Reload and try again." };
  const sb = await supabaseServer();
  const { error } = await sb.rpc("directory_save", { p_profile: id });
  if (error) return { error: /HG_NOT_FOUND/.test(error.message) ? "That business isn't in the directory any more." : "It didn't save. Try again." };
  revalidatePath("/directory");
  return { done: "Saved to your pros" };
}

// List (or take out) one of my pages in the directory.
export async function setListing(_: DirState, form: FormData): Promise<DirState> {
  const id = String(form.get("profile") ?? "");
  const kind = String(form.get("service_kind") ?? "");
  const city = String(form.get("city") ?? "").trim().slice(0, 80);
  const state = String(form.get("state") ?? "").trim().toUpperCase();
  const latRaw = String(form.get("lat") ?? "");
  const lngRaw = String(form.get("lng") ?? "");
  if (!UUID.test(id)) return { error: "Pick one of your pages." };
  if (kind && !isServiceKind(kind)) return { error: "Pick what the business does." };
  if (kind && (!city || !isState(state))) return { error: "Add the town and state so people nearby can find you." };
  const lat = latRaw ? Math.round(Number(latRaw) * 1000) / 1000 : null;
  const lng = lngRaw ? Math.round(Number(lngRaw) * 1000) / 1000 : null;
  const point = lat !== null && lng !== null && Number.isFinite(lat) && Number.isFinite(lng) && Math.abs(lat) <= 90 && Math.abs(lng) <= 180;
  const sb = await supabaseServer();
  const { error } = await sb.from("profiles").update(kind
    ? { service_kind: kind, city, state, lat: point ? lat : null, lng: point ? lng : null }
    : { service_kind: null, lat: null, lng: null }).eq("id", id);
  if (error) return { error: "That didn't save. Only the page owner can list a page. Try again." };
  revalidatePath("/directory", "layout");
  return { done: kind ? "Your page is in the directory." : "Your page was taken out of the directory." };
}
