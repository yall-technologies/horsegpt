"use server";
import { INVOICE } from "../config/invoice-limits";
import { WORDS } from "../config/money-limits";
import { idIn, text, type Result } from "../domain/form";
import { runSave } from "../services/run-save";

/** Adds a person to the barn's own client list, or changes them. */
export async function saveClient(f: FormData): Promise<Result> {
  const id = idIn(f, "id");
  const barn = idIn(f, "barn");
  const name = text(f, "name", WORDS.name);
  if (!barn) return { ok: false, message: "Pick the barn books first." };
  if (!name) return { ok: false, message: "Type their name." };
  const row = {
    name, email: text(f, "email", INVOICE.email) || null, phone: text(f, "phone", INVOICE.phone) || null,
    address: text(f, "address", INVOICE.address) || null, notes: text(f, "notes", WORDS.notes) || null,
  };
  return runSave("client save", async (sb, userId) => {
    const { error } = id
      ? await sb.from("money_clients").update(row).eq("id", id)
      : await sb.from("money_clients").insert({ ...row, barn_id: barn, created_by: userId });
    return { error, message: id ? "Saved." : "Client added." };
  });
}
