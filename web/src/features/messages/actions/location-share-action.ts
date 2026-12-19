"use server";
import { redirect } from "next/navigation";
import type { FormState } from "../domain/form-state";
import { isUuid } from "../domain/is-uuid";
import { locationTool } from "../services/location-tool";

// Sends a pin (or a live location for the picked minutes) into a conversation, then back to it.
export async function locationShareAction(_: FormState, form: FormData): Promise<FormState> {
  const thread = String(form.get("thread") ?? "");
  const lat = Number(form.get("lat"));
  const lng = Number(form.get("lng"));
  const minutes = Number(form.get("minutes") ?? 0);
  const clientId = String(form.get("client_id") ?? "");
  if (!isUuid(thread)) return { error: "Reload the page and try again." };
  if (!Number.isFinite(lat) || !Number.isFinite(lng) || form.get("lat") === "") return { error: "Tap Use my location first." };
  const r = await locationTool("share", thread, { lat, lng }, {
    label: String(form.get("label") ?? ""), minutes: minutes > 0 ? minutes : null, clientId: isUuid(clientId) ? clientId : null,
  });
  if (!r.ok) return { error: r.error };
  redirect(`/messages/${thread}`);
}
