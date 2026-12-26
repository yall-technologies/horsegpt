import Link from "next/link";
import { Icon } from "@core/ui/icons";
import { KINDS, type ReviewKind } from "../domain/kinds";

const START: { href: string; kind: ReviewKind | "identify"; title: string; blurb: string; icon: "video" | "eye" | "camera" | "horse" | "photo" | "image" | "search" }[] = [
  ...(["ride", "gait", "hoof", "saddle", "conformation", "body_condition", "breed"] as const).map((k) => ({
    href: `/video/new/${k}`, kind: k, title: KINDS[k].title, blurb: KINDS[k].blurb, icon: KINDS[k].icon,
  })),
  { href: "/video/run-clock", kind: "identify", title: "Time a run from video", blurb: "Barrel run time from the video itself: nose across the timer line, frame by frame.", icon: "video" },
  { href: "/video/identify", kind: "identify", title: "Identify a horse", blurb: "Look up a microchip number, or match a horse's markings to your horses.", icon: "search" },
];

/** The tiles that start a new look at a horse or a ride. */
export function VideoStart() {
  return (
    <section aria-labelledby="start" className="mb-8">
      <h2 id="start" className="mb-3 text-[19px]">Look at a horse or a ride</h2>
      <p role="note" className="mb-3 rounded-[12px] border border-line bg-side px-4 py-3 text-[15px]">
        <span className="font-semibold">What this is. </span>A general-purpose AI model reads frames from your video or photos and writes feedback. It has not been trained on our own horse data, it can be wrong, and it does not replace a vet, farrier, fitter or coach. Use it as a second pair of eyes.
      </p>
      <ul className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        {START.map((s) => (
          <li key={s.href}>
            <Link href={s.href} className="flex h-full min-h-11 gap-3 rounded-[16px] border border-line bg-card p-4 text-ink no-underline hover:bg-side hover:text-ink">
              <span aria-hidden="true" className="grid h-11 w-11 shrink-0 place-items-center rounded-[12px] bg-teal-soft text-teal"><Icon name={s.icon} size={22} /></span>
              <span className="grid min-w-0 content-start gap-0.5">
                <span className="font-bold">{s.title}</span>
                <span className="text-[15px] text-muted">{s.blurb}</span>
              </span>
            </Link>
          </li>
        ))}
      </ul>
    </section>
  );
}
