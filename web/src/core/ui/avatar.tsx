import Image from "next/image";
import { cx } from "@core/ui/cx";

// Round initials (or photo). Shows the person's own initials to themselves; never used to show
// other people's names on public pages.
export function Avatar({ initials, src, size = 40, className }: { initials: string; src?: string | null; size?: number; className?: string }) {
  const style = { width: size, height: size };
  if (src) return <Image src={src} alt="" width={size} height={size} unoptimized className={cx("rounded-full object-cover border border-line", className)} style={style} />;
  return (
    <span aria-hidden="true" style={style}
      className={cx("grid shrink-0 place-items-center rounded-full border border-line bg-soft text-[14px] font-bold text-ink", className)}>
      {initials.slice(0, 2).toUpperCase()}
    </span>
  );
}

export function initialsOf(first?: string | null, last?: string | null) {
  return `${(first ?? "").trim().charAt(0)}${(last ?? "").trim().charAt(0)}` || "?";
}
