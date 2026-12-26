import Link from "next/link";
import { Icon } from "@core/ui";
import { runHref, type RunName } from "../domain/run-key";

/** The way from a result line to its run, and whether there is a video to watch there. */
export function RunLink({ run, video }: { run: RunName; video: boolean }) {
  return <Link href={runHref(run)} className="inline-flex min-h-11 items-center gap-1.5 underline">{video ? <><Icon name="video" size={18} />Watch this run</> : "About this run"}</Link>;
}
