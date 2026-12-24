"use client";
import { useEffect } from "react";
import { useLang } from "@core/i18n/client";
import { reactGate, type Gate } from "../data/react-gate";
import { phraseBook, spanishPhrase, type PhraseBook, type Place } from "@core/i18n/es-phrases";

// Spanish for every screen. Screens are written in English; when the member picks Español, this swaps each
// piece of screen text (and placeholder, label, title and alt text) for its Spanish version from
// src/core/i18n/es-ui.json, which holds every fixed text found in app/, components/ and lib/.
// A line with a number, name or date in it is matched against the patterns in es-phrases.json instead.
// Text the member typed, horse names and AI answers are never in either list, so they stay as they are.
// The list loads only for Spanish, so English pages don't download it.

const ATTRS = ["placeholder", "aria-label", "title", "alt"] as const;
const SKIP = new Set(["SCRIPT", "STYLE", "CODE", "PRE", "NOSCRIPT"]);
// A text box keeps what the member typed, while its hint and spoken label still turn Spanish.
const typed = (el: Element | null) => el?.tagName === "TEXTAREA";
const norm = (s: string) => s.replace(/\s+/g, " ").trim();
type Words = { dict: Record<string, string>; book: PhraseBook };
type Ready = (node: Node) => boolean;
// What each node said before, and what we wrote over it, so switching back to English puts the newest words back
// without a reload and our own Spanish is never read as English.
type Swap = { before: string; after: string };
const textBefore = new Map<Text, Swap>();
const attrBefore = new Map<Element, Record<string, Swap>>();

const placeOf = (el: Element | null): Place => (!el ? 0 : el.closest("button,[role=button]") ? 2 : el.closest("h1,h2,h3,h4,a,label,summary") ? 1 : 0);
const spanish = (line: string, words: Words, place: () => Place) => (line ? words.dict[line] ?? spanishPhrase(line, words.book, place()) : null);

function swapText(node: Text, words: Words) {
  const raw = node.nodeValue;
  if (!raw || raw.length < 2 || textBefore.get(node)?.after === raw) return;
  const es = spanish(norm(raw), words, () => placeOf(node.parentElement));
  if (!es) return;
  const after = (raw.match(/^\s*/)?.[0] ?? "") + es + (raw.match(/\s*$/)?.[0] ?? "");
  textBefore.set(node, { before: raw, after });
  if (after !== raw) node.nodeValue = after;
}

function swapAttrs(el: Element, words: Words) {
  for (const a of ATTRS) {
    const v = el.getAttribute(a);
    const swaps = attrBefore.get(el) ?? {};
    if (!v || swaps[a]?.after === v) continue;
    const es = spanish(norm(v), words, () => (placeOf(el) === 2 ? 2 : 1));
    if (!es) continue;
    attrBefore.set(el, { ...swaps, [a]: { before: v, after: es } });
    if (es !== v) el.setAttribute(a, es);
  }
}

const worth = (n: Node) => (n.nodeType === Node.TEXT_NODE ? Boolean(n.nodeValue?.trim()) : ATTRS.some((a) => (n as Element).hasAttribute(a)));

function walk(root: Node, words: Words, ready: Ready) {
  if (root.nodeType === Node.TEXT_NODE) {
    const p = root.parentElement;
    if (p && !SKIP.has(p.tagName) && !typed(p) && !p.closest("[data-no-translate],[contenteditable=true]") && ready(root)) swapText(root as Text, words);
    return;
  }
  if (root.nodeType !== Node.ELEMENT_NODE) return;
  const el = root as Element;
  if (SKIP.has(el.tagName) || el.closest("[data-no-translate]")) return;
  if (ready(el)) swapAttrs(el, words);
  const tw = document.createTreeWalker(el, NodeFilter.SHOW_ELEMENT | NodeFilter.SHOW_TEXT, {
    acceptNode: (n) => {
      if (n.nodeType === Node.ELEMENT_NODE) {
        const e = n as Element;
        if (SKIP.has(e.tagName) || e.hasAttribute("data-no-translate") || e.getAttribute("contenteditable") === "true") return NodeFilter.FILTER_REJECT;
      }
      return typed(n.parentElement) ? NodeFilter.FILTER_REJECT : NodeFilter.FILTER_ACCEPT;
    },
  });
  for (let n = tw.nextNode(); n; n = tw.nextNode()) {
    if (!worth(n) || !ready(n)) continue;
    if (n.nodeType === Node.TEXT_NODE) swapText(n as Text, words);
    else swapAttrs(n as Element, words);
  }
}

export function DomTranslate() {
  const lang = useLang();
  useEffect(() => {
    if (lang !== "es") return;
    let stop = false;
    let obs: MutationObserver | null = null;
    let gate: Gate | null = null;
    Promise.all([import("@core/i18n/es-ui.json"), import("@core/i18n/es-phrases.json")]).then(([ui, phrases]) => {
      if (stop) return;
      const words: Words = { dict: (ui.default ?? ui) as Record<string, string>, book: phraseBook((phrases.default ?? phrases) as Record<string, string>) };
      const swap = (n: Node) => (n.nodeType === Node.TEXT_NODE ? swapText(n as Text, words) : swapAttrs(n as Element, words));
      const { ready } = (gate = reactGate(swap));
      walk(document.body, words, ready);
      obs = new MutationObserver((list) => {
        for (const r of list) {
          if (r.type === "characterData") walk(r.target, words, ready);
          else if (r.type === "attributes" && r.target.nodeType === Node.ELEMENT_NODE) { if (ready(r.target)) swap(r.target); }
          else r.addedNodes.forEach((n) => walk(n, words, ready));
        }
      });
      obs.observe(document.body, { subtree: true, childList: true, characterData: true, attributes: true, attributeFilter: [...ATTRS] });
    }).catch(() => {});
    return () => {
      stop = true;
      obs?.disconnect();
      gate?.stop();
      textBefore.forEach((v, n) => { if (n.isConnected && n.nodeValue === v.after) n.nodeValue = v.before; });
      attrBefore.forEach((m, el) => { if (el.isConnected) for (const [a, v] of Object.entries(m)) if (el.getAttribute(a) === v.after) el.setAttribute(a, v.before); });
      textBefore.clear();
      attrBefore.clear();
    };
  }, [lang]);
  return null;
}
