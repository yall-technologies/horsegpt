import type { ReactNode } from "react";
import { Icon, cx, type IconName } from "@core/ui";
import { ICON } from "../../config/ui";

export function MenuLine({ icon, danger, onClick, children }: { icon: IconName; danger?: boolean; onClick: () => void; children: ReactNode }) {
  return <button type="button" onClick={onClick} className={cx("flex min-h-13 w-full items-center gap-3 rounded-[12px] px-3 text-left text-[16.5px] font-semibold hover:bg-soft", danger && "text-error")}><Icon name={icon} size={ICON.big} />{children}</button>;
}
