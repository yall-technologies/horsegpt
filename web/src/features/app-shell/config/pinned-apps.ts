"use client";
import { useCallback, useMemo, useSyncExternalStore } from "react";
import type { IconName } from "@core/ui/icons";
import { hasMoved } from "@core/config/moved-screens";
import { STORE } from "@features/catalog";
import { currentPins } from "./current-pins";

const PINNED_STORAGE_KEY = "hg.apps.pinned";
const PINNED_EVENT = "hg-apps-pinned";
const MAX_PINNED_APPS = 8;

export const DEFAULT_PINNED_IDS: readonly string[] = [
  "chat-ai",
  "my-horses",
  "today-reminders",
  "events-entries",
  "money",
];

export const CATEGORY_ORDER: readonly string[] = [
  "AI & Search",
  "Horses",
  "Barn & Care",
  "Events",
  "Community",
  "Business",
  "Tools",
];

export type DockAppItem = {
  id: string;
  name: string;
  subtitle: string;
  category: string;
  href: string;
  icon: IconName;
  tileTone: string;
};

const ICON_BY_APP: Readonly<Record<string, IconName>> = {
  "chat-ai": "sparkles",
  "social-feed": "newsfeed",
  messages: "envelope",
  "my-horses": "horse",
  "horse-health": "shield",
  "uploads-documents": "doc",
  "barn-manager": "farm",
  "today-reminders": "today",
  "results-standings": "trophy",
  "events-entries": "ticket",
  "producer-office": "flag",
  "riding-training": "gauge",
  "video-ai": "video",
  "breeding-stallions": "heart",
  "directory-services": "profiles",
  marketplace: "gavel",
  money: "wallet",
  learn: "book",
  "racing-fan": "ribbon",
  "travel-hauling": "map",
  "cattle-stock": "farm",
  tools: "ruler",
  "invites-affiliates": "invite",
  corral: "newsfeed",
  clubs: "profiles",
  horsepages: "pin",
  academy: "book",
  crm: "user",
  "business-studio": "database",
  yallsify: "globe",
  stablebook: "horse",
  papertrail: "file",
  vetvault: "shield",
  barnboss: "farm",
  stallionrow: "dna",
  daysheet: "calendar",
  haulroute: "map",
  ranchsky: "sun",
  herdbook: "farm",
  acrebook: "map",
  hayfield: "sun",
  homestead: "farm",
  barnpets: "heart",
  safehaven: "shield",
  ranchwatch: "eye",
  barnkit: "ruler",
  brandbook: "ribbon",
  "feed-tack-store": "wallet",
};

export function iconForApp(id: string): IconName {
  return ICON_BY_APP[id] ?? "areas";
}

export function tileToneForBg(bgHex: string): string {
  const normalized = bgHex.toUpperCase();
  if (normalized === "#F2C14E") return "bg-gold text-ink border-gold-line";
  if (normalized === "#F8F4EA") return "bg-side text-teal border-line";
  if (normalized === "#14201F") return "bg-ink text-white border-ink";
  return "bg-teal text-white border-teal";
}

export function getStoreApps(): DockAppItem[] {
  return Object.entries(STORE)
    .filter(([, row]) => !row.hiddenFromStore && Boolean(row.universalPath) && !hasMoved(row.universalPath))
    .map(([id, row]) => ({
      id,
      name: row.storeName,
      subtitle: row.tagline,
      category: row.storeCategory,
      href: row.universalPath,
      icon: iconForApp(id),
      tileTone: tileToneForBg(row.iconBgHex),
    }));
}

function subscribePinned(cb: () => void) {
  window.addEventListener("storage", cb);
  window.addEventListener(PINNED_EVENT, cb);
  return () => {
    window.removeEventListener("storage", cb);
    window.removeEventListener(PINNED_EVENT, cb);
  };
}

function readPinnedSnapshot(): string {
  try {
    return localStorage.getItem(PINNED_STORAGE_KEY) || "";
  } catch {
    return "";
  }
}

export function usePinnedApps() {
  const raw = useSyncExternalStore(subscribePinned, readPinnedSnapshot, () => "");

  const pinnedIds = useMemo<string[]>(() => {
    if (!raw) return [...DEFAULT_PINNED_IDS];
    try {
      const parsed: unknown = JSON.parse(raw);
      if (Array.isArray(parsed)) {
        const clean = currentPins(parsed.filter((v): v is string => typeof v === "string"));
        if (clean.length > 0) return clean;
      }
    } catch {
      // ignore malformed localStorage
    }
    return [...DEFAULT_PINNED_IDS];
  }, [raw]);

  const togglePin = useCallback((id: string) => {
    const exists = pinnedIds.includes(id);
    const next = exists
      ? pinnedIds.filter((item) => item !== id)
      : [id, ...pinnedIds].slice(0, MAX_PINNED_APPS);
    try {
      localStorage.setItem(PINNED_STORAGE_KEY, JSON.stringify(next));
    } catch {
      // ignore private browsing storage failure
    }
    window.dispatchEvent(new Event(PINNED_EVENT));
  }, [pinnedIds]);

  const isPinned = useCallback((id: string) => pinnedIds.includes(id), [pinnedIds]);

  return { pinnedIds, isPinned, togglePin };
}
