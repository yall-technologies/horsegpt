"use client";
import { useEffect, useRef } from "react";
import { countTap } from "../actions/count-tap";
import { seenAsk } from "../actions/seen-ask";

/** Counts a visit, or marks a request as read, once somebody really has the page open. A page loaded ahead of time isn't a visit. */
export function CountView({ page, ask }: { page: string; ask?: string }) {
  const done = useRef(false);
  useEffect(() => {
    if (done.current) return;
    done.current = true;
    void (ask ? seenAsk(page, ask) : countTap(page, "view"));
  }, [page, ask]);
  return null;
}
