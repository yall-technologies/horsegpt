import { offlineBox } from "@core/offline/box";

/** One check-in waiting on this phone. The same number at the same show is one job, so a second scan adds nothing. */
export type CheckInJob = { id: string; member: string; event: string; code: string; who: string; problem?: string };

export const CHECKINS_CHANGED = "hg-checkins-changed";
const box = offlineBox<CheckInJob>("horsegpt-checkins");
const changed = () => window.dispatchEvent(new Event(CHECKINS_CHANGED));

export const keepCheckIn = async (job: CheckInJob) => { await box.put(job); changed(); };
export const dropCheckIn = async (id: string) => { await box.remove(id); changed(); };
/** Only this member's, for this show: someone else signed in on the phone never sees or sends them. */
export const waitingCheckIns = async (member: string | null, event: string) =>
  (member ? (await box.list()).filter((j) => j.member === member && j.event === event) : []);
