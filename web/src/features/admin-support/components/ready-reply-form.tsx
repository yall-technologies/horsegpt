import { saveReadyReplyAction } from "../services/ready-reply-save-action";
import { ReasonForm } from "./reason-form";

export function ReadyReplyForm({ reply }: { reply?: { id: string; title: string; body: string } }) {
  const key = reply?.id ?? "new";
  return (
    <ReasonForm action={saveReadyReplyAction} hidden={{ id: reply?.id ?? "" }} idPrefix={`reply-${key}`}
      buttons={[{ value: "save", label: reply ? "Save changes" : "Add reply", variant: "primary" },
        ...(reply ? [{ value: "remove", label: "Remove", variant: "danger" as const, confirm: "Tap again to remove" }] : [])]}>
      <div className="field">
        <label htmlFor={`${key}-title`}>Title</label>
        <input id={`${key}-title`} name="title" className="input" defaultValue={reply?.title} required minLength={2} maxLength={120} />
      </div>
      <div className="field">
        <label htmlFor={`${key}-body`}>Reply</label>
        <textarea id={`${key}-body`} name="body" className="input" rows={8} defaultValue={reply?.body} required minLength={2} maxLength={4000} />
      </div>
    </ReasonForm>
  );
}
