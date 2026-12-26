"use server";
import { TEXT } from "../config/limits";
import { id, text, ticked, type Result } from "../domain/form";
import { act, refuse } from "../services/act";

const NAME_FIRST = "Type your full name to sign.";
const LEAST_NAME = 3;
const signedName = (f: FormData) => { const n = text(f, "name", TEXT.name); return n && n.length >= LEAST_NAME && ticked(f, "agree") ? n : null; };

/** The stallion's side sends the contract, signed with their typed name. */
export async function sendContract(_: Result, f: FormData): Promise<Result> {
  const booking = id(f, "booking"), body = text(f, "body", TEXT.contract), name = signedName(f);
  if (!booking || !body) return refuse("Add the contract's wording.");
  if (!name) return refuse(NAME_FIRST);
  return act("breeding_contract_send", { p_breeding: booking, p_body: body, p_name: name, p_keep: ticked(f, "keep") }, "Sent. They were told it's ready to sign.");
}
export async function signContract(_: Result, f: FormData): Promise<Result> {
  const contract = id(f, "contract"), name = signedName(f);
  if (!contract || !name) return refuse(NAME_FIRST);
  return act("breeding_contract_sign", { p_contract: contract, p_name: name }, "Signed. Both sides have a copy here.");
}
export async function closeContract(_: Result, f: FormData): Promise<Result> {
  const contract = id(f, "contract");
  return contract ? act("breeding_contract_close", { p_contract: contract, p_note: text(f, "note", TEXT.note) }, "Closed. The other side was told.") : refuse("That contract wasn't found.");
}
export async function contractOnPaper(_: Result, f: FormData): Promise<Result> {
  const booking = id(f, "booking"), name = signedName(f);
  if (!booking || !name) return refuse(NAME_FIRST);
  return act("breeding_contract_paper", { p_breeding: booking, p_name: name }, "Noted: signed on paper.");
}
export async function signCertificate(_: Result, f: FormData): Promise<Result> {
  const booking = id(f, "booking"), name = signedName(f);
  if (!booking || !name) return refuse(NAME_FIRST);
  return act("breeding_certificate_sign", { p_breeding: booking, p_name: name }, "Certificate signed. The mare's side was told.");
}
