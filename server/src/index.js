import path from "node:path";
import { fileURLToPath } from "node:url";
import express from "express";
import cors from "cors";
import dotenv from "dotenv";
import { createDataStore } from "./dataStore.js";

dotenv.config({ path: path.resolve(process.cwd(), "..", ".env") });
dotenv.config();

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const rootDir = path.resolve(__dirname, "..", "..");
const clientDistDir = path.resolve(rootDir, "client", "dist");

const PORT = Number(process.env.PORT || 3001);
const CLIENT_ORIGIN = process.env.CLIENT_ORIGIN || "http://localhost:5173";
const CSV_PATH = path.resolve(
  rootDir,
  process.env.CSV_PATH || "data/sample-stores.csv"
);

const app = express();
app.use(cors({ origin: CLIENT_ORIGIN }));
app.use(express.json());

let dataStore;

function parseRequestFilters(query) {
  return {
    state: query.state,
    brand: query.brand,
    status: query.status
  };
}

function parseRequestBounds(query) {
  const bounds = {
    neLat: Number(query.neLat),
    neLng: Number(query.neLng),
    swLat: Number(query.swLat),
    swLng: Number(query.swLng)
  };

  for (const value of Object.values(bounds)) {
    if (!Number.isFinite(value)) {
      return null;
    }
  }

  return bounds;
}

app.get("/api/health", (_req, res) => {
  res.json({
    ok: true,
    ready: Boolean(dataStore)
  });
});

app.get("/api/meta", (_req, res) => {
  if (!dataStore) {
    res.status(503).json({ error: "Dataset still loading" });
    return;
  }

  res.json(dataStore.metadata);
});

app.get("/api/locations", (req, res) => {
  if (!dataStore) {
    res.status(503).json({ error: "Dataset still loading" });
    return;
  }

  const bounds = parseRequestBounds(req.query);
  const zoom = Number(req.query.zoom);

  if (!bounds || !Number.isFinite(zoom)) {
    res.status(400).json({ error: "Missing or invalid viewport bounds / zoom" });
    return;
  }

  const result = dataStore.query({
    bounds,
    zoom,
    filters: parseRequestFilters(req.query)
  });

  res.json(result);
});

if (process.env.NODE_ENV === "production") {
  app.use(express.static(clientDistDir));
  app.get("*", (_req, res) => {
    res.sendFile(path.resolve(clientDistDir, "index.html"));
  });
}

createDataStore(CSV_PATH)
  .then((store) => {
    dataStore = store;
    app.listen(PORT, () => {
      console.log(`Retail map API listening on http://localhost:${PORT}`);
      console.log(`Loaded ${store.metadata.totalStores} stores from ${CSV_PATH}`);
    });
  })
  .catch((error) => {
    console.error("Failed to initialize data store", error);
    process.exit(1);
  });
