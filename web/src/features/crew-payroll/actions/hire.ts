"use server";
import { redirect } from "next/navigation";
import { after, runDoor } from "@core/data/rows";
import { id, LOST, say, type FormResult } from "@core/forms/read";

/** Puts somebody who said yes on the crew, with the pay they agreed to, and opens their page. */
export async function hire(_: FormResult, f: FormData): Promise<FormResult> {
  const row = id(f, "id");
  if (!row) return say(false, LOST);
  const r = await runDoor<string>("crew_hire", { p_id: row }, [[/HG_NO_MONEY/, "Only the ones who handle this barn's money can add to the crew. Ask the owner."], [/HG_HIRED/, "They are already on your crew."], [/HG_NO_YES/, "They haven't said yes to an offer yet."]]);
  if (!r.ok) return after(r, "");
  const book = String(f.get("book") ?? "");
  redirect(`/crew/people/${r.id}${book.startsWith("b-") ? `?book=${encodeURIComponent(book)}` : ""}`);
}
