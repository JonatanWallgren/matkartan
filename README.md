# Matkartan

Matkartan is a small static web application for exploring Swedish restaurants and food businesses recommended in a Reddit thread.

This repository intentionally starts with plain JavaScript, ES modules, static JSON, and Leaflet. There is no backend, runtime geocoding, framework, or heavy build step.

## Data

The authoritative restaurant dataset lives at:

```text
data/source/matkartan-enriched-best-guess.json
```

The browser reads a generated, reduced payload from:

```text
data/public/places.json
```

Generate it with:

```sh
npm run build:data
```

`data/public/places.json` is generated and should not be edited directly. Corrections belong in the authoritative enriched JSON, followed by validation and a rebuild.

Records are included in the public payload when they have finite latitude and longitude, valid coordinate ranges, and are not explicitly rejected. Records without usable coordinates remain in the authoritative dataset and are skipped with warnings during `npm run build:data`.

The public app shows `HIGH`, `MEDIUM`, and `LOW` confidence records. LOW-confidence records may still be shown because a best available coordinate can be useful when it is clearly labelled as approximate.

Confidence labels:

- `HIGH`: high confidence, normal marker styling.
- `MEDIUM`: medium confidence, distinct full-opacity marker.
- `LOW`: approximate place, visible marker with dashed/reduced-confidence styling.

## Geocoding Architecture

Matkartan treats geocoding as an offline editorial pipeline:

```text
restaurant -> address query -> provider candidates -> deterministic plausibility evaluation -> human decision -> generated enriched dataset
```

The public browser app never geocodes. It only reads stored coordinates from `data/public/places.json`.

Provider-specific code is isolated under `src/geocoding/providers/`. The initial provider is `NominatimGeocoder`, which normalises Nominatim responses into provider-neutral candidates before scoring or review code sees them. To switch provider, add another adapter with the same `provider` and `geocode(query, options)` shape, returning normalised candidates.

Provider confidence is not trusted blindly. A geocoder returns candidates; Matkartan decides whether those candidates are plausible; a human decides whether coordinates become trusted repository data.

## Geocoding Commands

Run one record before any batch:

```sh
npm run geocode -- --record frank
```

Run a small resumable batch:

```sh
npm run geocode -- --limit 10
```

Refresh cached provider responses deliberately:

```sh
npm run geocode -- --record frank --force
```

Generate the static review page:

```sh
npm run geocode:review
```

Open or serve:

```text
data/working/geocoding-review.html
```

Apply accepted decisions to a generated enriched dataset:

```sh
npm run geocode:apply
```

Then rebuild the public payload:

```sh
npm run build:data
```

`build:data` reads `data/source/matkartan-enriched-best-guess.json` and writes `data/public/places.json`.

## Geocoding Files

Provider responses are cached one query per file under:

```text
data/working/geocoding-cache/
```

The deterministic cache key includes provider, normalised query and relevant provider options. Cached empty results are reused unless `--force` is supplied. Writes use a temporary file and rename so interruption should not corrupt existing cache entries.

Geocoding run output goes to:

```text
data/working/geocoding-results.json
```

Human decisions are separate:

```text
data/working/geocoding-decisions.json
```

The review page updates decisions in memory and offers copy/download JSON. Replace `data/working/geocoding-decisions.json` with that output, then run `npm run geocode:apply`. The static page does not write repository files directly and is not a backend.

Accepted decisions produce:

```text
data/working/restaurants.geocoded.json
```

Accepted locations retain provider provenance:

```json
{
  "latitude": 59.123,
  "longitude": 18.456,
  "status": "VERIFIED",
  "source": "nominatim",
  "sourceId": "node/123456",
  "matchQuality": "BUILDING",
  "checkedAt": "2026-07-16",
  "manuallyVerified": true,
  "verificationNotes": "Accepted through geocoding review."
}
```

## Candidate Evaluation

Candidate scoring is implemented in `src/geocoding/evaluate-candidate.mjs` as explicit rules. It evaluates:

- country match
- municipality or locality match
- postal-code match
- street match
- house-number match
- business-name similarity as supporting evidence only
- result type, with broad centroids treated cautiously
- ambiguous source records and multiple-address records
- similarly plausible multiple candidates

`HIGH` confidence candidates may be recommended for acceptance, but only explicit review decisions create trusted coordinates. `MEDIUM` and `LOW` always require review. Ambiguous source records always require review even if the candidate itself scores strongly.

## Nominatim Use

The public Nominatim service is suitable only for careful, low-volume, cached development use. It is not a permanent production dependency.

For Nominatim the pipeline:

- sends sequential requests only
- waits at least one second between requests
- sends an identifying `User-Agent`
- caches all responses
- never calls Nominatim from the public browser app

Optional environment variables:

```sh
NOMINATIM_EMAIL=you@example.com
NOMINATIM_USER_AGENT="Matkartan/0.1 (you@example.com)"
NOMINATIM_BASE_URL="https://nominatim.openstreetmap.org/search"
```

The older `MATKARTAN_GEOCODER_EMAIL` and `MATKARTAN_GEOCODER_USER_AGENT` names are also supported, but the `NOMINATIM_*` names are preferred for local setup.

## Geocoding Review Workflow

Full workflow, including external geocoding requests:

```sh
export NOMINATIM_USER_AGENT="Matkartan/0.1 (maintainer: Jonatan Wallgren; contact: info@kolibrinkpg.com)"
export NOMINATIM_EMAIL="info@kolibrinkpg.com"

npm run geocode
npm run geocode:review
npm run dev
```

Then open:

```text
http://localhost:3000/data/working/geocoding-review.html
```

Shorter workflow after geocoding results already exist:

```sh
npm run review
```

Command roles:

- `npm run geocode` performs external provider requests and uses the local cache.
- `npm run geocode:review` only generates static HTML at `data/working/geocoding-review.html`.
- `npm run dev` serves repository files locally.
- `npm run review` regenerates the review page and starts the local server. It does not run geocoding.
- The review page does not write repository files directly.
- Downloaded or copied decisions must replace `data/working/geocoding-decisions.json`.

The local development server serves:

```text
http://localhost:3000/
http://localhost:3000/data/working/geocoding-review.html
http://localhost:3000/data/working/geocoding-results.json
http://localhost:3000/data/public/places.json
```

## Map Tiles

Tile provider settings are isolated in `src/config/map.js`.

Local development uses the public OpenStreetMap tile server. That server is not intended for production application traffic. Replace `src/config/map.js` with a production tile provider before deploying broadly.

## Data Maintenance

1. Edit `data/source/matkartan-enriched-best-guess.json`.
2. Run `npm run validate:data`.
3. Run `npm run build:data`.
4. Run `npm test` or `npm run check`.
5. Inspect the map with `npm run dev`.

The application never performs runtime geocoding. Geocoding and research are offline editorial work, and the browser reads only `data/public/places.json`.

## Development

```sh
npm install
npm run validate:data
npm run build:data
npm test
npm run dev
```

Or run the local non-network check sequence:

```sh
npm run check
```

The app is statically deployable: serve the repository root with any static file server.
