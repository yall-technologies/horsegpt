"use server";
import { revalidatePath } from "next/cache";
import { getMe } from "@core/supabase/server";
import { CAP_LONG, CAP_NAME, CAP_LINE } from "../config/caps";
import { isUuid } from "../domain/social-core";
import { ALERT_KINDS, STATE_LEN } from "./alert-kinds";
import { addCheckin, postAlert, readAlert, removeCheckin, setSpot } from "./local-data";

// Server actions for W36. Row security decides who may write; admins alone post alerts.
export type LocalState = { error?: string; done?: string };
const AUD = new Set(["everyone", "followers", "friends", "only_me"]);
const KINDS = new Set<string>(ALERT_KINDS);
const num = (f: FormData, k: string) => { const v = Number(f.get(k)); return f.get(k) && Number.isFinite(v) ? v : null; };
const text = (f: FormData, k: string, cap: number) => String(f.get(k) ?? "").trim().slice(0, cap) || null;
function done(ok: { ok: true } | { ok: false; error: string }, msg: string): LocalState {
  if (!ok.ok) return { error: ok.error };
  revalidatePath("/local");
  revalidatePath("/footsteps");
  revalidatePath("/feed");
  return { done: msg };
}

export async function checkinAction(_: LocalState, f: FormData): Promise<LocalState> {
  if (!(await getMe())) return { error: "Sign in again." };
  const name = text(f, "place_name", CAP_NAME);
  if (!name) return { error: "Name the place." };
  const kind = String(f.get("place_kind") ?? "spot");
  const id = String(f.get("place_id") ?? "");
  const place_kind = (kind === "event" || kind === "profile") && isUuid(id) ? kind : "spot";
  const audience = String(f.get("audience") ?? "everyone");
  return done(await addCheckin({ place_kind, place_id: place_kind === "spot" ? null : id, place_name: name, lat: num(f, "lat"), lng: num(f, "lng"),
    note: text(f, "note", CAP_LONG), audience: AUD.has(audience) ? audience : "everyone" }), "Checked in.");
}
export async function spotAction(_: LocalState, f: FormData): Promise<LocalState> {
  const me = await getMe();
  if (!me) return { error: "Sign in again." };
  const clear = f.get("clear") === "1";
  return done(await setSpot(me.userId, clear ? null : num(f, "lat"), clear ? null : num(f, "lng")), clear ? "Spot cleared. Local uses your state." : "Local spot saved.");
}
export async function localToolAction(f: FormData) {
  if (!(await getMe())) return;
  const id = String(f.get("id") ?? "");
  if (!isUuid(id)) return;
  done(f.get("do") === "read" ? await readAlert(id) : await removeCheckin(id), "");
}
export async function alertAction(_: LocalState, f: FormData): Promise<LocalState> {
  if (!(await getMe())?.isAdmin) return { error: "Admins only." };
  const kind = String(f.get("kind") ?? "");
  const title = text(f, "title", CAP_NAME), source = text(f, "source", CAP_NAME);
  const until = Date.parse(String(f.get("expires_at") ?? ""));
  const url = text(f, "source_url", CAP_LINE);
  if (!KINDS.has(kind) || !title || !source || Number.isNaN(until)) return { error: "Fill in the kind, title, source and end time." };
  const state = text(f, "state", STATE_LEN)?.toUpperCase() ?? null;
  return done(await postAlert({ kind, level: f.get("level") === "red" ? "red" : "yellow", title, body: text(f, "body", CAP_LONG), source,
    source_url: url?.startsWith("https://") ? url : null, state, lat: num(f, "lat"), lng: num(f, "lng"), radius_miles: num(f, "radius_miles"),
    expires_at: new Date(until).toISOString() }), "Alert posted.");
}
