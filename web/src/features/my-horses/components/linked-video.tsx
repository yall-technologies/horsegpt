import { VideoEmbed } from "@/components/learn/video-embed";
import type { HorseVideo } from "../domain/horse-video";

/** A YouTube or Vimeo video on the horse. The player loads only when it is opened. */
export const LinkedVideo = ({ v, line }: { v: HorseVideo; line: string }) => (
  <details><summary className="flex min-h-14 cursor-pointer items-center gap-3 px-4 py-3">
    <span className="min-w-0"><span className="block font-semibold underline long-text">{v.what}</span><span className="block text-[15px] text-muted">{line}</span></span></summary>
    <div className="px-4 pb-4">{v.link && <VideoEmbed provider={v.link.provider} videoKey={v.link.key} title={v.what} />}</div>
  </details>
);
