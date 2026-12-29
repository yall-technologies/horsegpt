import "server-only";
import { liveText } from "@core/policy/live";
import { readLiveFlag } from "@core/policy/live-flag";
import { placesIn, type AiJob, type Place } from "./job-places";

/** Where this kind of job may run right now, first choice first. Empty when Admin allows nothing. */
export async function placesFor(job: AiJob): Promise<Place[]> {
  const [choice, cloudOn] = await Promise.all([liveText(`ai_use_${job}`), readLiveFlag("cloud_ai")]);
  return placesIn(choice, cloudOn);
}
