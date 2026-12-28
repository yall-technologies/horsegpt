"use client";
import { useCallback, useRef, type TouchEvent } from "react";
import { usePathname, useRouter } from "next/navigation";
import { pathIsOff } from "@core/switches/app-paths";

const MOBILE_MAX_WIDTH_PX = 768;
const SWIPE_MIN_DISTANCE_PX = 56;
const HORIZONTAL_DOMINANCE_RATIO = 1.4;
const VERTICAL_CANCEL_RATIO = 1.1;
const SWIPE_MAX_DURATION_MS = 600;
const SCROLL_SLOP_PX = 4;

// Ordered primary thumb-bar surfaces for horizontal mobile swipe navigation.
export const SWIPE_ROUTES = ["/feed", "/horses", "/chat", "/wallet"] as const;

type SwipeTrack = {
  startX: number;
  startY: number;
  lastX: number;
  lastY: number;
  startTime: number;
  cancelled: boolean;
};

function matchesRoute(path: string, route: string): boolean {
  if (route === "/wallet" && (path === "/money" || path.startsWith("/money/"))) return true;
  return path === route || path.startsWith(`${route}/`);
}

function activeSwipeIndex(path: string): number {
  return SWIPE_ROUTES.findIndex((route) => matchesRoute(path, route));
}

function isInteractiveOrHorizontallyScrollable(target: EventTarget | null): boolean {
  if (!(target instanceof HTMLElement)) return false;
  let el: HTMLElement | null = target;
  while (el && el !== document.body) {
    const tag = el.tagName;
    if (tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT") return true;
    if (el.isContentEditable) return true;
    if (el.dataset.noSwipe !== undefined || el.getAttribute("role") === "slider") return true;
    if (el.scrollWidth > el.clientWidth + SCROLL_SLOP_PX) {
      const overflowX = window.getComputedStyle(el).overflowX;
      if (overflowX === "auto" || overflowX === "scroll") return true;
    }
    el = el.parentElement;
  }
  return false;
}

// Zero-dependency horizontal touch swipe hook for mobile primary tabs.
// Yields immediately to vertical scrolling, form inputs, and horizontally scrollable containers.
// A screen whose app is switched off is stepped over.
export function useSwipeNav(off: readonly string[] = []) {
  const path = usePathname();
  const router = useRouter();
  const trackRef = useRef<SwipeTrack | null>(null);

  const onTouchStart = useCallback((e: TouchEvent<HTMLElement>) => {
    if (typeof window === "undefined" || window.innerWidth >= MOBILE_MAX_WIDTH_PX) {
      trackRef.current = null;
      return;
    }
    if (e.touches.length !== 1 || activeSwipeIndex(path) === -1) {
      trackRef.current = null;
      return;
    }
    if (isInteractiveOrHorizontallyScrollable(e.target)) {
      trackRef.current = null;
      return;
    }
    const touch = e.touches[0];
    if (!touch) return;
    trackRef.current = {
      startX: touch.clientX,
      startY: touch.clientY,
      lastX: touch.clientX,
      lastY: touch.clientY,
      startTime: Date.now(),
      cancelled: false,
    };
  }, [path]);

  const onTouchMove = useCallback((e: TouchEvent<HTMLElement>) => {
    const track = trackRef.current;
    if (!track || track.cancelled || e.touches.length !== 1) return;
    const touch = e.touches[0];
    if (!touch) return;
    track.lastX = touch.clientX;
    track.lastY = touch.clientY;
    const dx = Math.abs(track.lastX - track.startX);
    const dy = Math.abs(track.lastY - track.startY);
    if (dy > dx * VERTICAL_CANCEL_RATIO) {
      track.cancelled = true;
    }
  }, []);

  const onTouchEnd = useCallback(() => {
    const track = trackRef.current;
    trackRef.current = null;
    if (!track || track.cancelled) return;
    const elapsed = Date.now() - track.startTime;
    if (elapsed > SWIPE_MAX_DURATION_MS) return;
    const dx = track.lastX - track.startX;
    const dy = track.lastY - track.startY;
    if (Math.abs(dx) < SWIPE_MIN_DISTANCE_PX) return;
    if (Math.abs(dx) <= Math.abs(dy) * HORIZONTAL_DOMINANCE_RATIO) return;

    const currentIdx = activeSwipeIndex(path);
    if (currentIdx === -1) return;
    const ahead = dx < 0 ? SWIPE_ROUTES.slice(currentIdx + 1) : SWIPE_ROUTES.slice(0, currentIdx).reverse();
    const nextRoute = ahead.find((route) => !pathIsOff(route, off));
    if (nextRoute) router.push(nextRoute);
  }, [path, router, off]);

  return { onTouchStart, onTouchMove, onTouchEnd };
}
