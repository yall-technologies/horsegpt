"use server";
import { linkOptions } from "../services/link-options";
import type { LinkRef } from "../domain/links";

export async function loadLinkOptionsAction(): Promise<LinkRef[]> {
  try { return await linkOptions(); } catch { return []; }
}
