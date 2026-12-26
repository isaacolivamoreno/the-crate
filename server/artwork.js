import { CollectionError, imageUrl } from "./discogs.js";

const MAX_IMAGE_BYTES = 3 * 1024 * 1024;
const IMAGE_TYPES = new Set(["image/jpeg", "image/png", "image/webp", "image/avif", "image/gif"]);

export function createArtworkLoader(fetcher = fetch) {
  const pending = new Map();

  async function read(url) {
    try {
      const response = await fetcher(url, {
        redirect: "error",
        signal: AbortSignal.timeout(6000),
        headers: { "User-Agent": "TheCrate/1.0 +https://isaacoliva.io" },
      });
      const type = response.headers.get("content-type")?.split(";")[0].trim().toLowerCase();
      if (!response.ok || !response.body || !IMAGE_TYPES.has(type) ||
        Number(response.headers.get("content-length")) > MAX_IMAGE_BYTES) {
        await response.body?.cancel();
        throw new Error("Unexpected image response");
      }
      const bytes = [];
      let size = 0;
      for await (const chunk of response.body) {
        size += chunk.byteLength;
        if (size > MAX_IMAGE_BYTES) throw new Error("Artwork exceeds the size limit");
        bytes.push(chunk);
      }
      if (size === 0) throw new Error("Artwork is empty");
      return { type, data: Buffer.concat(bytes, size) };
    } catch {
      throw new CollectionError(502, "Discogs artwork is unavailable.");
    }
  }

  return function load(value) {
    const url = imageUrl(value);
    if (!url) throw new CollectionError(400, "Enter a Discogs artwork URL.");
    if (pending.has(url)) return pending.get(url);
    if (pending.size >= 16) throw new CollectionError(429, "Artwork is busy. Try again shortly.");
    const request = read(url).finally(() => pending.delete(url));
    pending.set(url, request);
    return request;
  };
}
