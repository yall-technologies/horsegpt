import { Button } from "@core/ui/button";

/** Standing still for a while: is the ride over? Nothing stops unless the rider says so. */
export function StopAsk({ since, onStill, onDone }: { since: number; onStill: () => void; onDone: () => void }) {
  const at = new Date(since).toLocaleTimeString([], { hour: "numeric", minute: "2-digit" });
  return (
    <div role="alert" className="grid gap-3 rounded-[16px] border border-gold-line bg-gold-soft p-4">
      <p className="text-[17px] font-semibold">You stopped moving at {at}. Is the ride over?</p>
      <div className="grid grid-cols-2 gap-3 max-[300px]:grid-cols-1">
        <Button className="min-h-14" onClick={onStill}>Still riding</Button>
        <Button variant="primary" className="min-h-14" onClick={onDone}>End it at {at}</Button>
      </div>
    </div>
  );
}
