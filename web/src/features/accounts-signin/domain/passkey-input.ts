import { z } from "zod";

const SHORTEST = 16;
const LONGEST = 4096;
const LABEL_LONGEST = 80; // the database column's limit

/** One piece of a device's answer, as text. */
export const passkeyPart = z.string().min(SHORTEST).max(LONGEST);
export const deviceLabel = z.string().trim().min(1).max(LABEL_LONGEST);
