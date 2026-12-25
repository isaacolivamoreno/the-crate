# Crate Room

Crate Room turns a public Discogs collection into a 3D wooden crate. Enter a username or paste a Discogs collection link. Each collection can be shared directly at `/<username>`. Records link to the Discogs release and an Apple Music search for the artist and title.

## Run locally

1. Use Node 24 or newer and install dependencies with `npm ci`.
2. Register a Discogs application in [Settings → Developers](https://www.discogs.com/settings/developers).
3. Copy `.env.example` to `.env` and set `DISCOGS_CONSUMER_KEY` and `DISCOGS_CONSUMER_SECRET` from the app. Keep these server-side. App credentials let visitors see public collections without signing in.
4. Run `npm run build` followed by `npm start` and open `http://localhost:8080`.

Open `/?demo=1` to try the sample crate without credentials. For frontend development, run `npm run dev:api` and `npm run dev` in separate terminals. Run checks with `npm test`.

## NAS deployment

Deploy the Compose project separately from Media Shelf. Supply the two Discogs app credential variables in the project's environment. Build and start with `docker compose up -d --build`. The service uses port 8094 on the NAS by default.

Add `discogs.isaacoliva.io` to the existing Cloudflare Tunnel. If the tunnel runs on a different Docker network, point the route at `http://<NAS-LAN-IP>:8094`. If the container shares a network with the tunnel, use `http://crate-room:8080`. Verify `/api/health` reports `discogsConfigured: true`, then open a known public collection at `/<username>`.

## Collection data

The server only reads folder zero of public collections. It shows release information and cover art, drops collection notes and ratings, and caches mapped pages in memory for five minutes. Collections with more than 50 entries can load more records in the crate.
