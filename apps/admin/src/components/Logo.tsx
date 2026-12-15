/** The Kiranabar wordmark (the same file the store uses). `light` turns it white for dark backgrounds. */
export function Logo({ light = false }: { light?: boolean }) {
  return (
    <img
      src="/kiranabar.svg"
      alt="Kiranabar"
      width="110"
      height="14"
      className={`h-auto w-[119px] max-w-full ${light ? "brightness-0 invert" : ""}`}
    />
  );
}
