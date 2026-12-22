import { youtubeVideoId } from "@kiranabar/validation";

export type ProductVideo =
  | { youtube: true; player: string; still: string; thumbnail: string }
  | { youtube: false; url: string };

/**
 * How to show a product's video: a YouTube link plays in YouTube's player
 * (privacy-enhanced mode), shown as its still until played -- the player is
 * a heavy download no shopper should pay for unasked. Any other link is an
 * uploaded file, played by the browser.
 */
export function productVideo(url: string): ProductVideo {
  const id = youtubeVideoId(url);
  return id
    ? {
        youtube: true,
        player: `https://www.youtube-nocookie.com/embed/${id}?autoplay=1&rel=0`,
        still: `https://i.ytimg.com/vi/${id}/hqdefault.jpg`,
        thumbnail: `https://i.ytimg.com/vi/${id}/mqdefault.jpg`,
      }
    : { youtube: false, url };
}
