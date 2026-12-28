"use server";
import { redirect } from "next/navigation";
import { change } from "../data/call";
import { id, say, type FormResult } from "../domain/form";
import { after } from "../services/after";

export async function removeJobAction(_: FormResult, f: FormData): Promise<FormResult> {
  const r = await change("stock_job_remove", { p_job: id(f, "job") });
  if (!r.ok) return say(false, r.error);
  after(r, "");
  redirect("/stock/jobs");
}
