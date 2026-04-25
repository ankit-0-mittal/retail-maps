# Interactive US Retail Locations Map

Full-stack assignment solution using a React frontend and an Express backend. The backend loads a CSV file at startup, serves viewport-scoped geospatial results, and switches between three zoom tiers:

- `zoom <= 5`: one marker per state with store totals
- `zoom 6-9`: clustered viewport markers via `supercluster`
- `zoom >= 10`: individual store markers with info windows

## Tech choices

- Frontend: React + Vite + `@react-google-maps/api`
- Backend: Node.js + Express
- Spatial strategy: in-memory dataset plus `supercluster`
- Filters: server-side `state`, `brand`, and `status`

This avoids database setup during a timed exercise while still keeping the critical requirement intact: the API only returns data for the current viewport and active zoom tier.

## Project structure

- `client/`: React map UI
- `server/`: Express API and CSV loader
- `data/`: sample CSV for local smoke testing

## Setup

1. Copy `.env.example` to `.env`.
2. Fill in `GOOGLE_MAPS_API_KEY`.
3. Point `CSV_PATH` at the provided assignment CSV. If you skip this, the app uses `data/sample-stores.csv`.
4. Install dependencies:

```bash
npm install
```

5. Start the frontend and backend together:

```bash
npm run dev
```

Frontend runs on `http://localhost:5173` and the API runs on `http://localhost:3001`.

## Environment variables

```bash
GOOGLE_MAPS_API_KEY=your_key_here
VITE_GOOGLE_MAPS_API_KEY=your_key_here
VITE_API_BASE_URL=http://localhost:3001
PORT=3001
CLIENT_PORT=5173
CLIENT_ORIGIN=http://localhost:5173
CSV_PATH=./data/sample-stores.csv
```

The Vite client reads env vars from the repo root via `client/vite.config.js`, so a single root `.env` is enough for both apps.

## API

### `GET /api/meta`

Returns the distinct states, brands, and statuses detected in the dataset.

### `GET /api/locations`

Query params:

- `neLat`, `neLng`, `swLat`, `swLng`
- `zoom`
- optional `state`, `brand`, `status`

Behavior:

- Returns state summaries when zoomed out
- Returns clustered markers at mid zoom
- Returns individual stores at deep zoom
- Always restricts the response to the current viewport

## Performance notes

- The frontend debounces map idles by 250ms.
- A simple client cache reuses responses for rounded viewport bounds.
- The backend keeps the dataset in memory after startup.
- For unfiltered clustering, a single prebuilt `supercluster` index is reused.
- For filtered requests, the backend rebuilds cluster data from the filtered viewport subset as a time-boxed trade-off.

## Trade-offs

- I used in-memory indexing instead of PostGIS to keep setup light within the assignment window.
- State centroids are derived from store coordinates rather than official geographic centroids.
- Brand markers use generated SVG badges by default; if brand PNGs are provided, the client can be extended to map initials to real assets.

## What I would improve with more time

- Move filtered clustering to a persistent geospatial store or precomputed secondary indexes.
- Add request metrics and result timing to validate the sub-500ms goal on the full dataset.
- Support actual logo assets and richer store detail panels.
- Add automated tests for viewport query behavior and zoom-tier transitions.

## AI usage

AI assistance was used for scaffolding, implementation, and documentation, with manual review of the resulting code and trade-offs.
