import assert from "node:assert/strict";
import test from "node:test";
import { createArtworkLoader } from "./artwork.js";

const image = "https://i.discogs.com/record-cover.jpg";

test("same-origin artwork reuses one upstream image request without sending credentials", async () => {
  let requests = 0;
  const load = createArtworkLoader(async (url, options) => {
    requests++;
    assert.equal(url, image);
    assert.equal(options.redirect, "error");
    assert.equal(options.headers.Authorization, undefined);
    return new Response(new Uint8Array([255, 216, 255, 217]), { headers: { "content-type": "image/jpeg" } });
  });

  const [one, two] = await Promise.all([load(image), load(image)]);
  assert.equal(requests, 1);
  assert.equal(one.type, "image/jpeg");
  assert.deepEqual(one, two);
});

test("artwork rejects non-Discogs hosts, non-image content, and oversized images", async () => {
  const wrongType = createArtworkLoader(async () =>
    new Response("<html>Error</html>", { headers: { "content-type": "text/html" } }));
  assert.throws(() => wrongType("https://i.discogs.com.example.org/cover.jpg"), { status: 400 });
  await assert.rejects(wrongType(image), { status: 502 });

  const tooLarge = createArtworkLoader(async () => new Response(
    new Uint8Array(3 * 1024 * 1024 + 1), { headers: { "content-type": "image/png" } },
  ));
  await assert.rejects(tooLarge(image), { status: 502 });
});
