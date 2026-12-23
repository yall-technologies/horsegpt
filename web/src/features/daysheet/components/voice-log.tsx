"use client";
import { useEffect, useRef, useState } from "react";
import { Button, Card } from "@core/ui";
import { saveVoiceAction } from "../actions/save-voice";

type SpeechAlt = { transcript?: string };
type SpeechResult = { [index: number]: SpeechAlt | undefined };
type SpeechEventLike = { results: { length: number; [index: number]: SpeechResult | undefined } };
type SpeechErrorEventLike = { error?: string };
type SpeechRecognitionLike = {
  continuous: boolean;
  interimResults: boolean;
  lang: string;
  onresult: ((ev: SpeechEventLike) => void) | null;
  onerror: ((ev: SpeechErrorEventLike) => void) | null;
  onend: (() => void) | null;
  start: () => void;
  stop: () => void;
};
type SpeechRecognitionCtor = new () => SpeechRecognitionLike;

function getSpeechCtor(): SpeechRecognitionCtor | null {
  if (typeof window === "undefined") return null;
  const w = window as unknown as {
    SpeechRecognition?: SpeechRecognitionCtor;
    webkitSpeechRecognition?: SpeechRecognitionCtor;
  };
  return w.SpeechRecognition ?? w.webkitSpeechRecognition ?? null;
}

export function VoiceLog() {
  const [recording, setRecording] = useState(false);
  const [transcript, setTranscript] = useState("");
  const [status, setStatus] = useState("");
  const recRef = useRef<SpeechRecognitionLike | null>(null);
  const transcriptRef = useRef("");
  useEffect(() => {
    transcriptRef.current = transcript;
  }, [transcript]);

  function stopDictation() {
    try {
      recRef.current?.stop();
    } catch {
      // Recognition may already be stopped.
    }
    recRef.current = null;
  }

  useEffect(() => () => stopDictation(), []);

  async function persistNote(clean: string) {
    try {
      const res = await saveVoiceAction(clean);
      if (res?.ok) {
        setTranscript("");
        setStatus("Saved barn note.");
      } else {
        setStatus(res?.error || "Could not save barn note.");
      }
    } catch {
      setStatus("Could not save barn note.");
    }
  }

  async function toggle() {
    if (recording) {
      stopDictation();
      setRecording(false);
      const clean = transcriptRef.current.trim();
      if (!clean) {
        setStatus("Stopped dictation. Enter a note before saving.");
        return;
      }
      await persistNote(clean);
      return;
    }
    const Ctor = getSpeechCtor();
    if (!Ctor) {
      setStatus("This browser can't listen. Type your note instead.");
      return;
    }
    try {
      const rec = new Ctor();
      rec.continuous = true;
      rec.interimResults = true;
      rec.lang = "en-US";
      rec.onresult = (ev) => {
        const parts: string[] = [];
        for (let i = 0; i < ev.results.length; i += 1) {
          const text = ev.results[i]?.[0]?.transcript?.trim();
          if (text) parts.push(text);
        }
        setTranscript(parts.join(" "));
      };
      rec.onerror = (ev) => {
        setRecording(false);
        recRef.current = null;
        setStatus(
          ev.error === "not-allowed"
            ? "The microphone is off for this site. Type your note instead."
            : "It stopped listening. Check your note, or type it.",
        );
      };
      rec.onend = () => {
        setRecording(false);
        recRef.current = null;
      };
      recRef.current = rec;
      rec.start();
      setRecording(true);
      setStatus("Listening");
    } catch {
      stopDictation();
      setStatus("It couldn't start listening. Type your note instead.");
    }
  }

  async function saveTyped() {
    const clean = transcript.trim();
    if (!clean) {
      setStatus("Enter a note before saving.");
      return;
    }
    await persistNote(clean);
  }

  return (
    <Card>
      <div className="grid gap-2">
        <h2 className="text-[18px]">Barn note</h2>
        <label className="grid gap-1">
          <span className="sr-only">Barn note</span>
          <textarea
            className="input min-h-20"
            value={transcript}
            onChange={(e) => setTranscript(e.target.value)}
            placeholder="Speak or type a note"
          />
        </label>
        <div className="flex flex-wrap gap-2">
          <Button type="button" variant="primary" onClick={() => void toggle()}>
            {recording ? "Stop and save" : "Speak"}
          </Button>
          <Button type="button" onClick={() => void saveTyped()}>
            Save note
          </Button>
        </div>
        {status ? <p role="status" className="text-[15px] text-muted">{status}</p> : null}
      </div>
    </Card>
  );
}
