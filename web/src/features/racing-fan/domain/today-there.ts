import { safeTz, todayIn } from "../../../../lib/care-dates.ts";
/** Today where a race or a league is. A zone this device can't read counts as Central, so one odd row never breaks a page. */
export const todayThere = (tz: string | null | undefined) => todayIn(safeTz(tz));
