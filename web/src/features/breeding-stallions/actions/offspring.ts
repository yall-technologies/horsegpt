"use server";
import { id, type Result } from "../domain/form";
import { act, refuse } from "../services/act";

/** Shows or hides one foal or one post on a parent's offspring page. The horse and the post themselves don't change. */
export async function chooseOffspring(_: Result, f: FormData): Promise<Result> {
  const parent = id(f, "parent"), foal = id(f, "foal"), post = id(f, "post"), choice = String(f.get("choice") ?? "");
  if (!parent || Boolean(foal) === Boolean(post) || !["shown", "hidden"].includes(choice)) return refuse("That wasn't found.");
  return act("offspring_choose", { p_parent: parent, p_foal: foal, p_post: post, p_choice: choice }, choice === "shown" ? "Showing now." : "Hidden from this page.");
}
