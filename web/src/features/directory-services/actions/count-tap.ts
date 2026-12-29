"use server";
import { isId } from "../data/form";
import { countVisit } from "../data/pages";
import { text } from "../domain/form-parts";

/** Counts a call, text or website tap for the business's own numbers. Never says who. */
export async function countTap(page: string, what: string): Promise<void> {
  if (isId(page)) await countVisit(page, what);
}
