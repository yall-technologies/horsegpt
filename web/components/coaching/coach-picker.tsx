"use client";
import { PersonPicker } from "@features/social-feed";

// Pick a coach by typing their name. The chosen member's public handle goes in the hidden "coach_handle" field.
export function CoachPicker({ idPrefix, label = "Your coach" }: { idPrefix: string; label?: string }) {
  return <PersonPicker idPrefix={idPrefix} label={label} fieldName="coach_handle"
    hint="Type a name, then tap your coach. Riders under 18 can share only with people they follow or ride with." />;
}
