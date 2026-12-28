import { TEXT } from "../config/limits";
import { text, ticked } from "./form";

export const NAME_FIRST = "Type your full name to sign.";
const LEAST_NAME = 3;
/** The typed name, when it is long enough and the box beside it is ticked. */
export const signedName = (f: FormData) => { const n = text(f, "name", TEXT.name); return n && n.length >= LEAST_NAME && ticked(f, "agree") ? n : null; };
