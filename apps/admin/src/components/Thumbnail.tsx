/** A list row's small image, or a "No image" placeholder of the same size. */
export function Thumbnail({ src, alt }: { src: string | null | undefined; alt: string }) {
  if (src) {
    return (
      <img
        src={src}
        alt={alt}
        className="h-12 w-12 rounded-md border border-gray-200 object-cover"
      />
    );
  }
  return (
    <span className="flex h-12 w-12 items-center justify-center rounded-md border border-dashed border-gray-300 text-center text-[10px] leading-tight text-gray-400">
      No image
    </span>
  );
}
