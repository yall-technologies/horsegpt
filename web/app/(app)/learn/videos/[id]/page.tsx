import { cache } from "react";
import { pageTitle } from "@core/data/page-title";
import Link from "next/link";
import { getMe } from "@core/supabase/server";
import { fileLinks, getVideo, paywall } from "@/lib/data/learn";
import { courseHref, isUuid, providerLabel, topicLabel } from "@/lib/learn-core";
import { EmptyState } from "@core/ui";
import { LoadFailed } from "@/components/social/states";
import { AdminBar, BackLink, NotOnYet, OwnerBar } from "@/components/learn/parts";
import { GateCard, MembershipBar, PriceChip, PriceForm } from "@/components/learn/pay";
import { VideoEmbed } from "@/components/learn/video-embed";

const readVideo = cache(getVideo);
export const generateMetadata = pageTitle<{ id: string }>("Video", async ({ id }) => (isUuid(id) ? (await readVideo(id)).row?.title : null));

export default async function VideoPage({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ problem?: string; price?: string; price_problem?: string; left?: string }> }) {
  const { id } = await params;
  const sp = await searchParams;
  const back = <BackLink href="/learn/videos" label="Videos" />;
  const [r, me] = await Promise.all([isUuid(id) ? readVideo(id) : Promise.resolve({ row: null, state: "ok" as const }), getMe()]);
  const v = r.row;
  if (r.state === "missing") return <div className="mx-auto max-w-[880px]">{back}<NotOnYet what="The video library" /></div>;
  if (r.state === "error") return <div className="mx-auto max-w-[880px]">{back}<LoadFailed what="this video" href={`/learn/videos/${id}`} /></div>;
  if (!v) return <div className="mx-auto max-w-[880px]">{back}<EmptyState title="This video isn't available" body="It may have been removed, or it's private to the member who added it." action={{ label: "See all videos", href: "/learn/videos" }} /></div>;
  const here = `/learn/videos/${v.id}`;
  const pay = (await paywall("video", v.id)).row;
  const gated = Boolean(pay && pay.access !== "free" && !pay.unlocked);
  const file = v.provider === "file" && v.file_path ? (await fileLinks([v.file_path]))[v.file_path] : null;
  return (
    <div className="mx-auto grid max-w-[880px] gap-4">
      <div>{back}</div>
      {gated && pay ? <GateCard kind="video" id={v.id} title={v.title} pay={pay} back={here} problem={sp.problem} />
        : <VideoEmbed provider={v.provider} videoKey={v.video_key} fileUrl={file} title={v.title} />}
      <div className="grid gap-1">
        <h1 className="long-text">{v.title}</h1>
        <div><PriceChip access={pay?.access} cents={pay?.price_cents} /></div>
        <p className="text-[15px] text-muted">{topicLabel(v.topic)} · {providerLabel(v.provider)} · added by {v.mine ? "you" : v.author_name}</p>
      </div>
      {v.about && <p className="whitespace-pre-line long-text">{v.about}</p>}
      {v.course_slug && <p>Part of the course <Link href={courseHref(v.course_slug)}>{v.course_title}</Link>.</p>}
      {pay && <MembershipBar pay={pay} back={here} left={sp.left === "1"} />}
      {v.mine && <PriceForm kind="video" id={v.id} pay={pay} back={here} saved={sp.price === "saved"} problem={sp.price_problem} />}
      {v.mine && <OwnerBar kind="video" id={v.id} status={v.status} back={here} barnName={v.barn_name} hidden={v.hidden} />}
      {me?.isAdmin && <AdminBar kind="video" id={v.id} status={v.status} hidden={v.hidden} back={here} />}
    </div>
  );
}
