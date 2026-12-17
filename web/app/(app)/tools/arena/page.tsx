import { redirect } from "next/navigation";

// One arena designer: /arena (saves to horsegpt.arena_layouts, with strides and print). Old links land there.
export default function OldArenaList() { redirect("/arena"); }
