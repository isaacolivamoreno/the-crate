import express from "express";
import helmet from "helmet";
import { fileURLToPath } from "node:url";
import { CollectionError, createDiscogsClient } from "./discogs.js";
import { createArtworkLoader } from "./artwork.js";

const app = express();
const loadArtwork = createArtworkLoader();
const dist = fileURLToPath(new URL("../dist/", import.meta.url));
const provider = createDiscogsClient({
  key: process.env.DISCOGS_CONSUMER_KEY?.trim(),
  secret: process.env.DISCOGS_CONSUMER_SECRET?.trim(),
  token: process.env.DISCOGS_TOKEN?.trim(),
  publicCollectionOwner: process.env.DISCOGS_PUBLIC_COLLECTION_OWNER?.trim(),
});

app.use(helmet({
  contentSecurityPolicy: {
    directives: {
      imgSrc: ["'self'", "data:", "https://i.discogs.com"],
      upgradeInsecureRequests: null,
    },
  },
}));

app.use("/api", (_req, res, next) => {
  res.set("Cache-Control", "no-store");
  next();
});

app.get("/api/health", (_req, res) => res.json({
  ok: true,
  discogsConfigured: provider.configured,
  ...(process.env.CRATE_REVISION ? { revision: process.env.CRATE_REVISION } : {}),
}));
app.get("/api/artwork", async (req, res) => {
  try {
    const { type, data } = await loadArtwork(req.query.url);
    res.set("Cache-Control", "private, max-age=900").type(type).send(data);
  } catch (error) {
    const status = error instanceof CollectionError ? error.status : 502;
    res.status(status).json({ error: status === 400 ? "Enter a Discogs artwork URL." : "Artwork is unavailable." });
  }
});
app.get("/api/collections/:username", async (req, res) => {
  try {
    const result = await provider.collection(req.params.username, Number(req.query.page ?? 1), req.query.sort ?? "added");
    res.json(result);
  } catch (error) {
    if (error instanceof CollectionError) {
      if (error.status === 429) res.set("Retry-After", "60");
      return res.status(error.status).json({ error: error.message });
    }
    res.status(502).json({ error: "The collection could not be loaded." });
  }
});
app.use("/api", (_req, res) => res.status(404).json({ error: "Unknown request." }));
app.use(express.static(dist, { index: false }));
app.get(["/", "/:username"], (_req, res) => res.sendFile("index.html", { root: dist }));

app.listen(Number(process.env.PORT || 8080), "0.0.0.0");
