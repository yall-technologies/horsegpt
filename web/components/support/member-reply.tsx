"use client";
import { startTransition, useActionState, useState } from "react";
import { replyAsMember, type SendState } from "@/app/(app)/support/actions";
import { Button } from "@/components/ui";

export function MemberReply({ id }: { id: string }) {
  const [s, run, pending] = useActionState<SendState, FormData>(replyAsMember, {});
  const [body, setBody] = useState("");
  if (s.done) return <p role="status" className="rounded-[12px] border border-[#B9D8BF] bg-ok-soft px-4 py-3 font-semibold text-ok">{s.done}</p>;
  return (
    <form className="grid gap-3" onSubmit={(e) => {
      e.preventDefault();
      if (pending) return;
      const fd = new FormData(); fd.set("id", id); fd.set("body", body);
      startTransition(() => run(fd));
    }}>
      {s.error && <p role="alert" className="error-box">{s.error}</p>}
      <div className="field">
        <label htmlFor="reply">Add to this conversation</label>
        <textarea id="reply" className="input text-[17px] md:text-base" rows={4} maxLength={5000} value={body} onChange={(e) => setBody(e.target.value)} />
      </div>
      <Button type="submit" variant="primary" icon="send" disabled={pending || body.trim().length < 2} className="w-full sm:w-auto sm:justify-self-start">
        {pending ? "Sending…" : "Send reply"}
      </Button>
    </form>
  );
}
