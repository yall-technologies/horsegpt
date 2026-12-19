import Link from "next/link";
import { Icon } from "@core/ui";
import { comeBackReads } from "../services/come-back-reads";
import { switchOn } from "../services/switch-on";
import { comeBackAction } from "../actions/come-back-action";

// In Message settings: hide streaks, my birthday (month and day; friends get a nudge when shared), and my year recap.
const DATE_YEAR = "2000"; // a leap year, so Feb 29 can be picked; the year is never stored

export async function ComeBackSettings() {
  const [streaksOn, birthdaysOn, recapOn, r] = await Promise.all([switchOn("messages_streaks_on"), switchOn("messages_birthdays_on"),
    switchOn("messages_recap_on"), comeBackReads({ mine: true })]);
  const pad = (n: number) => String(n).padStart(2, "0");
  const b = r.birthday;
  return (
    <>
      {streaksOn && (
        <form action={comeBackAction} className="grid gap-2">
          <h2 className="text-[18px]">Streaks</h2>
          <p className="text-[14.5px] text-muted">Days in a row you and a chat both wrote. They&rsquo;re {r.streaksHidden ? "hidden" : "showing"} for you.</p>
          <input type="hidden" name="tool" value="hide_streaks" /><input type="hidden" name="on" value={r.streaksHidden ? "0" : "1"} />
          <button type="submit" className="btn btn-secondary min-h-12 justify-self-start">{r.streaksHidden ? "Show streaks" : "Hide streaks"}</button>
        </form>
      )}
      {birthdaysOn && (
        <form action={comeBackAction} className="grid gap-2">
          <h2 className="text-[18px]">Your birthday</h2>
          <p className="text-[14.5px] text-muted">Month and day only. When you share it, friends (you follow each other) get a nudge that day. Leave it empty to remove it.</p>
          <input type="hidden" name="tool" value="birthday" />
          <label className="grid gap-1 font-semibold">Birthday (pick any year; only month and day are kept)
            <input type="date" name="date" defaultValue={b ? `${DATE_YEAR}-${pad(b.month)}-${pad(b.day)}` : ""} className="input w-auto font-normal" /></label>
          <label className="flex min-h-12 items-center gap-3 font-semibold"><input type="checkbox" name="on" value="1" defaultChecked={b?.share ?? true} className="h-6 w-6" />Share it with friends</label>
          <button type="submit" className="btn btn-primary min-h-12 justify-self-start">Save birthday</button>
        </form>
      )}
      {recapOn && <Link href="/messages/recap" className="inline-flex min-h-12 items-center gap-1 font-semibold">Your year in Messages<Icon name="chevronRight" size={18} /></Link>}
    </>
  );
}
