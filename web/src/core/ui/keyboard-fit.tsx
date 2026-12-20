"use client";
import { useEffect } from "react";

// Phone keyboards (iPhone above all) cover the bottom of the screen without shrinking the page, then slide the
// whole page up, so forms lose their top bar and the field being typed in can end up under the keys.
// While a keyboard is open this keeps every screen inside the part that is still visible:
//  --app-h   visible height (the app shell and chat use it)
//  --vv-top  where the visible part starts, --vv-h its height (open sheets/dialogs use them, see globals.css)
//  html[data-kb] marks "keyboard open"
// and it scrolls the focused field into the middle of its own scroll box instead of moving the page.
const BARE_8 = 8;
const BARE_60 = 60;
const BARE_120 = 120;
const BARE_320 = 320;
export function KeyboardFit() {
  useEffect(() => {
    const vv = window.visualViewport;
    if (!vv) return;
    const root = document.documentElement;
    let raf = 0;
    const open = () => vv.height < window.innerHeight - BARE_120; // a keyboard, not just the address bar moving
    const fit = () => {
      cancelAnimationFrame(raf);
      raf = requestAnimationFrame(() => {
        if (open()) {
          const top = document.scrollingElement;
          if (top && top.scrollTop !== 0 && !document.querySelector("dialog[open]")) top.scrollTo(0, 0);
          root.dataset.kb = "1";
          root.style.setProperty("--app-h", `${Math.round(vv.height)}px`);
          root.style.setProperty("--vv-h", `${Math.round(vv.height)}px`);
          root.style.setProperty("--vv-top", `${Math.round(vv.offsetTop)}px`);
        } else {
          delete root.dataset.kb;
          root.style.removeProperty("--app-h");
          root.style.removeProperty("--vv-h");
          root.style.removeProperty("--vv-top");
        }
      });
    };
    const onFocus = (e: FocusEvent) => {
      const el = e.target as HTMLElement | null;
      if (!el || !el.matches("input:not([type=checkbox]):not([type=radio]):not([type=button]):not([type=submit]):not([type=file]), textarea, select, [contenteditable=true]")) return;
      // Wait for the keyboard to finish opening, then bring the field into view inside its own scroll box.
      window.setTimeout(() => { fit(); window.setTimeout(() => reveal(el), BARE_60); }, BARE_320);
    };
    fit();
    vv.addEventListener("resize", fit);
    vv.addEventListener("scroll", fit);
    window.addEventListener("scroll", fit, { passive: true });
    document.addEventListener("focusin", onFocus);
    return () => {
      cancelAnimationFrame(raf);
      vv.removeEventListener("resize", fit);
      vv.removeEventListener("scroll", fit);
      window.removeEventListener("scroll", fit);
      document.removeEventListener("focusin", onFocus);
    };
  }, []);
  return null;
}

function scrollBox(el: HTMLElement): HTMLElement | null {
  for (let p = el.parentElement; p; p = p.parentElement) {
    const s = getComputedStyle(p);
    if (/(auto|scroll)/.test(s.overflowY) && p.scrollHeight > p.clientHeight) return p;
  }
  return null;
}

export function reveal(el: HTMLElement) {
  if (!document.contains(el)) return;
  const vv = window.visualViewport;
  const box = scrollBox(el);
  const r = el.getBoundingClientRect();
  const visTop = vv ? vv.offsetTop : 0;
  const visBottom = visTop + (vv ? vv.height : window.innerHeight);
  const area = box ? box.getBoundingClientRect() : null;
  const top = Math.max(visTop, area ? area.top : visTop);
  const bottom = Math.min(visBottom, area ? area.bottom : visBottom);
  if (r.top >= top + BARE_8 && r.bottom <= bottom - BARE_8) return; // already fully visible
  const shift = r.top + r.height / 2 - (top + bottom) / 2;
  if (box) box.scrollTop += shift;
  else window.scrollBy(0, shift);
}
