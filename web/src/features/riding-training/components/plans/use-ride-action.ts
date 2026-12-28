"use client";
import { useActionState } from "react";
import type { FormResult } from "../../data/action-shared";

type Action = (prev: FormResult, f: FormData) => Promise<FormResult>;

/** useActionState for the riding actions: no signal becomes a plain message, and a move to another page still happens. */
export function useRideAction(run: Action) {
  return useActionState<FormResult, FormData>(async (prev, fd) => {
    try { return await run(prev, fd); } catch (e) {
      if (e && typeof e === "object" && "digest" in e) throw e; // a redirect
      return { ok: false, message: "No signal. Nothing was saved: try again." };
    }
  }, null);
}
