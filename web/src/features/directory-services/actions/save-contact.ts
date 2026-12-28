"use server";
import { isId, no, STALE, told, type BizAction } from "../data/form";
import { boxes, list, text, whole } from "../domain/form-parts";
import { savePage } from "../data/save-page";

/** Phone, email, address, how far it travels and what to keep off the page. */
export const saveContact: BizAction = async (_, f) => {
  const page = text(f, "page");
  if (!isId(page)) return STALE;
  const comes = f.get("comes_to_you") === "on";
  if (comes && !whole(f, "area_miles")) return no("How many miles do you travel? Put a number, like 60.");
  return told(await savePage(page, { ...boxes(f, ["phone", "email", "address", "area_note"]), comes_to_you: comes, area_miles: whole(f, "area_miles"), hidden_facts: list(f, "hidden_facts") }), "Saved. It's on your page now.");
};
