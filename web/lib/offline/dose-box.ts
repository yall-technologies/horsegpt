import { offlineBox } from "@core/offline/box";
import type { DoseInput } from "@/lib/dose-input";

/** One dose waiting on this phone. The id goes to the server too, so sending it twice saves it once. */
export type DoseJob = { id: string; member: string; what: string; dose: DoseInput; problem?: string };

export const DOSES_CHANGED = "hg-doses-changed";
const box = offlineBox<DoseJob>("horsegpt-doses");
const changed = () => window.dispatchEvent(new Event(DOSES_CHANGED));

export const keepDose = async (job: DoseJob) => { await box.put(job); changed(); };
export const dropDose = async (id: string) => { await box.remove(id); changed(); };
/** Only this member's doses: another member on the same phone never sees or sends them. */
export const waitingDoses = async (member: string | null) => (member ? (await box.list()).filter((j) => j.member === member) : []);
