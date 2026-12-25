export const sortOptions = {
  added: ["Recently added", "desc"],
  artist: ["Artist A–Z", "asc"],
  title: ["Title A–Z", "asc"],
  year: ["Oldest first", "asc"],
};

export const validUsername = (value) =>
  typeof value === "string" && /^[a-z0-9_][a-z0-9._-]{0,63}$/i.test(value);

export function parseUsername(input) {
  const value = input.trim();
  if (validUsername(value.replace(/^@/, ""))) return value.replace(/^@/, "");
  try {
    const url = new URL(value);
    if (url.protocol !== "https:" || !["discogs.com", "www.discogs.com"].includes(url.hostname)) return null;
    const match = url.pathname.match(/^\/user\/([^/]+)(?:\/collection)?\/?$/);
    const username = match && decodeURIComponent(match[1]);
    return validUsername(username) ? username : null;
  } catch {
    return null;
  }
}

export const discogsCollection = (username) =>
  "https://www.discogs.com/user/" + encodeURIComponent(username) + "/collection";

export const discogsRelease = (id) => "https://www.discogs.com/release/" + id;
