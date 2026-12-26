"use client";
import { useEffect, useState, useTransition } from "react";
import { Button } from "@core/ui";
import { showCode } from "../actions/show-code";

const SHOWN_MS = 30_000;

/** Shows a gate code for half a minute. */
export function CodePeek({ pin, name }: { pin: string; name: string }) {
  const [code, setCode] = useState("");
  const [wrong, setWrong] = useState("");
  const [busy, start] = useTransition();
  useEffect(() => {
    if (!code) return;
    const t = setTimeout(() => setCode(""), SHOWN_MS);
    return () => clearTimeout(t);
  }, [code]);
  if (code) return <p role="status" className="num rounded-[12px] border border-line bg-side px-4 py-2 text-[22px] font-bold" data-no-translate>{code}</p>;
  return (
    <>
      <Button size="sm" icon="eye" disabled={busy} aria-label={`Show the code for ${name}`} onClick={() => start(async () => { const r = await showCode(pin); setCode(r.code ?? ""); setWrong(r.error ?? ""); })}>Show code</Button>
      {wrong && <p role="alert" className="basis-full text-error">{wrong}</p>}
    </>
  );
}
