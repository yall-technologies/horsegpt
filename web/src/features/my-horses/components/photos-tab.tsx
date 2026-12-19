import { EmptyState, ErrorState } from "@core/ui";
import { mediaFor } from "../services/media-reads";
import { MediaTile } from "./media-tile";
import { MediaUpload } from "./media-upload";

type Props = { animalId: string; name: string; me: string; coverPath: string | null; canAdd: boolean; canEdit: boolean };

// S23 Photos and video tab: grid newest first, cover marked, videos with their length; add through the phone.
export async function PhotosTab({ animalId, name, me, coverPath, canAdd, canEdit }: Props) {
  const { error, media, photoMb, videoMb } = await mediaFor(animalId);
  return (
    <section aria-labelledby="photos-h" className="grid gap-3">
      <h2 id="photos-h">Photos and video</h2>
      {canAdd && <MediaUpload horse={animalId} photoMb={photoMb} videoMb={videoMb} />}
      {error ? <ErrorState title="Photos didn't load" body="Reload the page to try again." />
        : media.length === 0 ? <EmptyState icon="camera" title="No photos yet" body="Add one so people know this horse." />
        : (
          <ul className="grid grid-cols-2 gap-3 md:grid-cols-3" aria-label={`Photos and video of ${name}`}>
            {media.map((m) => <MediaTile key={m.id} horse={animalId} name={name} m={m} cover={coverPath === m.path}
              canCover={canEdit} canRemove={canEdit || m.added_by === me} />)}
          </ul>
        )}
    </section>
  );
}
