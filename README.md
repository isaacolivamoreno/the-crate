# The Crate

The Crate turns a public Discogs collection into a 3D wooden crate. Enter a username or paste a Discogs collection link. Each collection can be shared directly at `/<username>`. Scroll, drag, or swipe to flip through the Media Shelf crate with Discogs artwork on the sleeves. Records link to the Discogs release and an Apple Music search for the artist and title.

## Run locally

1. Use Node 24 or newer and install dependencies with `npm ci`.
2. Register a Discogs application in [Settings → Developers](https://www.discogs.com/settings/developers).
3. Copy `.env.example` to `.env` and set `DISCOGS_TOKEN` to your personal Discogs token. If you have app credentials, set `DISCOGS_CONSUMER_KEY` and `DISCOGS_CONSUMER_SECRET` instead. Keep credentials in the server environment.
4. Run `npm run build` followed by `npm start` and open `http://localhost:8080`.

Open `/?demo=1` to try the sample crate without credentials. For frontend development, run `npm run dev:api` and `npm run dev` in separate terminals. Run checks with `npm test`.

## NAS deployment

Add the `the-crate:` service from [deploy/apps-service.yml](deploy/apps-service.yml) to the existing UGOS `apps` project's `services:` section. Add `the-crate-releases:` under its top-level `volumes:`. Set `DISCOGS_TOKEN` in the project's private environment and redeploy. If Media Shelf already uses `DISCOGS_TOKEN` from the same project `.env`, The Crate can read that value too. The inline Dockerfile installs Git inside the image and clones the public repository.

In the existing Cloudflare Tunnel, route `discogs.isaacoliva.io` to `http://the-crate:8080`. Both containers share the apps project's network. Verify `/api/health` reports `ok: true` and `discogsConfigured: true`, then open a known public collection at `/<username>`.

The checked-in `docker-compose.yml` also works as a separate project. It publishes host port `8094` and can be reached from the tunnel at `http://<NAS-LAN-IP>:8094`.

## Sharing your own crate with a personal token

A personal token can read its owner’s collection even when the owner keeps it private on Discogs. The Crate verifies the token’s owner and keeps that collection off the public site by default. To publish your own crate, enable collection sharing in [Discogs Privacy settings](https://www.discogs.com/settings/privacy), set `DISCOGS_PUBLIC_COLLECTION_OWNER` to your Discogs username in the NAS project’s `.env`, and redeploy. Remove that variable and recreate the container to stop sharing your crate through the token.

## Automatic updates

The container checks GitHub `main` shortly after startup and every `UPDATE_INTERVAL` seconds (300 by default). It builds and tests a candidate separately while the current server runs. A failed build leaves the current release serving. If the candidate fails to start, the supervisor restarts the previous release. The named volume retains the active release across container recreations, and `/api/health` reports the revision actually serving.

Set `AUTO_UPDATE=false` to stop checking GitHub. Rebuild the image when changing Docker setup or the supervisor. Push to `main` once you are ready for the NAS to pick up the change.

## Collection data

The server only reads folder zero of public collections. It shows release information and cover art, drops collection notes and ratings, and caches mapped pages in memory for five minutes. Collections with more than 50 entries can load more records in the crate.
