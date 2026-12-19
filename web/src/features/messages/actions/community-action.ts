"use server";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { isUuid } from "../domain/is-uuid";
import { communityTool } from "../services/community-tool";

// Community forms: "Start a community" (then its home), and Add / Take out a group (the starter, for groups they run).
export async function communityAction(form: FormData) {
  const community = String(form.get("community") ?? "");
  const group = String(form.get("group") ?? "");
  if (isUuid(community) && isUuid(group)) {
    await communityTool("group", { community, group, add: form.get("add") === "1" });
    revalidatePath(`/messages/c/${community}`);
    return;
  }
  const name = String(form.get("name") ?? "").trim();
  if (!name) return;
  const page = String(form.get("page") ?? "");
  const r = await communityTool("create", { name, about: String(form.get("about") ?? ""), page: isUuid(page) ? page : null });
  revalidatePath("/messages/c");
  redirect(r.ok ? `/messages/c/${r.data}` : "/messages/c?error=1");
}
