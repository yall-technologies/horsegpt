import { SEC_PER_MINUTE } from "../../domain/measures";

const every = (s: number) => (s === SEC_PER_MINUTE ? "minute" : s % SEC_PER_MINUTE ? `${s} seconds` : `${s / SEC_PER_MINUTE} minutes`);

export function CheckinNote({ backAt, seconds, falls }: { backAt: string; seconds: number; falls: boolean }) {
  return (
    <p className="rounded-[12px] border border-[#BFDDD8] bg-teal-soft px-3 py-2 text-[15px] text-teal-dark max-[300px]:text-[13px]">
      Check-in on: your watchers get your location every {every(seconds)}{falls ? " and a fall alert is on" : ""}. Back by {new Date(backAt).toLocaleTimeString([], { hour: "numeric", minute: "2-digit" })}.
    </p>
  );
}
