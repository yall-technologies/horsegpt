"use server";
import { id, refuse, type Result } from "../domain/form";
import { act } from "../services/act";

const MISSING = "That watch wasn't found.";
/** Makes her alarm device's private address, makes a new one, or turns it on and off. */
export async function setDevice(_: Result, f: FormData): Promise<Result> {
  const breeding = id(f, "breeding"), want = String(f.get("want") ?? "");
  if (!breeding || !["new", "on", "off"].includes(want)) return refuse(MISSING);
  return act("foal_device", { p_breeding: breeding, p_new: want === "new", p_on: want === "new" ? null : want === "on" }, want === "new" ? "Here is the new address. Any older one stopped working." : want === "on" ? "Turned on." : "Turned off.");
}
