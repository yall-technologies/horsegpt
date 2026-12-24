// The words other services use for their state, in plain English for the admin home.
const WORDS: Record<string, string> = {
  success: "checks passed", failure: "checks failed", cancelled: "checks stopped", skipped: "checks skipped", neutral: "checks gave no result",
  timed_out: "checks took too long", action_required: "checks need you", in_progress: "checks running", queued: "checks waiting",
  READY: "Working", ERROR: "Update failed", BUILDING: "Updating now", QUEUED: "Update waiting", INITIALIZING: "Updating now", CANCELED: "Update stopped",
  healthy: "Working", online: "Working", stale: "Not heard from lately", offline: "Off", no_heartbeat: "Not heard from", unconfigured: "Not connected",
  live: "Working", degraded: "Not fully working", unavailable: "Not available", unknown: "Not known yet",
  passing: "Checks passed", pending: "Checks running", failing: "Checks failed", attention: "Needs a look",
};

/** A state we don't know still shows, without underscores or capitals. */
export function plainStatus(status: string | null | undefined): string {
  if (!status) return "no checks yet";
  return WORDS[status] ?? status.replaceAll("_", " ").toLowerCase();
}
