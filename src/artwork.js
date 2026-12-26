export function artworkSources(record) {
  return [...new Set([record?.cover, record?.thumb].filter(Boolean))]
    .map(url => "/api/artwork?" + new URLSearchParams({ url }));
}
