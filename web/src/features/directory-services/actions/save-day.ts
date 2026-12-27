"use server";
import { isId, STALE, told, type BizAction } from "../data/form";
import { boxes, text, whole } from "../domain/form-parts";
import { putOnPage } from "../data/save-page";

export const saveDay: BizAction = async (_, f) => (isId(text(f, "page")) ? told(await putOnPage(text(f, "page"), "day", { ...boxes(f, ["day", "area", "state", "note"]), spots: whole(f, "spots") }), "Saved. People near there can ask for a spot.") : STALE);
