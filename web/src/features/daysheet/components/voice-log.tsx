"use client";
import { useEffect, useRef, useState } from "react";
import { Button, Card } from "@core/ui";
import { recognitionCtor, type Recognition } from "@core/voice/recognition";
import { speechLang } from "@core/voice/speech-lang";
import { saveVoiceAction } from "../actions/save-voice";

export function VoiceLog() {
  const [recording, setRecording] = useState(false);
  const [transcript, setTranscript] = useState("");
  const [status, setStatus] = useState("Dictate or type a barn note to save.");
  const recRef = useRef<Recognition | null>(null);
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
    const Ctor = recognitionCtor();
    if (!Ctor) {
      setStatus("Live speech dictation is unavailable in this browser. Type your barn note below.");
      return;
    }
    try {
      const rec = new Ctor();
      rec.continuous = true;
      rec.interimResults = true;
      rec.lang = speechLang();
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
          ev?.error === "not-allowed"
            ? "Microphone access denied. Type your barn note below."
            : "Dictation interrupted. Review or type your barn note below.",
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
      setStatus("Could not start dictation. Type your barn note below.");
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
        <p>Quick Log by voice</p>
        <label className="grid gap-1">
          Barn note
          <textarea data-own-mic
            className="input min-h-20"
            value={transcript}
            onChange={(e) => setTranscript(e.target.value)}
            placeholder="Dictate or type your barn note"
          />
        </label>
        <div className="flex flex-wrap gap-2">
          <Button type="button" variant="primary" onClick={() => void toggle()}>
            {recording ? "Stop and save" : "Start dictation"}
          </Button>
          <Button type="button" onClick={() => void saveTyped()}>
            Save note
          </Button>
        </div>
        <p role="status">{status}</p>
      </div>
    </Card>
  );
}
