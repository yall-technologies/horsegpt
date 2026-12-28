"use server";
import { send, told } from "@core/desk/call";
import { id } from "@core/desk/form";
import { STALE, type DeskResult } from "@core/desk/result";

export async function dropPaper(_: DeskResult, f: FormData): Promise<DeskResult> {
  const paper = id(f, "paper");
  return paper ? told(await send("pro_paper_drop", { p_paper: paper }), "Paper removed.", "/pro") : STALE;
}
