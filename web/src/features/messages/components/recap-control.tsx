"use client";
import { useEffect } from "react";
import { recapConsentAction } from "../actions/recap-consent-action";
import { recapLineAction } from "../actions/recap-line-action";
import type { RecapStatus } from "../services/call-recap-status";

// "Recap this call" on the call screen. Only when everyone on the call has said yes does this phone send its own
// speaker's finished sentences (words only, never audio). Anyone saying no stops it at once.
type Recognition = { continuous: boolean; interimResults: boolean; onresult: ((e: { resultIndex: number; results: ArrayLike<ArrayLike<{ transcript: string }> & { isFinal: boolean }> }) => void) | null; onend: (() => void) | null; start(): void; stop(): void };
type RecognitionCtor = new () => Recognition;

export function RecapControl({ callId, status }: { callId: string; status: RecapStatus }) {
  const listening = status.ready && status.mine;
  useEffect(() => {
    if (!listening) return;
    const w = window as unknown as { SpeechRecognition?: RecognitionCtor; webkitSpeechRecognition?: RecognitionCtor };
    const Ctor = w.SpeechRecognition ?? w.webkitSpeechRecognition;
    if (!Ctor) return;
    const r = new Ctor();
    let live = true;
    r.continuous = true;
    r.interimResults = false;
    r.onresult = (e) => {
      for (let i = e.resultIndex; i < e.results.length; i++) {
        const res = e.results[i];
        const text = res?.[0]?.transcript?.trim();
        if (res?.isFinal && text) void recapLineAction({ call: callId, text });
      }
    };
    r.onend = () => { if (live) r.start(); };
    r.start();
    return () => { live = false; r.stop(); };
  }, [listening, callId]);
  return (
    <form action={recapConsentAction} className="flex flex-wrap items-center justify-center gap-2 text-[15px]">
      <input type="hidden" name="call" value={callId} /><input type="hidden" name="yes" value={status.mine ? "0" : "1"} />
      <span role="status">{status.ready ? "Recap on: everyone agreed." : `Recap: ${status.agreed} of ${status.people} agreed.`}</span>
      <button type="submit" className="btn btn-secondary min-h-11">{status.mine ? "Stop recap" : "Recap this call"}</button>
    </form>
  );
}
