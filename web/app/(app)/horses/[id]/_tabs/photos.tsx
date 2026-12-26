import { EmptyState } from "@core/ui";
import { PhotoGallery } from "@features/my-horses";
import { loadGallery } from "@features/my-horses/server";

type Props = { animalId: string | null; name: string; savedOnHorse: string | null; canEdit: boolean; isMine: boolean; me: string };

export async function PhotosTab({ animalId, name, savedOnHorse, canEdit, isMine, me }: Props) {
  if (!animalId) return <EmptyState icon="image" title="No photos for this horse" body="Add the horse to your horses, then you can add photos of it." />;
  const photos = await loadGallery(animalId, me, savedOnHorse);
  if (photos.state === "error") return <p role="alert" className="error-box">Photos didn&rsquo;t load. Reload the page to try again.</p>;
  return <PhotoGallery animalId={animalId} name={name} photos={photos.rows} canEdit={canEdit} canRemoveAll={isMine} />;
}
