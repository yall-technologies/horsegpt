import "server-only";
import { db, loaded, savedError, type Loaded, type Saved } from "@core/data/db";

// Waivers and contracts with e-signature. Backend: migration 20261217350000_horsegpt_waivers.sql (schema horsegpt):
// waiver_forms (a page's forms), waiver_signatures (frozen copy of the text signed + its SHA-256, typed name, time),
// rpc waiver_form_save (page owner/admins), waiver_sign (any member, active forms only). Row security decides reads.

export type WaiverForm = { id: string; profile_id: string; title: string; body: string; kind: string; active: boolean; created_at: string; updated_at: string };
export type WaiverSignature = {
  id: string; form_id: string | null; profile_id: string | null; signer_user_id: string | null; typed_name: string; for_minor_name: string | null;
  horse_name: string | null; title_signed: string; body_signed: string; body_sha256: string; signed_at: string;
};
const FORM_COLS = "id,profile_id,title,body,kind,active,created_at,updated_at";
const SIG_COLS = "id,form_id,profile_id,signer_user_id,typed_name,for_minor_name,horse_name,title_signed,body_signed,body_sha256,signed_at";

export async function pageForms(profile: string): Promise<Loaded<WaiverForm>> {
  const { sb } = await db();
  const { data, error } = await sb.from("waiver_forms").select(FORM_COLS).eq("profile_id", profile).order("created_at", { ascending: false }).limit(100);
  return loaded(data as WaiverForm[] | null, error, "waiver forms");
}
export async function pageSignatures(profile: string): Promise<Loaded<WaiverSignature>> {
  const { sb } = await db();
  const { data, error } = await sb.from("waiver_signatures").select(SIG_COLS).eq("profile_id", profile).order("signed_at", { ascending: false }).limit(300);
  return loaded(data as WaiverSignature[] | null, error, "waiver signatures");
}
export async function getForm(id: string): Promise<WaiverForm | null> {
  if (!/^[0-9a-f-]{36}$/i.test(id)) return null;
  const { sb } = await db();
  const { data } = await sb.from("waiver_forms").select(FORM_COLS).eq("id", id).maybeSingle();
  return (data as WaiverForm | null) ?? null;
}
export async function mySignatures(form: string): Promise<Loaded<WaiverSignature>> {
  const { sb, userId } = await db();
  if (!userId) return { rows: [], failed: false };
  const { data, error } = await sb.from("waiver_signatures").select(SIG_COLS).eq("form_id", form).eq("signer_user_id", userId).order("signed_at", { ascending: false });
  return loaded(data as WaiverSignature[] | null, error, "my waiver signatures");
}
export async function saveForm(f: { id: string | null; profile: string; title: string; body: string; kind: string; active: boolean }): Promise<Saved> {
  const { sb } = await db();
  const { data, error } = await sb.rpc("waiver_form_save", { p_id: f.id, p_profile: f.profile, p_title: f.title, p_body: f.body, p_kind: f.kind, p_active: f.active });
  return error ? savedError(error, "waiver_form_save") : { ok: true, id: String(data) };
}
export async function signForm(s: { form: string; typedName: string; forMinor: string | null; horse: string | null }): Promise<Saved> {
  const { sb } = await db();
  const { data, error } = await sb.rpc("waiver_sign", { p_form: s.form, p_typed_name: s.typedName, p_for_minor: s.forMinor, p_horse: s.horse });
  if (error && /HG_/.test(error.message ?? "")) return { ok: false, error: (error.message ?? "").replace(/^HG_[A-Z_]+:\s*/, "") };
  return error ? savedError(error, "waiver_sign") : { ok: true, id: String(data) };
}
