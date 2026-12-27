import type { Metadata } from "next";
import { Field as Box, TextArea, TextInput } from "@/components/care/fields";
import { ActionForm } from "@/components/community/action-form";
import { Day } from "@/components/land/day-words";
import { Facts } from "@/components/land/facts";
import { MoreBox } from "@core/ui/more-box";
import { askHelp } from "../actions/ask-help";
import { setAsk } from "../actions/set-ask";
import { ASK, FIELD, NEED, wordOf } from "../config/limits";
import { loadHelp, type Help } from "../services/load-help";
import { CARD, Head, NotLoaded, PAGE, PickState, PickWord, Remove, Switched } from "./bits";
import { NeedBoxes } from "./need-boxes";
import { ProgramAdmin } from "./program-admin";
import { ProgramList } from "./program-list";

export const helpMetadata: Metadata = { title: "Get help with a horse" };

const AskForm = () => (
  <ActionForm action={askHelp} submit="Find help" className="gap-4">
    <NeedBoxes picked={[]} />
    <div className="grid gap-4 sm:grid-cols-2">
      <PickState id="ask-state" none="Pick your state" />
      <Box label="How many horses" htmlFor="ask-horses"><TextInput id="ask-horses" name="horses" inputMode="numeric" /></Box>
    </div>
    <Box label="What's going on" htmlFor="ask-story" hint="Just for you, so you have it ready when you call. It isn't sent to anyone."><TextArea id="ask-story" name="story" maxLength={FIELD.story} /></Box>
  </ActionForm>
);
function AskRow({ row: { a, fits }, today }: { row: Help["asks"][number]; today: string }) {
  return (
    <li className={CARD}>
      <p className="font-semibold long-text"><Facts parts={a.needs.map((n) => wordOf(NEED, n))} /></p>
      <p className="text-[15px] text-muted"><Facts parts={[wordOf(ASK, a.status), a.state, a.horses !== null && <><span>Horses:</span> <span>{a.horses}</span></>, <Day key="day" on={a.day} today={today} />]} /></p>
      {a.story && <p className="whitespace-pre-line text-[15px] long-text">{a.story}</p>}
      {a.status === "open" && (fits.length === 0 ? <p>We don&apos;t know a program for this in your state yet. Ask your vet or a rescue near you.</p> : <ProgramList list={fits} today={today} />)}
      <MoreBox title="Change or remove this"><div className="grid gap-4"><ActionForm action={setAsk} submit="Save" hidden={{ id: a.id }}><PickWord id={`ask-${a.id}`} name="status" label="How it stands" list={ASK} value={a.status} /></ActionForm><Remove id={a.id} what="ask" /></div></MoreBox>
    </li>
  );
}
async function Body() {
  const d = await loadHelp();
  if (!d) return null;
  return (
    <div className={PAGE}>
      <Head title="Get help with a horse" sub="Tell us what you need and where you are. We show the programs that help owners. Nobody else sees what you write." tab="help" />
      {d.failed && <NotLoaded />}
      <p className="font-semibold">If a horse is hurt or in danger now, call a vet first.</p>
      {d.asks.length === 0 ? <AskForm /> : <MoreBox title="Ask about something else"><AskForm /></MoreBox>}
      {d.asks.length > 0 && <section className="grid gap-3" aria-labelledby="asks"><h2 id="asks">What you asked for</h2><ul className="grid gap-3">{d.asks.map((row) => <AskRow key={row.a.id} row={row} today={d.today} />)}</ul></section>}
      {d.programs.length > 0 && <MoreBox title="Every program we know" count={d.programs.length}><ProgramList list={d.programs} today={d.today} /></MoreBox>}
      {d.admin && <ProgramAdmin all={d.all} />}
    </div>
  );
}
export const HelpPage = () => <Switched>{Body}</Switched>;
