import Image from "next/image";
import { cx } from "@core/ui/cx";

// Round initials (or photo). The letters are drawn by the style sheet, so a button around them is read by its own name only.
// Shows the person's own initials to themselves; never used to show
// other people's names on public pages.
export function Avatar({ initials, src, size = 40, className }: { initials: string; src?: string | null; size?: number; className?: string }) {
  const style = { width: size, height: size };
  if (src) return <Image src={src} alt="" width={size} height={size} unoptimized className={cx("rounded-full object-cover", className)} style={style} />;
  return (
    <span aria-hidden="true" style={style} data-initials={initials.slice(0, 2).toUpperCase()}
      className={cx("grid shrink-0 place-items-center rounded-full bg-soft text-[14px] font-semibold text-ink before:content-[attr(data-initials)]", className)} />
  );
}

export function initialsOf(first?: string | null, last?: string | null) {
  return `${(first ?? "").trim().charAt(0)}${(last ?? "").trim().charAt(0)}` || "?";
}
