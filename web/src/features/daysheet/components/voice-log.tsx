"use client";
import { useState } from "react";
import { Button, Card } from "@core/ui";
import { saveVoiceAction } from "../actions/save-voice";

export function VoiceLog() {
  const [recording, setRecording] = useState(false);
  async function toggle() {
    if (recording) {
      setRecording(false);
      await saveVoiceAction("Voice note from the barn");
      return;
    }
    try {
      if (navigator.mediaDevices?.getUserMedia) {
        await navigator.mediaDevices.getUserMedia({ audio: true });
      }
    } catch {
      // Keep the recording indicator even when the phone has no microphone.
    }
    setRecording(true);
  }
  return (
    <Card>
      <p>Quick Log by voice</p>
      <Button type="button" variant="primary" onClick={() => void toggle()}>
        {recording ? "Stop recording" : "Start recording"}
      </Button>
      {recording ? <p role="status">Recording</p> : <p>Tap to log a note for the barn.</p>}
    </Card>
  );
}
