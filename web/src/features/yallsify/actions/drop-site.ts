"use server";
import { redirect } from "next/navigation";
import { send, told } from "@core/desk/call";
import { id } from "@core/desk/form";
import { STALE, type DeskResult } from "@core/desk/result";

export async function dropSite(_: DeskResult, f: FormData): Promise<DeskResult> {
  const site = id(f, "site"), page = id(f, "page");
  if (!site || !page) return STALE;
  const said = told(await send("site_drop", { p_site: site }), "Deleted.", "/sites");
  if (said?.ok) redirect(`/sites?page=${page}`);
  return said;
}
