"use client";
import { useCallback, useEffect, useState } from "react";
import { getOfflineMember } from "@core/offline/member";
import { DOSES_CHANGED, waitingDoses, type DoseJob } from "@/lib/offline/dose-box";

/** The doses this member saved on this phone that the server doesn't have yet. */
export function useWaitingDoses(): DoseJob[] {
  const [jobs, setJobs] = useState<DoseJob[]>([]);
  const read = useCallback(() => { waitingDoses(getOfflineMember()).then(setJobs, () => setJobs([])); }, []);
  useEffect(() => {
    const first = window.setTimeout(read, 0);
    window.addEventListener(DOSES_CHANGED, read);
    return () => { window.clearTimeout(first); window.removeEventListener(DOSES_CHANGED, read); };
  }, [read]);
  return jobs;
}
