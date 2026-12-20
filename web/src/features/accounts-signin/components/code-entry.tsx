"use client";
import { useEffect, useRef, useState } from "react";
import { cleanCode } from "../domain/phone";

// Six boxes for the texted code. Typing moves to the next box, Backspace goes back, and pasting (or the phone's
// "From Messages" suggestion) fills them all. The joined code goes in a hidden "code" field; onFull fires at 6 digits.
const BARE_5 = 5;
const BARE_6 = 6;
const BARE_1000 = 1000;
export function CodeEntry({ invalid, describedBy, onFull, resetKey }: { invalid?: boolean; describedBy?: string; onFull?: () => void; resetKey?: unknown }) {
  const [digits, setDigits] = useState<string[]>(Array(BARE_6).fill(""));
  const boxes = useRef<(HTMLInputElement | null)[]>([]);
  const code = digits.join("");

  // A new code was sent (or the server said this one was wrong): empty the boxes (during render, React's
  // pattern for resetting state when a prop changes), then put the cursor back in the first box.
  const [seenKey, setSeenKey] = useState(resetKey);
  if (seenKey !== resetKey) {
    setSeenKey(resetKey);
    setDigits(Array(BARE_6).fill(""));
  }
  useEffect(() => { boxes.current[0]?.focus(); }, [resetKey]);

  // All 6 typed: hand over once the hidden field has the full code.
  const full = useRef(onFull);
  useEffect(() => { full.current = onFull; });
  useEffect(() => { if (code.length === BARE_6) full.current?.(); }, [code]);

  function fill(from: number, text: string) {
    const got = cleanCode(text);
    if (!got) return;
    const next = [...digits];
    for (let i = 0; i < got.length && from + i < BARE_6; i++) next[from + i] = got[i] ?? "";
    setDigits(next);
    const last = Math.min(from + got.length, BARE_5);
    boxes.current[last]?.focus();
  }

  return (
    <div className="grid gap-2">
      <input type="hidden" name="code" value={code} />
      <div className="flex gap-2 sm:gap-3" role="group" aria-label="6-digit code" aria-describedby={describedBy}>
        {digits.map((d, i) => (
          <input key={i} ref={(el) => { boxes.current[i] = el; }} value={d} inputMode="numeric" pattern="[0-9]*" maxLength={i === 0 ? BARE_6 : 1}
            autoComplete={i === 0 ? "one-time-code" : "off"} aria-label={`Digit ${i + 1} of 6`} aria-invalid={invalid || undefined}
            className="input h-14 w-0 min-w-0 flex-1 px-0 text-center text-[24px] font-semibold tabular-nums sm:w-14 sm:flex-none"
            onChange={(e) => {
              const v = e.target.value;
              if (v.length > 1) return fill(i, v); // autofill or a fast typist: spread it out
              const next = [...digits];
              next[i] = cleanCode(v);
              setDigits(next);
              if (next[i] && i < BARE_5) boxes.current[i + 1]?.focus();
            }}
            onPaste={(e) => { e.preventDefault(); fill(i, e.clipboardData.getData("text")); }}
            onKeyDown={(e) => {
              if (e.key === "Backspace" && !digits[i] && i > 0) {
                const next = [...digits]; next[i - 1] = ""; setDigits(next); boxes.current[i - 1]?.focus(); e.preventDefault();
              }
              if (e.key === "ArrowLeft" && i > 0) boxes.current[i - 1]?.focus();
              if (e.key === "ArrowRight" && i < BARE_5) boxes.current[i + 1]?.focus();
            }}
            onFocus={(e) => e.target.select()} />
        ))}
      </div>
    </div>
  );
}

// "Send a new code" unlocks 30 seconds after the last one was sent.
export function useCountdown(from: number | undefined, seconds = 30) {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    if (!from) return;
    const t = setInterval(() => setNow(Date.now()), BARE_1000);
    return () => clearInterval(t);
  }, [from]);
  return from ? Math.min(seconds, Math.max(0, Math.ceil((from + seconds * BARE_1000 - now) / BARE_1000))) : 0;
}
