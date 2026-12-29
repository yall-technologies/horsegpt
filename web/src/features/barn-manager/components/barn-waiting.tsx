import { getTz } from "@core/config/tz";
import { WaitingBar } from "@features/barn-manager/offline/components/waiting-bar";
import { todayIn } from "@/lib/care-dates";
import { me } from "@/lib/data/barn-team";
import { sendWaiting } from "../actions/send-waiting";
import { NO_SIGNAL_SCREENS } from "../domain/waiting";

/** Work kept on this phone with no signal, on every barn screen. */
export async function BarnWaiting() {
  const [who, tz] = await Promise.all([me(), getTz()]);
  return <WaitingBar me={who} day={todayIn(tz)} screens={NO_SIGNAL_SCREENS} send={sendWaiting} />;
}
