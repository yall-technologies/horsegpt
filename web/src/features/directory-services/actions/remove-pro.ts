"use server";
import { isId, STALE, told, type BizAction } from "../data/form";
import { dropSavedPro } from "../data/saved-pros";
import { text } from "../domain/form-parts";

export const removePro: BizAction = async (_, f) => (isId(text(f, "id")) ? told(await dropSavedPro(text(f, "id")), "Taken off your list.") : STALE);
