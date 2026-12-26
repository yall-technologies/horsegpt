"use server";
import { pageOf } from "../data/acting-on";
import { STALE, told, type BizAction } from "../data/form";
import { send } from "../data/call";

export const saveToMyPros: BizAction = async (_, f) => {
  const page = await pageOf(f);
  return page ? told(await send("directory_save", { p_profile: page }), "Saved to my pros.") : STALE;
};
