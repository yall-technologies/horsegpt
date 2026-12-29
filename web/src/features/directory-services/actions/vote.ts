"use server";
import { isId, STALE, told, type BizAction } from "../data/form";
import { send } from "../data/call";
import { text } from "../domain/form-parts";

export const vote: BizAction = async (_, f) => {
  const page = text(f, "page");
  if (!isId(page)) return STALE;
  const r = await send<string>("biz_fave_vote", { p_page: page });
  return told(r, r.ok && r.data === "off" ? "Your vote was taken back." : "That's your vote for this year. You can change it until New Year.");
};
