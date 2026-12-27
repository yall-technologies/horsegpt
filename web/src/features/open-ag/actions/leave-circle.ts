"use server";
import { redirect } from "next/navigation";
import { after, runDoor } from "@core/data/rows";
import { id, LOST, say, type FormResult } from "@core/forms/read";

/** Takes the member out of a circle, or takes someone else out when the member runs it. */
export async function leaveCircle(_: FormResult, f: FormData): Promise<FormResult> {
  const circle = id(f, "id"), who = id(f, "who");
  if (!circle) return say(false, LOST);
  const r = await runDoor("ag_circle_leave", { p_circle: circle, p_who: who });
  if (r.ok && !who) redirect("/knowledge/open-ag");
  return after(r, "They're out of the circle.", "/knowledge/open-ag/circles/[id]");
}
