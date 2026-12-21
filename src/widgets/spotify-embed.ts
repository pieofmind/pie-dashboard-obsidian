import { str as toText } from "../data/json-read";
/** Link Spotify (open.spotify.com/…, kể cả /intl-xx/ và spotify:type:id) → URL nhúng chính chủ.
 *  Chỉ nhận đúng 5 loại + ID base62 — link khác trả "" (không nhúng trang lạ vào dashboard). */
const TYPES = "playlist|album|track|episode|show";

export function spotifyEmbedUrl(input: unknown): string {
  const s = toText(input).trim();
  const web = new RegExp(`^https://open\\.spotify\\.com/(?:intl-[a-z-]+/)?(${TYPES})/([A-Za-z0-9]{22})(?:[/?#].*)?$`).exec(s);
  const uri = new RegExp(`^spotify:(${TYPES}):([A-Za-z0-9]{22})$`).exec(s);
  const m = web || uri;
  return m ? `https://open.spotify.com/embed/${m[1]}/${m[2]}` : "";
}
