import { Avatar, Icon, initialsOf } from "@core/ui";
import { AVATAR, ICON } from "../../config/ui";
import type { ChatKind } from "../../domain/types";

/** The round picture of a chat: a photo, a person's initials, or a small sign for groups, barns and pages. */
export function Face({ title, kind, photo, size = AVATAR.row }: { title: string; kind: ChatKind; photo?: string | null; size?: number }) {
  if (kind === "direct" || photo) return <Avatar initials={initialsOf(...(title.split(/\s+/) as [string, string?]))} src={photo} size={size} className="shrink-0" />;
  return (
    <span aria-hidden="true" className="grid shrink-0 place-items-center rounded-full border border-line bg-side text-teal" style={{ width: size, height: size }}>
      <Icon name={kind === "group" ? "profiles" : "farm"} size={ICON.big} />
    </span>
  );
}
