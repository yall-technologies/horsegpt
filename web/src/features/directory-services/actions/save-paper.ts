"use server";
import { isId, STALE, told, type BizAction } from "../data/form";
import { boxes, text } from "../domain/form-parts";
import { putOnPage } from "../data/save-page";

export const savePaper: BizAction = async (_, f) => (isId(text(f, "page")) ? told(await putOnPage(text(f, "page"), "paper", boxes(f, ["id", "kind", "name", "issuer", "number", "runs_out"])), "Saved. We remind you before it runs out.") : STALE);
