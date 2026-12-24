const MS = 1000;
type Page = Pick<Document, "addEventListener" | "removeEventListener" | "visibilityState">;
type Signal = Pick<Window, "addEventListener" | "removeEventListener">;

/** Starts the checks and gives back what stops them. A check that is still waiting is never asked twice; a failed one waits for the next. */
export function catchUp(check: () => unknown, seconds: number, page: Page = document, signal: Signal = window): () => void {
  let busy = false;
  const run = async () => {
    if (busy || page.visibilityState !== "visible") return;
    busy = true;
    try { await check(); } catch { /* no signal: the screen stays as it is and the next check tries again */ } finally { busy = false; }
  };
  const timer = setInterval(run, seconds * MS);
  signal.addEventListener("online", run);
  page.addEventListener("visibilitychange", run);
  return () => {
    clearInterval(timer);
    signal.removeEventListener("online", run);
    page.removeEventListener("visibilitychange", run);
  };
}
