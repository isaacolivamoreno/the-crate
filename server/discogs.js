import { sortOptions, validUsername } from "../shared/collection.js";

const API = "https://api.discogs.com";
const PAGE_SIZE = 50;
const CACHE_MS = 5 * 60 * 1000;
const MAX_PAGES_IN_CACHE = 150;
const text = (value, limit = 250) => typeof value === "string" ? value.trim().slice(0, limit) : "";
const list = (value) => Array.isArray(value) ? value : [];

export class CollectionError extends Error {
  constructor(status, message) {
    super(message);
    this.status = status;
  }
}

export function imageUrl(value) {
  if (typeof value !== "string" || value.length > 2048) return "";
  try {
    const url = new URL(value);
    if (url.protocol === "https:" && url.hostname === "i.discogs.com" && !url.username && !url.password && !url.port) {
      return url.href;
    }
  } catch {
    // Empty or malformed artwork can use a generated sleeve.
  }
  return "";
}

export function mapRelease(entry, index) {
  const info = entry?.basic_information;
  if (!Number.isSafeInteger(info?.id) || info.id < 1) return null;
  const formats = list(info.formats);
  const label = list(info.labels)[0];
  return {
    key: Number.isSafeInteger(entry.instance_id) ? String(entry.instance_id) : info.id + "-" + index,
    id: info.id,
    title: text(info.title) || "Untitled",
    artist: list(info.artists).map(artist => text(artist?.name).replace(/ \(\d+\)$/, "")).filter(Boolean).join(", ").slice(0, 500),
    year: Number.isInteger(info.year) && info.year > 0 ? info.year : null,
    format: formats.map(format => text(format?.name, 60)).filter(Boolean).join(", ").slice(0, 150),
    vinyl: formats.some(format => format?.name === "Vinyl"),
    label: text(label?.name),
    catno: text(label?.catno, 80),
    genres: [...new Set([...list(info.genres), ...list(info.styles)].map(value => text(value, 60)).filter(Boolean))].slice(0, 10),
    cover: imageUrl(info.cover_image) || imageUrl(info.thumb),
    thumb: imageUrl(info.thumb) || imageUrl(info.cover_image),
  };
}

export function createDiscogsClient({ key, secret, token, publicCollectionOwner, fetcher = fetch, now = Date.now } = {}) {
  const useToken = !(key && secret) && Boolean(token);
  const authorization = useToken ? "Discogs token=" + token : key && secret ? "Discogs key=" + key + ", secret=" + secret : "";
  const configured = Boolean(authorization);
  const cache = new Map();
  const pending = new Map();
  let requestTimes = [];
  let pausedUntil = 0;
  let ownerIdentity;
  let ownerPending;

  async function requestDiscogs(url) {
    const timestamp = now();
    requestTimes = requestTimes.filter(time => timestamp - time < 60000);
    if (timestamp < pausedUntil || requestTimes.length >= 50) {
      throw new CollectionError(429, "Discogs is limiting requests. Try again in a minute.");
    }
    requestTimes.push(timestamp);

    let response;
    try {
      response = await fetcher(url, {
        redirect: "error",
        signal: AbortSignal.timeout(9000),
        headers: {
          Accept: "application/vnd.discogs.v2.discogs+json",
          "User-Agent": "TheCrate/1.0 +https://isaacoliva.io",
          Authorization: authorization,
        },
      });
    } catch {
      throw new CollectionError(502, "Discogs could not be reached. Try opening the crate again.");
    }

    if (response.status === 429) {
      const seconds = Number(response.headers.get("retry-after"));
      pausedUntil = now() + (seconds > 0 ? Math.min(seconds, 120) : 60) * 1000;
      throw new CollectionError(429, "Discogs is limiting requests. Try again in a minute.");
    }
    return response;
  }

  async function getTokenOwner() {
    if (ownerIdentity?.expires > now()) return ownerIdentity.username;
    if (!ownerPending) {
      ownerPending = requestDiscogs(new URL("/oauth/identity", API)).then(async response => {
        if (response.status === 401 || response.status === 403) {
          throw new CollectionError(503, "Discogs rejected the site's personal token.");
        }
        const body = response.ok ? await response.json().catch(() => null) : null;
        if (!validUsername(body?.username)) {
          throw new CollectionError(502, "Discogs could not confirm the token's account. Try again shortly.");
        }
        const username = body.username.toLowerCase();
        ownerIdentity = { username, expires: now() + CACHE_MS };
        return username;
      }).finally(() => { ownerPending = null; });
    }
    return ownerPending;
  }

  async function readPage(username, page, sort) {
    const url = new URL("/users/" + encodeURIComponent(username) + "/collection/folders/0/releases", API);
    url.search = new URLSearchParams({
      page, per_page: PAGE_SIZE, sort, sort_order: sortOptions[sort][1],
    }).toString();
    const response = await requestDiscogs(url);
    if (response.status === 404) throw new CollectionError(404, "Discogs could not find that username or collection.");
    if (response.status === 401 || response.status === 403) {
      throw new CollectionError(403, "Discogs did not grant access. Check that the collection is public.");
    }
    if (!response.ok) throw new CollectionError(502, "Discogs is temporarily unavailable.");

    const body = await response.json().catch(() => null);
    if (!Array.isArray(body?.releases) || !Number.isSafeInteger(body.pagination?.items) ||
      !Number.isSafeInteger(body.pagination?.pages)) {
      throw new CollectionError(502, "Discogs returned an unexpected collection response.");
    }
    return {
      username,
      page,
      pages: body.pagination.pages,
      total: body.pagination.items,
      records: body.releases.map((entry, index) => mapRelease(entry, (page - 1) * PAGE_SIZE + index)).filter(Boolean),
    };
  }

  async function collection(username, page, sort) {
    if (!validUsername(username) || !Number.isSafeInteger(page) || page < 1 || page > 100000 ||
      !Object.hasOwn(sortOptions, sort)) {
      throw new CollectionError(400, "Enter a valid Discogs username, page, and sort order.");
    }
    if (!configured) throw new CollectionError(503, "Live collections need a Discogs token or app credentials. You can still open the example crate.");

    const normalizedUsername = username.toLowerCase();
    if (useToken && normalizedUsername === await getTokenOwner() &&
      normalizedUsername !== publicCollectionOwner?.toLowerCase()) {
      throw new CollectionError(403, "This collection belongs to the site's token owner. The owner must enable sharing for this crate.");
    }
    const cacheKey = [normalizedUsername, page, sort].join(":");
    const timestamp = now();
    for (const [name, entry] of cache) {
      if (entry.expires <= timestamp) cache.delete(name);
    }
    const cached = cache.get(cacheKey);
    if (cached) return cached.result;
    if (pending.has(cacheKey)) return pending.get(cacheKey);

    if (pending.size >= 8) {
      throw new CollectionError(429, "The crate is busy. Try again in a minute.");
    }
    const request = readPage(username, page, sort).then(result => {
      if (cache.size >= MAX_PAGES_IN_CACHE) cache.delete(cache.keys().next().value);
      cache.set(cacheKey, { result, expires: now() + CACHE_MS });
      return result;
    }).finally(() => pending.delete(cacheKey));
    pending.set(cacheKey, request);
    return request;
  }

  return { collection, configured };
}
