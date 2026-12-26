import { buttonClass } from "@core/ui/button";
import { Icon } from "@core/ui/icons";
import { ringBell } from "../actions/ring-bell";
import { setChoice } from "../actions/set-choice";
import { QuickForm } from "./quick-form";

type Who = { kind: "member" | "profile"; id: string; name: string; favorite: boolean; bell: boolean };

/** Two buttons beside somebody I follow: show them under Favorites, and tell me when they post. */
export function Marks({ who }: { who: Who }) {
  const look = (on: boolean) => buttonClass(on ? "gold" : "secondary", "sm");
  return (
    <div className="flex flex-wrap gap-2">
      <QuickForm action={setChoice} hidden={{ choice: "favorite", kind: who.kind, target: who.id, on: who.favorite ? "0" : "1", said: "Saved." }}>
        <button type="submit" aria-pressed={who.favorite} aria-label={`Favorite: ${who.name}`} className={look(who.favorite)}><Icon name="star" size={18} />Favorite</button>
      </QuickForm>
      <QuickForm action={ringBell} hidden={{ kind: who.kind, target: who.id, on: who.bell ? "0" : "1" }}>
        <button type="submit" aria-pressed={who.bell} aria-label={`Tell me when they post: ${who.name}`} className={look(who.bell)}><Icon name="bell" size={18} />Tell me when they post</button>
      </QuickForm>
    </div>
  );
}
