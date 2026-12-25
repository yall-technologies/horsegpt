import "server-only";
import { REPO } from "./ask-github";
import { countChecks } from "./count-checks";

const FETCH_TIMEOUT_MS = 5_000;
const KEEP_S = 600;
const LIST = `https://raw.githubusercontent.com/${REPO}/main/scripts/playbook/saas_departments.yaml`;

/** Null when the list doesn't load, so the screen says so instead of showing a zero it can't stand behind. */
export async function readChecks(): Promise<{ proven: number; total: number } | null> {
  try {
    const res = await fetch(LIST, { next: { revalidate: KEEP_S }, signal: AbortSignal.timeout(FETCH_TIMEOUT_MS) });
    return res.ok ? countChecks(await res.text()) : null;
  } catch {
    return null;
  }
}
