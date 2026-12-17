import type { CSSProperties } from "react";
import { cx } from "@/components/ui/cx";
import { AREA_BY_SLUG, type AreaSlug } from "@/lib/areas";

// One line icon per management area (Quiet Barn, 24px grid, 1.8 stroke). Every place an area shows,
// it shows its icon AND its word AND its color, never color alone.
const PATHS: Record<AreaSlug, React.ReactNode> = {
  horses: <><path d="M6.5 20.5C4.6 18.6 3.5 15.6 3.5 12.5c0-5 3.8-9 8.5-9s8.5 4 8.5 9c0 3.1-1.1 6.1-3 8" /><path d="M9.5 20.5c-1.3-1.6-2-3.8-2-6.5 0-3 2-5.5 4.5-5.5s4.5 2.5 4.5 5.5c0 2.7-.7 4.9-2 6.5" /><path d="M6.5 20.5h3M14.5 20.5h3" /></>,
  health: <path d="M9.5 4h5v5.5H20v5h-5.5V20h-5v-5.5H4v-5h5.5z" />,
  vaccines: <><path d="M17.5 3.5l3 3M19 5l-3.5 3.5M15.5 6.5l2 2M14 5l5 5M16 9l-8.5 8.5H5v-2.5L13.5 6.5" /><path d="M4 20l2.5-2.5M9.5 11.5l1.5 1.5M11.5 9.5l1.5 1.5" /></>,
  farrier: <><path d="M7 20.5H4.5C4 18 3.5 15.5 3.5 12.5a8.5 8.5 0 0 1 17 0c0 3-.5 5.5-1 8H17c.5-2.4 1-5 1-8a6 6 0 0 0-12 0c0 3 .5 5.6 1 8z" /><path d="M5.2 9.5h.01M4.5 13.5h.01M18.8 9.5h.01M19.5 13.5h.01" strokeWidth={2.4} /></>,
  dental: <path d="M12 6.2C10.5 4.6 8.8 4 7.3 4 5 4 3.8 6 4 8.6c.2 2.5 1.3 4 1.8 6.4.5 2.6.9 5 2.4 5 1.6 0 1.5-4.5 3.8-4.5s2.2 4.5 3.8 4.5c1.5 0 1.9-2.4 2.4-5 .5-2.4 1.6-3.9 1.8-6.4C20.2 6 19 4 16.7 4c-1.5 0-3.2.6-4.7 2.2z" />,
  feed: <><path d="M5 9h14l-1.6 10.2a1.5 1.5 0 0 1-1.5 1.3H8.1a1.5 1.5 0 0 1-1.5-1.3z" /><path d="M4.5 9a7.5 5 0 0 1 15 0" /><path d="M7.5 13h9" /></>,
  barn: <><path d="M3.5 10L12 4l8.5 6v10h-17z" /><path d="M9 20v-6h6v6M9 14l6 6M15 14l-6 6" /></>,
  breeding: <path d="M12 20.5s-7.5-4.6-7.5-10A4.2 4.2 0 0 1 12 8a4.2 4.2 0 0 1 7.5 2.5c0 5.4-7.5 10-7.5 10z" />,
  pedigree: <><rect x="3.5" y="10" width="5" height="4" rx="1" /><rect x="15.5" y="4" width="5" height="4" rx="1" /><rect x="15.5" y="16" width="5" height="4" rx="1" /><path d="M8.5 12H12M12 6v12M12 6h3.5M12 18h3.5" /></>,
  training: <><circle cx="12" cy="13.5" r="7" /><path d="M12 13.5V9.5M10 3h4M12 3v3.5M18.2 7.3l1.3-1.3" /></>,
  lessons: <><circle cx="12" cy="12" r="8.5" /><path d="M12 7.5V12l3 2" /></>,
  entries: <path d="M5.5 21V4M5.5 4.5h11l-2.2 4 2.2 4h-11" />,
  results: <><circle cx="12" cy="9" r="5.5" /><path d="M9 13.8L7.5 21l4.5-2.5 4.5 2.5-1.5-7.2" /></>,
  travel: <><path d="M2.5 16.5V8.5a2 2 0 0 1 2-2h11l4 4v6h-17z" /><path d="M19.5 14.5h2" /><circle cx="8" cy="17.5" r="2" /><circle cx="14" cy="17.5" r="2" /><path d="M6.5 10h5" /></>,
  staff: <><rect x="5" y="4.5" width="14" height="16" rx="2" /><path d="M9 4.5V3h6v1.5" /><path d="M8.5 10.5l1.5 1.5 3-3M8.5 16l1.5 1.5 3-3M15 11h1.5M15 16.5h1.5" /></>,
  clients: <><circle cx="9" cy="8.5" r="3.3" /><path d="M3 19.5c.9-3.4 3.2-5 6-5s5.1 1.6 6 5" /><path d="M15.5 5.5a3.2 3.2 0 0 1 0 6.2M17.5 14.7c1.6.6 2.8 2.2 3.5 4.8" /></>,
  money: <path d="M12 3v18M16.5 7.5c-.7-1.5-2.4-2.5-4.5-2.5-2.6 0-4.5 1.4-4.5 3.4 0 4.6 9.5 2.4 9.5 7.3 0 2-2 3.4-4.8 3.4-2.3 0-4.1-1.1-4.8-2.8" />,
  sales: <><path d="M3.5 12.5V4.5a1 1 0 0 1 1-1h8l8 8-9 9z" /><circle cx="8" cy="8" r="1.5" /></>,
  documents: <><path d="M6.5 3.5h7l4 4v13h-11z" /><path d="M13.5 3.5v4h4M9 12h6M9 15.5h6" /></>,
  providers: <path d="M6.5 3.5h3l1.5 4.5-2 1.3a10 10 0 0 0 5.7 5.7l1.3-2 4.5 1.5v3a2 2 0 0 1-2 2A15.5 15.5 0 0 1 4.5 5.5a2 2 0 0 1 2-2z" />,
  calendar: <><rect x="4" y="5" width="16" height="15.5" rx="2" /><path d="M4 9.5h16M8.5 3v4M15.5 3v4M8 13h2M14 13h2M8 16.5h2M14 16.5h2" /></>,
};

export function AreaGlyph({ area, size = 18, className }: { area: AreaSlug; size?: number; className?: string }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.8}
      strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" focusable="false" className={cx("shrink-0", className)}>
      {PATHS[area]}
    </svg>
  );
}

const ac = (area: AreaSlug) => ({ "--ac": AREA_BY_SLUG[area].color }) as CSSProperties;

/** Small label: area color bar on the left, area icon, and the area's word. */
export function AreaTag({ area, className }: { area: AreaSlug; className?: string }) {
  return (
    <span style={ac(area)}
      className={cx("inline-flex h-7 shrink-0 items-center gap-1.5 whitespace-nowrap rounded-[8px] border border-line bg-card pl-2 pr-2.5 text-[13.5px] font-semibold text-ink shadow-[inset_3px_0_0_var(--ac)]", className)}>
      <AreaGlyph area={area} size={16} className="text-[var(--ac)]" />
      {AREA_BY_SLUG[area].short}
    </span>
  );
}

/** Square icon tile used on area cards and headers. Decorative: the area's name is always next to it. */
export function AreaTile({ area, size = 44, className }: { area: AreaSlug; size?: number; className?: string }) {
  return (
    <span style={{ ...ac(area), width: size, height: size }} aria-hidden="true"
      className={cx("grid shrink-0 place-items-center rounded-[12px] border text-[var(--ac)]",
        "border-[color-mix(in_srgb,var(--ac)_30%,var(--color-card))] bg-[color-mix(in_srgb,var(--ac)_11%,var(--color-card))]", className)}>
      <AreaGlyph area={area} size={Math.round(size / 2)} />
    </span>
  );
}

/** Inline style that sets --ac to the area's color, for custom pieces (calendar chips). */
export const areaStyle = ac;
