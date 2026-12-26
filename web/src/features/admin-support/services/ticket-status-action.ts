"use server";
import { revalidatePath } from "next/cache";
import { isId } from "../domain/desk-view";
import { isAdminNow } from "../server/admin";
import { setTicketStatus } from "../server/support";

export async function ticketStatusAction(f: FormData) {
  if (!(await isAdminNow())) return;
  const id = String(f.get("id") ?? "");
  const status = String(f.get("status") ?? "");
  if (!isId(id) || !["open", "waiting", "closed"].includes(status)) return;
  await setTicketStatus(id, status);
  revalidatePath(`/admin/support/${id}`);
  revalidatePath("/admin/support");
}
