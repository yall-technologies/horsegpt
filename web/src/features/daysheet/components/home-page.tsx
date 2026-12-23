import type { Metadata } from "next";
import { AppHome, Card } from "@core/ui";
import { loadHome } from "../services/load-home";
import { ActionCards } from "./action-cards";
import { VoiceLog } from "./voice-log";

export const homeMetadata: Metadata = { title: "DaySheet" };

export async function HomePage() {
  const data = await loadHome();
  return (
    <AppHome title="DaySheet" sub="Today at the barn" data={data} entityType="animal" role="Horse">
      <ActionCards />
      <VoiceLog />
      {data.voiceLogs.length > 0 ? (
        <Card>
          <p>Recent barn notes</p>
          <ul className="mt-2 grid gap-2">
            {data.voiceLogs.map((row) => (
              <li key={row.id}>{row.label}</li>
            ))}
          </ul>
        </Card>
      ) : null}
    </AppHome>
  );
}
