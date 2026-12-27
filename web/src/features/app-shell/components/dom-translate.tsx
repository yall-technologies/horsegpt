"use client";
import { useEffect } from "react";
import { useLang } from "@core/i18n/client";
import { waitsForReact } from "../domain/waits-for-react";

// Spanish for every screen. Screens are written in English; when the member picks Español, this swaps each
// piece of screen text (and placeholder, label, title and alt text) for its Spanish version from
// src/core/i18n/es-ui.json, which holds every fixed text found in app/, components/ and lib/.
// Text the member typed, horse names and AI answers are never in that list, so they stay as they are.
// The list loads only for Spanish, so English pages don't download it.
// A piece of the page React hasn't taken over yet is left alone until it has: changing its words first makes React throw the piece
// away and draw it again, and whatever the member had typed in it goes with it.

const ATTRS = ["placeholder", "aria-label", "title", "alt"] as const;
const SKIP = new Set(["SCRIPT", "STYLE", "CODE", "PRE", "TEXTAREA", "NOSCRIPT"]);
const LOOK_AGAIN_MS = 100;
const GIVE_UP_MS = 15_000; // never leave a piece in English for good
const norm = (s: string) => s.replace(/\s+/g, " ").trim();
// What each node said before, so switching back to English puts it back without a reload.
const textBefore = new Map<Text, string>();
const attrBefore = new Map<Element, Record<string, string>>();

function swapText(node: Text, dict: Record<string, string>) {
  const raw = node.nodeValue;
  if (!raw || raw.length < 2) return;
  const key = norm(raw);
  const es = key && dict[key];
  if (!es || es === key) return; // same word in both languages: writing it again would wake the watcher forever
  const lead = raw.match(/^\s*/)?.[0] ?? "";
  const tail = raw.match(/\s*$/)?.[0] ?? "";
  if (!textBefore.has(node)) textBefore.set(node, raw);
  node.nodeValue = lead + es + tail;
}

function swapAttrs(el: Element, dict: Record<string, string>) {
  for (const a of ATTRS) {
    const v = el.getAttribute(a);
    if (!v) continue;
    const es = dict[norm(v)];
    if (!es || es === norm(v)) continue;
    const before = attrBefore.get(el) ?? {};
    if (!(a in before)) { before[a] = v; attrBefore.set(el, before); }
    el.setAttribute(a, es);
  }
}

function walk(root: Node, dict: Record<string, string>, later: (el: Element) => boolean) {
  if (root.nodeType === Node.TEXT_NODE) {
    const p = root.parentElement;
    if (p && !SKIP.has(p.tagName) && !p.closest("[data-no-translate],[contenteditable=true]")) swapText(root as Text, dict);
    return;
  }
  if (root.nodeType !== Node.ELEMENT_NODE) return;
  const el = root as Element;
  if (SKIP.has(el.tagName) || el.closest("[data-no-translate]") || later(el)) return;
  swapAttrs(el, dict);
  const tw = document.createTreeWalker(el, NodeFilter.SHOW_ELEMENT | NodeFilter.SHOW_TEXT, {
    acceptNode: (n) => {
      if (n.nodeType === Node.ELEMENT_NODE) {
        const e = n as Element;
        if (SKIP.has(e.tagName) || e.hasAttribute("data-no-translate") || e.getAttribute("contenteditable") === "true" || later(e)) return NodeFilter.FILTER_REJECT;
      }
      return NodeFilter.FILTER_ACCEPT;
    },
  });
  for (let n = tw.nextNode(); n; n = tw.nextNode()) {
    if (n.nodeType === Node.TEXT_NODE) swapText(n as Text, dict);
    else swapAttrs(n as Element, dict);
  }
}

export function DomTranslate() {
  const lang = useLang();
  useEffect(() => {
    if (lang !== "es") return;
    let stop = false;
    let obs: MutationObserver | null = null;
    let timer: ReturnType<typeof setTimeout> | undefined;
    const waiting = new Map<Element, number>();
    const later = (el: Element) => {
      if (!waitsForReact(el)) return false;
      const since = waiting.get(el) ?? Date.now();
      if (Date.now() - since > GIVE_UP_MS) return false;
      waiting.set(el, since);
      return true;
    };
    import("@core/i18n/es-ui.json").then((m) => {
      if (stop) return;
      const dict = (m.default ?? m) as Record<string, string>;
      const put = (n: Node) => walk(n, dict, later);
      const lookAgain = () => {
        for (const el of [...waiting.keys()]) {
          if (el.isConnected && later(el)) continue;
          waiting.delete(el);
          if (el.isConnected) put(el);
        }
        if (waiting.size) timer = setTimeout(lookAgain, LOOK_AGAIN_MS);
      };
      const start = (nodes: Iterable<Node>) => {
        for (const n of nodes) put(n);
        clearTimeout(timer);
        if (waiting.size) timer = setTimeout(lookAgain, LOOK_AGAIN_MS);
      };
      start([document.body]);
      obs = new MutationObserver((list) => {
        const changed: Node[] = [];
        for (const r of list) {
          if (r.type === "characterData") changed.push(r.target);
          else if (r.type === "attributes" && r.target.nodeType === Node.ELEMENT_NODE) swapAttrs(r.target as Element, dict);
          else changed.push(...r.addedNodes);
        }
        start(changed);
      });
      obs.observe(document.body, { subtree: true, childList: true, characterData: true, attributes: true, attributeFilter: [...ATTRS] });
    }).catch(() => {});
    return () => {
      stop = true;
      obs?.disconnect();
      clearTimeout(timer);
      textBefore.forEach((v, n) => { if (n.isConnected) n.nodeValue = v; });
      attrBefore.forEach((m, el) => { if (el.isConnected) for (const [a, v] of Object.entries(m)) el.setAttribute(a, v); });
      textBefore.clear();
      attrBefore.clear();
    };
  }, [lang]);
  return null;
}
