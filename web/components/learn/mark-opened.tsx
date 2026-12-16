"use client";
import { useEffect } from "react";
import { markOpened } from "@/app/(app)/learn/actions";

// Records "opened" for continue-where-you-left-off once the lesson is on screen (not on link prefetch).
export function MarkOpened({ lessonId }: { lessonId: string }) {
  useEffect(() => { void markOpened(lessonId).catch(() => {}); }, [lessonId]);
  return null;
}
