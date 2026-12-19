import "server-only";
import { letters } from "../domain/pdf-words-shared";

/** Enough printed words to read (not a few stray marks from a scanned page). */
export const hasWords = (t: string, min = 40) => letters(t) >= min;
