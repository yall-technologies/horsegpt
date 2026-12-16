import type { Metadata } from "next";
import Link from "next/link";
import { Sheet } from "@/components/care/sheet";
import { LearnTabs, LoadFailed, NotOnYet } from "@/components/learn/parts";
import { AutoSelect } from "@/components/learn/auto-select";
import { SaveToggle } from "@/components/learn/save-toggle";
import { Thumb } from "@/components/learn/thumb";
import { VideoForm } from "@/components/learn/video-form";
import { Badge } from "@/components/ui/badge";
import { buttonClass } from "@/components/ui/button";
import { cx } from "@/components/ui/cx";
import { EmptyState } from "@/components/ui/empty-state";
import { Icon } from "@/components/ui/icons";
import { PageHeader } from "@/components/ui/page-header";
import { listVideos } from "@/lib/data/learn";
import { DISCIPLINES, LEVELS, LEVEL_LABEL, isLevel, thumbUrl } from "@/lib/learn/video";

export const metadata: Metadata = { title: "Training videos" };

type SP = { q?: string; discipline?: string; level?: string; list?: string; add?: string };

// Training videos: links to YouTube and Vimeo that members add. Search, filter by discipline and level, save to a list.
export default async function VideosPage({ searchParams }: { searchParams: Promise<SP> }) {
  const sp = await searchParams;
  const q = sp.q?.slice(0, 100) ?? "";
  const discipline = (DISCIPLINES as readonly string[]).includes(sp.discipline ?? "") ? sp.discipline! : "";
  const level = isLevel(sp.level) ? sp.level : "";
  const list = sp.list === "saved" || sp.list === "mine" ? sp.list : "";
  const res = await listVideos({ q, discipline, level, saved: list === "saved", mine: list === "mine" });
  const filtered = Boolean(q || discipline || level || list);
  const qs = (o: Partial<SP>) => {
    const p = new URLSearchParams();
    const v = { q, discipline, level, list, ...o };
    for (const [k, val] of Object.entries(v)) if (val) p.set(k, String(val));
    const s = p.toString();
    return s ? `/learn/videos?${s}` : "/learn/videos";
  };
  return (
    <>
      <PageHeader title="Learn" sub="Helpful training videos from YouTube and Vimeo, picked by members."
        action={<Sheet label="Add a video" title="Add a training video" startOpen={sp.add === "1"}><VideoForm /></Sheet>} />
      <LearnTabs current="videos" />
      <form role="search" action="/learn/videos" className="mb-3 grid grid-cols-2 gap-2 md:flex">
        <div className="col-span-2 flex gap-2 md:flex-1">
          <label className="sr-only" htmlFor="vq">Search videos</label>
          <input id="vq" name="q" type="search" defaultValue={q} placeholder="Search, for example lead changes" className="input min-h-12 flex-1" />
          <button type="submit" className={buttonClass("secondary", "icon")} aria-label="Search"><Icon name="search" /></button>
        </div>
        <label className="sr-only" htmlFor="vd">Discipline</label>
        <AutoSelect id="vd" name="discipline" defaultValue={discipline} className="input min-h-12 md:w-52">
          <option value="">All disciplines</option>
          {DISCIPLINES.map((d) => <option key={d} value={d}>{d}</option>)}
        </AutoSelect>
        <label className="sr-only" htmlFor="vl">Level</label>
        <AutoSelect id="vl" name="level" defaultValue={level} className="input min-h-12 md:w-44">
          <option value="">All levels</option>
          {LEVELS.filter((l) => l !== "all").map((l) => <option key={l} value={l}>{LEVEL_LABEL[l]}</option>)}
        </AutoSelect>
        {list && <input type="hidden" name="list" value={list} />}
      </form>
      <nav aria-label="Which videos" className="mb-4 flex flex-wrap gap-2">
        {[["", "All videos"], ["saved", "My saved list"], ["mine", "Added by me"]].map(([k, label]) => (
          <Link key={k} href={qs({ list: k })} aria-current={list === k ? "page" : undefined}
            className={cx("inline-flex min-h-11 items-center rounded-full border-[1.5px] px-4 text-[15px] font-semibold no-underline",
              list === k ? "border-teal bg-teal text-white hover:text-white" : "border-line bg-card text-ink hover:bg-soft hover:text-ink")}>{label}</Link>
        ))}
        {filtered && <Link href="/learn/videos" className="inline-flex min-h-11 items-center px-2 text-[15px]">Clear filters</Link>}
      </nav>
      {res.state === "missing" ? <NotOnYet what="The video library" /> : res.state === "error" ? <LoadFailed what="Videos" /> : res.rows.length === 0 ? (
        filtered ? (
          <EmptyState icon="search" title={list === "saved" && !q ? "Nothing saved yet" : "No videos match"} body={list === "saved" && !q ? "Tap Save on any video to keep it here." : "Try other words or clear the filters."} action={{ label: "See all videos", href: "/learn/videos" }} />
        ) : (
          <EmptyState icon="video" title="No videos yet" body="Found a helpful training video on YouTube or Vimeo? Add the link so other members can find it." action={{ label: "Add the first video", href: "/learn/videos?add=1" }} />
        )
      ) : (
        <>
          <p className="mb-3 text-[15px] text-muted" role="status">{res.rows.length} {res.rows.length === 1 ? "video" : "videos"}{filtered ? " match" : ""}</p>
          <ul className="grid gap-3.5 md:grid-cols-2 xl:grid-cols-3">
            {res.rows.map((v) => {
              const thumb = thumbUrl(v);
              return (
                <li key={v.id} className="grid content-start overflow-hidden rounded-[16px] border border-line bg-card">
                  <Link href={`/learn/videos/${v.id}`} className="relative block aspect-video bg-soft text-ink no-underline" tabIndex={-1} aria-hidden="true">
                    <Thumb src={thumb} />
                    <span className="absolute bottom-2 left-2 grid h-10 w-10 place-items-center rounded-full bg-ink/80 text-white"><Icon name="play" /></span>
                  </Link>
                  <div className="grid gap-2 p-4">
                    <h2 className="text-[17px] leading-snug"><Link href={`/learn/videos/${v.id}`} className="text-ink no-underline hover:underline">{v.title}</Link></h2>
                    <p className="flex flex-wrap gap-1.5">
                      {v.discipline && <Badge>{v.discipline}</Badge>}
                      <Badge tone="teal">{LEVEL_LABEL[v.level]}</Badge>
                      <Badge>{v.provider === "youtube" ? "YouTube" : "Vimeo"}</Badge>
                      {v.hidden && <Badge tone="warn">Hidden by an admin</Badge>}
                    </p>
                    {v.tags.length > 0 && <p className="text-[14px] text-muted long-text">{v.tags.map((t) => `#${t}`).join(" ")}</p>}
                    <div><SaveToggle videoId={v.id} saved={v.saved} title={v.title} /></div>
                  </div>
                </li>
              );
            })}
          </ul>
        </>
      )}
    </>
  );
}
