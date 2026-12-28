import { Button } from "@core/ui/button";
import type { Status } from "../../domain/tracker-state";

const BIG = "min-h-20 text-[20px] md:min-h-20";

/** Pause or Resume, and Finish: big enough for gloves. */
export function Controls({ status, onPause, onResume, onFinish }: { status: Status; onPause: () => void; onResume: () => void; onFinish: () => void }) {
  const going = status === "tracking";
  return (
    <div className="grid grid-cols-2 gap-3 max-[300px]:grid-cols-1">
      {going ? <Button className={BIG} onClick={onPause}>Pause</Button> : <Button variant="primary" className={BIG} onClick={onResume}>Resume</Button>}
      <Button variant={going ? "primary" : "secondary"} className={BIG} onClick={onFinish}>Finish</Button>
    </div>
  );
}
