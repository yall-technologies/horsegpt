// What a screen says when a part of it is empty or not hooked up. Whatever is found has to be listed in the change's
// proof record (scripts/playbook/saas_screens.py), so nobody can call the screen finished without saying it.
import type { Page } from "@playwright/test";

const BLANK = [
  "coming soon", "not connected", "not hooked up", "not set up", "isn.t set up", "not available", "unavailable", "no data", "not found",
  "nothing (?:here|yet|to show)", "no [\\w ,’'-]{1,40} yet(?!\\?)", "not yet", "under construction", "placeholder", "lorem ipsum",
  "sample data", "couldn.t load", "didn.t load", "something went wrong", "try again later",
].join("|");
const LONGEST_LINE = 160;

/** Every empty, fake or dead part the browser can see on this page, as short lines. */
export async function blankParts(page: Page): Promise<string[]> {
  return page.evaluate(({ words, longest }) => {
    const says = new RegExp(`\\b(?:${words})\\b`, "i");
    const lines = document.body.innerText.split("\n").map((l) => l.trim()).filter(Boolean);
    const out = lines.filter((l) => says.test(l)).map((l) => l.slice(0, longest));
    const dashes = lines.filter((l) => /^[–—-]{1,2}$/.test(l)).length;
    if (dashes) out.push("boxes that show only a dash");
    for (const img of document.images) if (img.complete && !img.naturalWidth && img.src) out.push(`picture that didn't load: ${img.alt || "no name"}`);
    for (const a of document.querySelectorAll<HTMLAnchorElement>("a[href='#'], a[href='']")) out.push(`link that goes nowhere: ${a.innerText.trim()}`);
    return [...new Set(out)];
  }, { words: BLANK, longest: LONGEST_LINE });
}
