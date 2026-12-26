import "server-only";
import { appSettings } from "@features/my-horses/server";
import { APPEAL_DAYS } from "@/lib/community-core";

/** How many days after a decision a claim can be appealed, as Admin set it. The database holds the same line. */
export const appealDays = async (): Promise<number> => (await appSettings()).number("claim_appeal_days", APPEAL_DAYS);
