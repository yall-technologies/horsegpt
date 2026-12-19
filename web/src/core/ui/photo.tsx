import Image, { type ImageProps } from "next/image";

// A stored or just-picked photo (signed storage link or a phone preview). The caller's classes size it;
// width and height are only the starting box next/image asks for before the file loads (images are unoptimized).
const START_BOX_PX = 640;

// No link yet (still loading, or the file is gone): shows nothing rather than a broken picture.
export function Photo({ src, alt, ...rest }: Omit<ImageProps, "width" | "height" | "fill" | "src"> & { src: ImageProps["src"] | null | undefined }) {
  if (!src) return null;
  return <Image src={src} alt={alt} width={START_BOX_PX} height={START_BOX_PX} unoptimized {...rest} />;
}
