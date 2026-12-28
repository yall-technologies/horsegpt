"use client";
import { useRef, useState } from "react";
import { Dialog } from "@/components/riding/dialog";
import type { CardKind, ChatCard, RoomRules, PageReply } from "../../domain/types";
import { LaterForm } from "../later/later-form";
import { MenuLine } from "../parts/menu-line";
import { CardPicker } from "./card-picker";
import { PlaceForm } from "./place-form";
import { PollForm } from "./poll-form";

type Props = {
  open: boolean; onClose: () => void; rules: RoomRules; chat: string; replies: PageReply[]; text: string; onFiles: (f: File[]) => void; onCard: (c: Partial<ChatCard>) => void; onWords: (w: string) => void;
};
type Step = CardKind | "later" | "replies" | null;
const TITLE: Record<Exclude<Step, null>, string> = {
  animal: "Share a horse", profile: "Share a page", event: "Share an event", place: "Share where you are", poll: "Ask a question", checklist: "Make a checklist", later: "Send later", replies: "Saved replies",
};

export function AttachSheet({ open, onClose, rules, chat, replies, text, onFiles, onCard, onWords }: Props) {
  const [step, setStep] = useState<Step>(null);
  const photos = useRef<HTMLInputElement>(null);
  const camera = useRef<HTMLInputElement>(null);
  const papers = useRef<HTMLInputElement>(null);
  const close = () => { setStep(null); onClose(); };
  const took = (el: HTMLInputElement) => { const f = [...(el.files ?? [])]; el.value = ""; if (f.length) onFiles(f); };
  const card = (c: Partial<ChatCard>) => { setStep(null); onCard(c); };
  return (
    <>
      <input ref={photos} type="file" multiple accept="image/jpeg,image/png,image/webp,video/mp4,video/quicktime,video/webm" className="hidden" aria-label="Photos and videos" onChange={(e) => took(e.target)} />
      <input ref={camera} type="file" accept="image/*" capture="environment" className="hidden" aria-label="Take a photo" onChange={(e) => took(e.target)} />
      <input ref={papers} type="file" multiple accept="application/pdf,audio/*" className="hidden" aria-label="PDF or sound file" onChange={(e) => took(e.target)} />
      <Dialog open={open} onClose={close} title={step ? TITLE[step] : "Add to your message"}>
        {step === null ? (
          <div className="grid gap-1 sm:grid-cols-2">
            <MenuLine icon="image" onClick={() => photos.current?.click()}>Photos and videos</MenuLine>
            <MenuLine icon="camera" onClick={() => camera.current?.click()}>Take a photo</MenuLine>
            <MenuLine icon="file" onClick={() => papers.current?.click()}>PDF or sound file</MenuLine>
            <MenuLine icon="horse" onClick={() => setStep("animal")}>A horse</MenuLine>
            <MenuLine icon="calendar" onClick={() => setStep("event")}>An event</MenuLine>
            <MenuLine icon="farm" onClick={() => setStep("profile")}>A farm or business page</MenuLine>
            <MenuLine icon="pin" onClick={() => setStep("place")}>Where you are</MenuLine>
            {rules.polls ? <MenuLine icon="thumbUp" onClick={() => setStep("poll")}>A question to vote on</MenuLine> : null}
            {rules.polls ? <MenuLine icon="check" onClick={() => setStep("checklist")}>A checklist</MenuLine> : null}
            {rules.later ? <MenuLine icon="clock" onClick={() => setStep("later")}>Send a message later</MenuLine> : null}
            {replies.length ? <MenuLine icon="bookmark" onClick={() => setStep("replies")}>Saved replies</MenuLine> : null}
          </div>
        ) : null}
        {step === "animal" || step === "event" || step === "profile" ? <CardPicker kind={step} onPick={(p) => card({ kind: step, id: p.id, title: p.title })} /> : null}
        {step === "place" ? <PlaceForm onPick={card} /> : null}
        {step === "poll" || step === "checklist" ? <PollForm kind={step} max={rules.pollChoices} onPick={card} /> : null}
        {step === "later" ? <LaterForm chat={chat} kind="send" body={text} days={rules.laterDays} state={rules.laterState} onDone={() => { onWords(""); close(); }} /> : null}
        {step === "replies" ? <div className="grid gap-1">{replies.map((r) => <MenuLine key={r.id} icon="bookmark" onClick={() => { setStep(null); onWords(r.body); }}>{r.label}</MenuLine>)}</div> : null}
      </Dialog>
    </>
  );
}
