import Link from "next/link";
import { putCamera } from "../actions/put-camera";
import { barnRows } from "../data/rows";
import { Part, Quiet, Row, Rows } from "./panel";
import { RunButton } from "./tap-button";

type Camera = { id: string; name: string; place_id: string | null; created_by: string };

/** The cameras that look at this area. The camera screens themselves are the Uploads app's. */
export async function AreaCameras({ barn, area, me }: { barn: string; area: string; me: string | null }) {
  const all = (await barnRows<Camera>("barn_cameras", "id,name,place_id,created_by", barn)).rows;
  const shown = all.filter((c) => c.place_id === area || (c.place_id === null && c.created_by === me));
  return (
    <Part title="Cameras" action={<Link href="/connect/cameras" className="inline-flex min-h-12 items-center font-semibold">All cameras</Link>}>
      {shown.length ? (
        <Rows label="Cameras">
          {shown.map((c) => <Row key={c.id} title={<Link href={`/connect/cameras/${c.id}`}>{c.name}</Link>} more={c.place_id ? "Looks at this area" : "Not on an area yet"}
            side={c.created_by === me && <RunButton go={putCamera.bind(null, c.id, c.place_id ? null : area)} label={c.place_id ? "Take it off" : "Put it here"} variant="ghost" aria={`${c.place_id ? "Take off" : "Put here"}: ${c.name}`} />} />)}
        </Rows>
      ) : <Quiet>No camera looks at this area.</Quiet>}
    </Part>
  );
}
