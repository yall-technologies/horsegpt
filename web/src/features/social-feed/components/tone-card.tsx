import type { Tone } from "@/lib/social-more";
import { cx } from "@core/ui/cx";
import { RichText } from "./rich-text";

const LOOK: Record<Tone, string> = { sand: "bg-side text-ink", teal: "bg-teal text-white [&_a]:text-white", gold: "bg-gold-soft text-ink", ink: "bg-ink text-white [&_a]:text-white" };

/** Short words on a color, for a post without a photo. */
export function ToneCard({ text, tone }: { text: string; tone: Tone }) {
  return <div className={cx("grid min-h-48 place-items-center rounded-[14px] p-6 text-center", LOOK[tone])}><RichText text={text} className="text-[21px] font-semibold leading-8" /></div>;
}
