import "server-only";
import { db } from "@core/data/db";
import { loadRows } from "@core/data/safe";

export type Word = { id: string; term: string; meaning: string };
/** The racing words of the glossary, A to Z. */
export const racingWords = async () => loadRows<Word>((await db()).sb.rpc("glossary_search", { p_q: null, p_letter: null, p_topic: "racing" }));
