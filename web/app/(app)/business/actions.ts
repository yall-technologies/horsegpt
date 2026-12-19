"use server";
import { revalidatePath } from "next/cache";
import { getMe } from "@core/supabase/server";
import { ORG_TYPES, SIZES, STATUSES, WANTS, createEnquiry, setEnquiryStatus } from "@/lib/data/business";

export type FormResult = { ok: boolean; message: string } | null;
const str = (f: FormData, k: string, max = 300) => String(f.get(k) ?? "").trim().slice(0, max);
const has = (list: readonly (readonly [string, string])[], v: string) => list.some(([k]) => k === v);

export async function enquiryAction(_: FormResult, f: FormData): Promise<FormResult> {
  const org = str(f, "org", 120);
  const type = str(f, "type", 20);
  const size = str(f, "size", 20);
  const message = str(f, "message", 4000);
  const wants = f.getAll("wants").map(String).filter((w) => has(WANTS, w));
  if (org.length < 2) return { ok: false, message: "Type the name of your group or business." };
  if (!has(ORG_TYPES, type)) return { ok: false, message: "Pick what kind of group you are." };
  if (size && !has(SIZES, size)) return { ok: false, message: "Pick a size, or leave it empty." };
  if (message.length < 10) return { ok: false, message: "Tell us a little about what you need (at least a sentence)." };
  const r = await createEnquiry({ org, type, wants, size: size || null, message });
  if (!r.ok) return { ok: false, message: r.error };
  revalidatePath("/business");
  revalidatePath("/admin/business");
  return { ok: true, message: "Thanks. We got it and will write back to the email on your account within 2 business days." };
}

export async function statusAction(_: FormResult, f: FormData): Promise<FormResult> {
  const me = await getMe();
  if (!me?.isAdmin) return { ok: false, message: "Only admins can change this." };
  const id = str(f, "id", 40);
  const status = str(f, "status", 10);
  if (!/^[0-9a-f-]{36}$/i.test(id) || !has(STATUSES, status)) return { ok: false, message: "Pick a status." };
  const r = await setEnquiryStatus(id, status, str(f, "note", 2000) || null);
  if (!r.ok) return { ok: false, message: r.error };
  revalidatePath("/admin/business");
  return { ok: true, message: "Saved." };
}
