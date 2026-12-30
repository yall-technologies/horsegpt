import type { Said } from "../../../../lib/coggins-saved.ts";

export type ActionResult = ({ ok: boolean } & Said) | null;
