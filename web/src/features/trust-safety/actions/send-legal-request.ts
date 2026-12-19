"use server";
import { supabaseServer } from "@core/supabase/server";
import { checkRequest, mailtoFallback, type RequestKind } from "../domain/legal-requests";

export type LegalFormState = { error?: string; field?: string; sent?: boolean; fallback?: string; fields?: Record<string, string> };
const KINDS: RequestKind[] = ["privacy", "copyright", "correction", "parent"];

// Saves a public legal request (no account needed). Anyone can send; nobody but admins can read them.
export async function sendLegalRequest(_: LegalFormState, form: FormData): Promise<LegalFormState> {
  const kind = String(form.get("kind") ?? "") as RequestKind;
  const raw = Object.fromEntries([...form.entries()].map(([k, v]) => [k, typeof v === "string" ? v : ""]));
  const fields = Object.fromEntries(Object.entries(raw).filter(([k]) => !k.startsWith("$")));
  if (!KINDS.includes(kind)) return { error: "This form couldn't be sent. Reload the page and try again." };
  if (raw.website) return { sent: true }; // hidden field only bots fill in
  const c = checkRequest(kind, raw);
  if (!c.ok) return { error: c.error, field: c.field, fields };
  const sb = await supabaseServer();
  const { error } = await sb.rpc("submit_legal_request", { p_kind: kind, p_email: c.email, p_payload: c.payload });
  if (error) {
    if (error.message.includes("HG_LEGAL_LIMIT")) return { error: "We've had several requests from this email today. Email support@horsegpt.com and we'll help.", fields };
    return { error: "We couldn't save this right now. Send it by email instead, and we'll handle it the same way.", fallback: mailtoFallback(kind, c.payload, c.email), fields };
  }
  return { sent: true };
}
