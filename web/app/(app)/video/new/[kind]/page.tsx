import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { PageHeader } from "@/components/ui/page-header";
import { PhotoReviewForm } from "@/components/video/photo-review-form";
import { VideoReviewForm } from "@/components/video/video-review-form";
import { callName, listHorses } from "@/lib/data/care";
import { KINDS, isReviewKind } from "@/lib/vision/kinds";

export async function generateMetadata({ params }: { params: Promise<{ kind: string }> }): Promise<Metadata> {
  const { kind } = await params;
  return { title: isReviewKind(kind) ? KINDS[kind].title : "Video and photo AI" };
}

// Start one look: the right form for the kind (a video for rides and gait checks, guided photos otherwise).
export default async function NewLook({ params, searchParams }: { params: Promise<{ kind: string }>; searchParams: Promise<{ horse?: string }> }) {
  const [{ kind }, sp] = await Promise.all([params, searchParams]);
  if (!isReviewKind(kind) || kind === "markings") notFound();
  const info = KINDS[kind];
  const horses = (await listHorses()).rows.map((h) => ({ id: h.id, name: callName(h) }));
  const defaultHorse = horses.find((h) => h.id === sp.horse)?.id;
  return (
    <>
      <p className="mb-2 text-[15px]"><Link href="/video">Video and photo AI</Link></p>
      <PageHeader title={info.title} sub={info.blurb} />
      <div className="max-w-[860px]">
        {kind === "ride" || kind === "gait"
          ? <VideoReviewForm kind={kind} horses={horses} defaultHorse={defaultHorse} />
          : <PhotoReviewForm kind={kind} horses={horses} defaultHorse={defaultHorse} />}
      </div>
    </>
  );
}
