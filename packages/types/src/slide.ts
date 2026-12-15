/** A slide in the store's home page slideshow. Dates are ISO 8601 strings. */
export interface Slide {
  id: string;
  /** The wide (desktop) image; phones use it too when there's no phone image. */
  imageUrl: string;
  mobileImageUrl: string | null;
  heading: string | null;
  text: string | null;
  /** Set together with buttonUrl, or both null. */
  buttonLabel: string | null;
  /** A store path ("/products") or an http(s) URL. */
  buttonUrl: string | null;
  /** 0-based display order. */
  position: number;
  isActive: boolean;
  startsAt: string | null;
  endsAt: string | null;
  createdAt: string;
  updatedAt: string;
}
