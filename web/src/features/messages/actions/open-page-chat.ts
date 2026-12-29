"use server";
import { redirect } from "next/navigation";
import { ask } from "../services/ask";

const text = (f: FormData, k: string) => String(f.get(k) ?? "").trim();

/** Opens the chat between a member and a page. The page's owner answers as the page. */
export async function openPageChat(f: FormData) {
  const r = await ask<string>("msg_open_page", { p_page: text(f, "page") });
  redirect(r.ok ? `/messages/${r.data}` : `/messages/new?note=${encodeURIComponent(r.error)}`);
}
