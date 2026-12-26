import "server-only";
import type { Prefs } from "../domain/types";
import { rows } from "./rows";

export const myPrefs = async (): Promise<Prefs> => (await rows<Prefs>("msg_my_prefs")).rows[0] ?? { receipts: true, presence: true, who: "everyone" };
