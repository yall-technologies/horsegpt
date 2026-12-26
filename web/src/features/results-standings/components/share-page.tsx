import { readLiveFlag } from "@core/policy/live-flag";
import { openResultsPath } from "../domain/open-pages";
import { SharePicture } from "./share-picture";
import { ShareWithCode } from "@/components/social/share-with-code";

/** Share a results page, and say who can open the link right now. */
export async function SharePage({ path, what }: { path: string; what: string }) {
  const open = openResultsPath(path) !== null && (await readLiveFlag("results_public_pages"));
  return (
    <div className="flex flex-wrap items-start gap-3">
      <ShareWithCode path={path} what={what} note={open ? "Anyone with the link can open this page." : "People need a HorseGPT account to open this page."} />
      <SharePicture path={path} what={what} />
    </div>
  );
}
