"use server";
import { redirect } from "next/navigation";
import { bizChanged, no, type BizAction } from "../data/form";
import { send } from "../data/call";
import { boxes } from "../domain/form-parts";

export const askAround: BizAction = async (_, f) => {
  const r = await send<string>("biz_want_save", { p: boxes(f, ["what", "details", "fits", "city", "state"]) });
  if (!r.ok) return no(r.error);
  bizChanged();
  redirect(`/directory/ask-around/${r.data}`);
};
