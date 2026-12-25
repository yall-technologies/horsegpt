// What a screen looks like when a part of it is empty or not hooked up: the app's own "nothing here" and "didn't load"
// boxes, whatever they say, and as a second net the words such parts use. Whatever is found has to be listed in the
// change's proof record (scripts/playbook/saas_screens.py), so nobody can call the screen finished without saying it.
import type { Page } from "@playwright/test";

const BLANK = [
  "coming soon", "not connected", "not hooked up", "not set up", "isn.t set up", "not available", "unavailable", "no data", "not found",
  "nothing (?:here|yet|to show)", "no [\\w ,’'-]{1,40} yet(?!\\?)", "not yet", "n.t [\\w ]{1,30} yet", "nothing [\\w ]{1,30} yet", "switched on", "opens? soon", "as soon as", "under construction", "placeholder", "lorem ipsum",
  "sample data", "couldn.t load", "didn.t load", "something went wrong", "try again later",
].join("|");
const LONGEST_LINE = 160;
// The boxes of src/core/ui/empty-state.tsx and error-state.tsx, and the copies made in their shape.
const EMPTY_BOX = ".justify-items-center.text-center h2, .justify-items-start.bg-side > p.font-semibold, [role='alert']";

/** Every empty, fake or dead part the browser can see on this page, as short lines. */
export async function blankParts(page: Page): Promise<string[]> {
  return page.evaluate(({ words, longest, boxes }) => {
    const says = new RegExp(`\\b(?:${words})\\b`, "i");
    const lines = document.body.innerText.split("\n").map((l) => l.trim()).filter(Boolean);
    const out = lines.filter((l) => says.test(l) || /^(none|n\/a)\.?$/i.test(l)).map((l) => l.slice(0, longest));
    for (const box of document.querySelectorAll<HTMLElement>(boxes)) if (box.innerText.trim()) out.push(box.innerText.trim().split("\n")[0]!.slice(0, longest));
    const dashes = lines.filter((l) => /^[–—-]{1,2}$/.test(l)).length;
    if (dashes) out.push("boxes that show only a dash");
    for (const img of document.images) if (img.complete && !img.naturalWidth && img.src) out.push(`picture that didn't load: ${img.alt || "no name"}`);
    for (const a of document.querySelectorAll<HTMLAnchorElement>("a[href='#'], a[href='']")) out.push(`link that goes nowhere: ${a.innerText.trim()}`);
    return [...new Set(out)];
  }, { words: BLANK, longest: LONGEST_LINE, boxes: EMPTY_BOX });
}
