"use client";
import { useState } from "react";
import { Button } from "@core/ui/button";

// "Read it to me" (R32 voice): the phone reads the brief aloud with its own voice; nothing is sent anywhere.
export function ReadAloud({ text }: { text: string }) {
  const [on, setOn] = useState(false);
  const toggle = () => {
    if (!("speechSynthesis" in window)) return;
    if (on) { window.speechSynthesis.cancel(); setOn(false); return; }
    const u = new SpeechSynthesisUtterance(text.replace(/\[\d+\]/g, ""));
    u.onend = () => setOn(false);
    window.speechSynthesis.speak(u);
    setOn(true);
  };
  return <Button icon={on ? "stop" : "speaker"} onClick={toggle}>{on ? "Stop reading" : "Read it to me"}</Button>;
}
