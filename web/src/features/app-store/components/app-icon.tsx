import { cx } from "@core/ui/cx";
import { Icon, type IconName } from "@core/ui/icons";
import { toneClass } from "../config/looks";
import type { AppTone } from "../domain/types";

const SIZES = { small: { box: "h-11 w-11 rounded-[13px]", icon: 22 }, big: { box: "h-[72px] w-[72px] rounded-[18px]", icon: 34 } } as const;

export function AppIcon({ icon, tone, size = "small" }: { icon: IconName; tone: AppTone; size?: keyof typeof SIZES }) {
  const s = SIZES[size];
  return <span aria-hidden="true" className={cx("grid shrink-0 place-items-center border", s.box, toneClass(tone))}><Icon name={icon} size={s.icon} /></span>;
}
