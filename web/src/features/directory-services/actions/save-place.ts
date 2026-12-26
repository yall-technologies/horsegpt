"use server";
import { isId, STALE, told, type BizAction } from "../data/form";
import { boxes, text } from "../domain/form-parts";
import { putOnPage } from "../data/save-page";

export const savePlace: BizAction = async (_, f) => (isId(text(f, "page")) ? told(await putOnPage(text(f, "page"), "place", boxes(f, ["id", "label", "address", "city", "state", "phone"])), "Saved.") : STALE);
