"use server";
import { told, type BizAction } from "../data/form";
import { send } from "../data/call";
import { text } from "../domain/form-parts";

export const addSponsor: BizAction = async (_, f) => told(await send("admin_sponsor_add", { p_slug: text(f, "slug").replace(/^.*\/profiles\//, ""), p_kind: text(f, "fits"), p_state: text(f, "state"), p_until: text(f, "until") || null, p_reason: text(f, "reason") }), "Added. It shows above matching searches, marked Sponsored.");
