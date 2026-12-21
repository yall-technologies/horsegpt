"use client";
import { useState } from "react";
import { Button, Card } from "@core/ui";

export function VoiceLog() {
  const [recording, setRecording] = useState(false);
  async function toggle() {
    if (recording) {
      setRecording(false);
      return;
    }
    if (!navigator.mediaDevices?.getUserMedia) {
      setRecording(true);
      return;
    }
    await navigator.mediaDevices.getUserMedia({ audio: true });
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
