"use server";
import { revalidatePath } from "next/cache";
import { everywhereTool } from "../services/everywhere-tool";

const HEX = /^#[0-9a-fA-F]{6}$/;
const KEY = /^[a-z][a-z0-9_]{1,39}$/;

// Admin: add or change a chat background (colour and text colour; the database checks admin and logs it).
export async function themeAdminAction(form: FormData) {
  const key = String(form.get("key") ?? "");
  const color = String(form.get("color") ?? "");
  const ink = String(form.get("ink") ?? "");
  const label = String(form.get("label") ?? "").trim();
  if (!KEY.test(key) || !HEX.test(color) || !HEX.test(ink) || !label) return;
  await everywhereTool("theme_save", { theme: { key, label, color, ink, image: null, sort: 0, active: form.get("active") === "on" } });
  revalidatePath("/messages/themes");
}
