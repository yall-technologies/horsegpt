import { readLiveFlag } from "@core/policy/live-flag";
import { openResultsPath } from "../domain/open-pages";
import { ShareWithCode } from "./share-with-code";

/** Share a results page, and say who can open the link right now. */
export async function SharePage({ path, what }: { path: string; what: string }) {
  const open = openResultsPath(path) !== null && (await readLiveFlag("results_public_pages"));
  return <ShareWithCode path={path} what={what} note={open ? "Anyone with the link can open this page." : "People need a HorseGPT account to open this page."} />;
}
