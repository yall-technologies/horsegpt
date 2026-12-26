"use server";
import { isId, STALE, told, type BizAction } from "../data/form";
import { boxes, text } from "../domain/form-parts";
import { putOnPage } from "../data/save-page";

export const saveDeal: BizAction = async (_, f) => (isId(text(f, "page")) ? told(await putOnPage(text(f, "page"), "deal", boxes(f, ["id", "title", "details", "ends_on"])), "Saved. It comes off by itself after its last day.") : STALE);
