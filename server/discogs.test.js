import assert from "node:assert/strict";
import test from "node:test";
import { parseUsername } from "../shared/collection.js";
import { createDiscogsClient, mapRelease } from "./discogs.js";

const fixture = {
  instance_id: 42,
  rating: 5,
  notes: [{ value: "private note" }],
  basic_information: {
    id: 321,
    title: "Field Recording",
    artists: [{ name: "River Group (2)" }],
    formats: [{ name: "Vinyl" }],
    labels: [{ name: "Field Press", catno: "FP1" }],
    cover_image: "https://i.discogs.com/image.jpg",
  },
};

test("accepts a username or a Discogs profile or collection URL", () => {
  assert.equal(parseUsername("@Isaac"), "Isaac");
  assert.equal(parseUsername("https://www.discogs.com/user/Isaac/collection"), "Isaac");
  assert.equal(parseUsername("https://www.discogs.com.example.org/user/Isaac"), null);
  assert.equal(parseUsername("https://www.discogs.com/user/Isaac%2Fcollection"), null);
});

test("omits collection notes and rejects cover URLs outside Discogs", () => {
  const record = mapRelease(fixture, 0);
  assert.equal(record.artist, "River Group");
  assert.equal(record.cover, fixture.basic_information.cover_image);
  assert.equal(record.vinyl, true);
  assert.equal(record.notes, undefined);
  assert.equal(record.rating, undefined);
  const changed = { ...fixture, basic_information: { ...fixture.basic_information, cover_image: "https://i.discogs.com.example.org/a" } };
  assert.equal(mapRelease(changed, 0).cover, "");
});

test("paginates and coalesces concurrent requests while credentials stay upstream", async () => {
  const calls = [];
  const client = createDiscogsClient({
    key: "fixture",
    secret: "fixture-secret",
    fetcher: async (url, options) => {
      calls.push([url, options]);
      return Response.json({ releases: [fixture], pagination: { items: 51, pages: 2 } });
    },
  });
  const requests = await Promise.all([client.collection("Isaac", 2, "artist"), client.collection("Isaac", 2, "artist")]);
  assert.deepEqual(requests[0], requests[1]);
  assert.equal(calls.length, 1);
  const [[url, options]] = calls;
  assert.equal(url.hostname, "api.discogs.com");
  assert.equal(url.pathname, "/users/Isaac/collection/folders/0/releases");
  assert.equal(url.searchParams.get("page"), "2");
  assert.equal(url.searchParams.get("sort_order"), "asc");
  assert.equal(url.searchParams.has("secret"), false);
  assert.equal(options.headers.Authorization, "Discogs key=fixture, secret=fixture-secret");
  assert.equal(requests[0].total, 51);
  assert.equal(requests[0].records[0].id, 321);
});

test("private collections and provider rate limits get actionable responses", async () => {
  const statuses = [403, 429];
  const client = createDiscogsClient({
    key: "fixture",
    secret: "fixture-secret",
    fetcher: async () => new Response("", { status: statuses.shift() }),
  });
  await assert.rejects(client.collection("Isaac", 1, "added"), { status: 403 });
  await assert.rejects(client.collection("Isaac", 1, "added"), { status: 429 });
  await assert.rejects(client.collection("Isaac", 2, "added"), { status: 429 });
  assert.equal(statuses.length, 0);
});

test("a personal token loads public collections without exposing the account that owns it", async () => {
  const paths = [];
  const client = createDiscogsClient({
    token: "fixture-token",
    fetcher: async (url, options) => {
      paths.push(url.pathname);
      assert.equal(options.headers.Authorization, "Discogs token=fixture-token");
      assert.equal(url.searchParams.has("token"), false);
      if (url.pathname === "/oauth/identity") return Response.json({ username: "Isaac" });
      return Response.json({ releases: [fixture], pagination: { items: 1, pages: 1 } });
    },
  });
  const [outcome, result] = await Promise.allSettled([
    client.collection("ISAAC", 1, "added"),
    client.collection("PublicCollector", 1, "added"),
  ]);
  assert.equal(client.configured, true);
  assert.equal(outcome.status, "rejected");
  assert.equal(outcome.reason.status, 403);
  assert.equal(result.status, "fulfilled");
  assert.equal(result.value.records[0].id, 321);
  assert.deepEqual(paths, ["/oauth/identity", "/users/PublicCollector/collection/folders/0/releases"]);
});

test("an operator can explicitly publish the account that owns the Discogs token", async () => {
  const client = createDiscogsClient({
    token: "fixture-token",
    publicCollectionOwner: "ISAAC",
    fetcher: async url => url.pathname === "/oauth/identity"
      ? Response.json({ username: "Isaac" })
      : Response.json({ releases: [fixture], pagination: { items: 1, pages: 1 } }),
  });
  const result = await client.collection("isaac", 1, "added");
  assert.equal(result.total, 1);
  assert.equal(result.records[0].notes, undefined);
});

test("token mode fails closed when Discogs cannot verify the account", async () => {
  let calls = 0;
  const client = createDiscogsClient({
    token: "fixture-token",
    fetcher: async url => {
      calls++;
      assert.equal(url.pathname, "/oauth/identity");
      return new Response("", { status: 401 });
    },
  });
  await assert.rejects(client.collection("Isaac", 1, "added"), { status: 503 });
  assert.equal(calls, 1);
});
