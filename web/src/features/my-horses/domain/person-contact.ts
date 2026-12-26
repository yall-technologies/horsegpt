import { TEXT } from "../config/limits.ts";

export type PersonContact = { tie_id: string; name: string; role: string; phone: string | null; email: string | null };
export type ReadContact = { ok: true; phone: string; email: string } | { ok: false; message: string };
const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const LEAST_DIGITS = 7;

export function readContact(form: FormData): ReadContact {
  const phone = String(form.get("phone") ?? "").trim().slice(0, TEXT.phone);
  const email = String(form.get("email") ?? "").trim().slice(0, TEXT.email);
  if (phone && phone.replace(/\D/g, "").length < LEAST_DIGITS) return { ok: false, message: "That phone number is too short." };
  if (email && !EMAIL.test(email)) return { ok: false, message: "That email doesn't look right." };
  return { ok: true, phone, email };
}
