import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Sheet } from "@/components/care/sheet";
import { deleteVideoAction, hideVideoAction } from "@/app/(app)/learn/actions";
import { ActionButton } from "@/components/learn/action-button";
import { Crumb, LoadFailed } from "@/components/learn/parts";
import { SaveToggle } from "@/components/learn/save-toggle";
import { VideoForm } from "@/components/learn/video-form";
import { Badge } from "@/components/ui/badge";
import { PageHeader } from "@/components/ui/page-header";
import { getVideo } from "@/lib/data/learn";
import { embedUrl, LEVEL_LABEL, watchUrl } from "@/lib/learn/video";
import { getMe } from "@/lib/supabase/server";

export async function generateMetadata({ params }: { params: Promise<{ id: string }> }): Promise<Metadata> {
  const { video } = await getVideo((await params).id);
  return { title: video?.title ?? "Training video" };
}

export default async function VideoPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const [{ video, state }, me] = await Promise.all([getVideo(id), getMe()]);
  if (state === "error") return <><Crumb href="/learn/videos" label="Training videos" /><LoadFailed what="This video" /></>;
  if (!video) notFound();
  return (
    <>
      <Crumb href="/learn/videos" label="Training videos" />
      <PageHeader title={video.title} sub={<span className="flex flex-wrap gap-1.5">
        {video.discipline && <Badge>{video.discipline}</Badge>}<Badge tone="teal">{LEVEL_LABEL[video.level]}</Badge>
        {video.hidden && <Badge tone="warn">Hidden from members</Badge>}</span>} />
      <div className="grid gap-5 lg:grid-cols-[minmax(0,1fr)_320px]">
        <div className="grid content-start gap-4">
          <div className="aspect-video overflow-hidden rounded-[16px] border border-line bg-ink">
            <iframe src={embedUrl(video)} title={`Video: ${video.title}`} className="h-full w-full" allow="encrypted-media; picture-in-picture; fullscreen" allowFullScreen referrerPolicy="strict-origin-when-cross-origin" />
          </div>
          <p className="text-[15px] text-muted">
            Playing from {video.provider === "youtube" ? "YouTube (privacy mode)" : "Vimeo"}. <a href={watchUrl(video)} target="_blank" rel="noopener noreferrer">Open it on {video.provider === "youtube" ? "YouTube" : "Vimeo"}</a>.
          </p>
        </div>
        <aside className="grid content-start gap-4 rounded-[16px] border border-line bg-side p-4 md:p-5">
          <SaveToggle videoId={video.id} saved={video.saved} title={video.title} large />
          {video.notes && <div><h2 className="text-[16px]">Why it&apos;s good</h2><p className="mt-1 whitespace-pre-wrap long-text">{video.notes}</p></div>}
          {video.tags.length > 0 && <div><h2 className="text-[16px]">Tags</h2><p className="mt-1 text-muted long-text">{video.tags.map((t) => `#${t}`).join(" ")}</p></div>}
          {(video.mine || me?.isAdmin) && (
            <div className="flex flex-wrap gap-2 border-t border-line pt-4">
              {video.mine && (
                <Sheet label="Edit" title="Edit video" icon="pencil" variant="secondary">
                  <VideoForm edit={{ id: video.id, title: video.title, discipline: video.discipline, level: video.level, tags: video.tags, notes: video.notes }} />
                </Sheet>
              )}
              {!video.mine && me?.isAdmin && !video.hidden && <ActionButton run={hideVideoAction.bind(null, video.id)} label="Hide from members" icon="eyeOff" confirm="Tap again to hide" />}
              <ActionButton run={deleteVideoAction.bind(null, video.id)} label="Remove" icon="trash" confirm="Tap again to remove" then="/learn/videos" variant="danger" />
            </div>
          )}
        </aside>
      </div>
    </>
  );
}
