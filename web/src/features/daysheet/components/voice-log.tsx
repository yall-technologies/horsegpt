"use client";
import { useEffect, useRef, useState } from "react";
import { Button, Card } from "@core/ui";
import { saveVoiceAction } from "../actions/save-voice";

export function VoiceLog() {
  const [recording, setRecording] = useState(false);
  const [transcript, setTranscript] = useState("");
  const [status, setStatus] = useState("Record or type a barn note to save.");
  const streamRef = useRef<MediaStream | null>(null);

  function stopTracks() {
    streamRef.current?.getTracks().forEach((track) => track.stop());
    streamRef.current = null;
  }

  useEffect(() => () => stopTracks(), []);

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
      stopTracks();
      setRecording(false);
      const clean = transcript.trim();
      if (!clean) {
        setStatus("Stopped recording. Enter a note before saving.");
        return;
      }
      await persistNote(clean);
      return;
    }
    try {
      if (!navigator.mediaDevices?.getUserMedia) {
        setStatus("Microphone unavailable on this browser. Type your barn note below.");
        return;
      }
      streamRef.current = await navigator.mediaDevices.getUserMedia({ audio: true });
      setRecording(true);
      setStatus("Recording");
    } catch {
      stopTracks();
      setStatus("Microphone access denied. Type your barn note below.");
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
          <textarea
            className="input min-h-20"
            value={transcript}
            onChange={(e) => setTranscript(e.target.value)}
            placeholder="Dictate or type your barn note"
          />
        </label>
        <div className="flex flex-wrap gap-2">
          <Button type="button" variant="primary" onClick={() => void toggle()}>
            {recording ? "Stop and save" : "Start recording"}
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
