"use client";
import { useEffect, useState } from "react";
import { speakableField, type TextField } from "./speakable";

// The text box being typed in right now, on any screen, if it is one that can be spoken.
export function useFocusedField(): TextField | null {
  const [field, setField] = useState<TextField | null>(null);
  useEffect(() => {
    const look = () => setField(speakableField(document.activeElement));
    const later = () => setTimeout(look);
    look();
    document.addEventListener("focusin", look);
    document.addEventListener("focusout", later);
    return () => { document.removeEventListener("focusin", look); document.removeEventListener("focusout", later); };
  }, []);
  return field;
}
