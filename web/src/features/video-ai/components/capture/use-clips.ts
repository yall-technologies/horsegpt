"use client";
import { useEffect, useState } from "react";
import { videoProblem } from "../media";

export type Clip = { id: string; file: File; recorded: boolean; fps: number | null; logId: string | null };

/** The videos filmed or added on this screen, handled one after another. */
export function useClips(maxMb: number) {
  const [clips, setClips] = useState<Clip[]>([]);
  const [problems, setProblems] = useState<string[]>([]);
  const unsaved = clips.some((c) => !c.logId);

  useEffect(() => {
    if (!unsaved) return;
    const warn = (e: BeforeUnloadEvent) => e.preventDefault();
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [unsaved]);

  function add(files: File[], recorded = false, fps: number | null = null) {
    const checked = files.map((file) => ({ file, problem: videoProblem(file, { maxMb }) }));
    setProblems(checked.flatMap(({ file, problem }) => (problem ? [`${file.name}: ${problem}`] : [])));
    const added = checked.filter((c) => !c.problem).map(({ file }) => ({ id: crypto.randomUUID(), file, recorded, fps, logId: null }));
    setClips((all) => [...all, ...added]);
    return added;
  }
  const saved = (id: string, logId: string) => setClips((all) => all.map((c) => (c.id === id ? { ...c, logId } : c)));
  const drop = (id: string) => setClips((all) => all.filter((c) => c.id !== id));
  return { clips, problems, add, saved, drop };
}
