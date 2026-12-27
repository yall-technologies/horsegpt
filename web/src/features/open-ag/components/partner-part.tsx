import { Field as Box, TextArea, TextInput } from "@/components/care/fields";
import { ActionForm } from "@/components/community/action-form";
import { MoreBox } from "@core/ui/more-box";
import { SureForm } from "@core/ui/sure-form";
import { askKey } from "../actions/ask-key";
import { makeKey } from "../actions/make-key";
import { stopKey } from "../actions/stop-key";
import { ASKED, FIELD } from "../config/limits";
import type { AgHome } from "../services/load-home";
import { CARD } from "./bits";

/** For someone who builds software: ask for a key, make it once staff say yes, and stop it if it gets out. */
export function PartnerPart({ h }: { h: AgHome }) {
  const asks = h.asks.filter((a) => a.status !== "made");
  return (
    <section className="grid gap-3" aria-labelledby="partners"><h2 id="partners">Connect a program you built</h2>
      <p className="text-muted">A key lets your own website or app ask HorseGPT questions. Staff read each ask first.</p>
      {!h.partners && <p className="font-semibold">Keys are switched off right now. You can still ask for one.</p>}
      {asks.length > 0 && <ul className="grid gap-3" aria-label="Your asks">{asks.map((a) => (
        <li key={a.id} className={CARD}>
          <p className="font-semibold long-text">{a.app_name}</p>
          <p className="text-[15px] text-muted">{ASKED[a.status as keyof typeof ASKED]}</p>
          {a.answer_note && <p className="long-text">{a.answer_note}</p>}
          {a.status === "yes" && <div className="min-w-0 long-text"><ActionForm action={makeKey} submit="Make my key" hidden={{ id: a.id }} /></div>}
        </li>
      ))}</ul>}
      {h.keys.length > 0 && <ul className="grid gap-3" aria-label="Your keys">{h.keys.map((k) => (
        <li key={k.id} className={CARD}>
          <p className="font-semibold long-text">{k.label}</p>
          <p className="text-[15px] text-muted">{k.enabled ? "This key works" : "This key is stopped"}</p>
          {k.enabled && <SureForm action={stopKey} hidden={{ id: k.id }} label="Stop this key" sure="Tap again to stop it for good" />}
        </li>
      ))}</ul>}
      {h.keys.some((k) => k.enabled) && <MoreBox title="How to use your key">
        <div className="grid gap-3"><p>Have your program send a POST to this address, with your key.</p>
          <pre className="overflow-x-auto rounded-[10px] bg-soft p-3 text-[14px]" translate="no" tabIndex={0} aria-label="How to send a question">{'https://horsegpt.com/api/v1/chat\nAuthorization: Bearer YOUR_KEY\nContent-Type: application/json\n\n{"message": "How much hay does a horse eat a day?"}'}</pre></div>
      </MoreBox>}
      <MoreBox title="Ask for a key">
        <ActionForm action={askKey} submit="Send it" className="gap-4">
          <Box label="Your program's name" htmlFor="key-app"><TextInput id="key-app" name="app_name" required maxLength={FIELD.app} /></Box>
          <Box label="What it will do" htmlFor="key-use" hint="Who uses it, and what it will ask HorseGPT."><TextArea id="key-use" name="what_for" required maxLength={FIELD.use} /></Box>
        </ActionForm>
      </MoreBox>
    </section>
  );
}
