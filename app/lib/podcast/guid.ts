// El `podcast:guid` de un show (Podcasting 2.0): un UUID v5 del feed URL sin esquema ni diagonal
// final, con el namespace oficial. Así cualquier directorio calcula el mismo valor.
import { v5 as uuidv5 } from "uuid";

export const PODCAST_GUID_NAMESPACE = "ead4c236-bf58-58c6-a2c6-a6b28d128cb6";

export function podcastGuidFor(feedUrl: string): string {
  const normalized = feedUrl.trim().replace(/^[a-z]+:\/\//i, "").replace(/\/+$/, "");
  return uuidv5(normalized, PODCAST_GUID_NAMESPACE);
}
