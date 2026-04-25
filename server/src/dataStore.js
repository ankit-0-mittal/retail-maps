import fs from "node:fs";
import path from "node:path";
import { parse } from "csv-parse";
import Supercluster from "supercluster";
import { STATE_ABBREVIATIONS } from "./stateMeta.js";

const DEFAULT_CLUSTER_OPTIONS = {
  radius: 60,
  maxZoom: 18,
  minZoom: 0
};

function clampLatitude(latitude) {
  return Math.max(-85, Math.min(85, latitude));
}

function normalizeBounds(bounds) {
  const west = Number(bounds.swLng);
  const south = Number(bounds.swLat);
  const east = Number(bounds.neLng);
  const north = Number(bounds.neLat);

  return {
    west,
    south,
    east,
    north
  };
}

function isPointWithinBounds(store, bounds) {
  const withinLatitude =
    store.latitude >= bounds.south && store.latitude <= bounds.north;

  const withinLongitude = bounds.west <= bounds.east
    ? store.longitude >= bounds.west && store.longitude <= bounds.east
    : store.longitude >= bounds.west || store.longitude <= bounds.east;

  return withinLatitude && withinLongitude;
}

function isCoordinateWithinBounds(latitude, longitude, bounds) {
  return isPointWithinBounds({ latitude, longitude }, bounds);
}

function toFeature(store) {
  return {
    type: "Feature",
    geometry: {
      type: "Point",
      coordinates: [store.longitude, clampLatitude(store.latitude)]
    },
    properties: {
      storeId: store.id,
      brand_name: store.brand_name,
      state: store.state,
      city: store.city,
      zipcode: store.zipcode,
      status: store.status,
      type: store.type,
      channel: store.channel,
      address: store.address
    }
  };
}

function formatStore(record) {
  return {
    id: record.id,
    brand_name: record.brand_name || record.brand_initial || "?",
    latitude: Number(record.latitude),
    longitude: Number(record.longitude),
    state: record.state,
    city: record.city,
    zipcode: record.zipcode,
    status: record.status,
    type: record.type,
    channel: record.channel,
    address: record.address || `${record.city}, ${record.state} ${record.zipcode || ""}`.trim()
  };
}

function aggregateStates(stores) {
  const grouped = new Map();

  for (const store of stores) {
    const current = grouped.get(store.state) || {
      count: 0,
      latitudeTotal: 0,
      longitudeTotal: 0
    };

    current.count += 1;
    current.latitudeTotal += store.latitude;
    current.longitudeTotal += store.longitude;
    grouped.set(store.state, current);
  }

  return Array.from(grouped.entries()).map(([state, values]) => ({
    state,
    abbreviation: STATE_ABBREVIATIONS[state] || state.slice(0, 2).toUpperCase(),
    count: values.count,
    latitude: values.latitudeTotal / values.count,
    longitude: values.longitudeTotal / values.count
  }));
}

function buildClusterIndex(stores) {
  const features = stores.map(toFeature);
  const index = new Supercluster(DEFAULT_CLUSTER_OPTIONS);
  index.load(features);
  return index;
}

function parseCsvFile(csvPath) {
  return new Promise((resolve, reject) => {
    const results = [];
    fs.createReadStream(csvPath)
      .pipe(parse({ columns: true, trim: true, skip_empty_lines: true }))
      .on("data", (record) => {
        const store = formatStore(record);

        if (
          Number.isFinite(store.latitude) &&
          Number.isFinite(store.longitude) &&
          store.state
        ) {
          results.push(store);
        }
      })
      .on("end", () => resolve(results))
      .on("error", reject);
  });
}

function applyFilters(stores, filters = {}) {
  const state = filters.state?.toLowerCase();
  const brand = filters.brand_name?.toLowerCase();
  const status = filters.status?.toLowerCase();

  if (!state && !brand && !status) {
    return stores;
  }

  return stores.filter((store) => {
    if (state && store.state.toLowerCase() !== state) {
      return false;
    }

    if (brand && store.brand_name.toLowerCase() !== brand) {
      return false;
    }

    if (status && store.status.toLowerCase() !== status) {
      return false;
    }

    return true;
  });
}

export async function createDataStore(csvPath) {
  const resolvedPath = path.resolve(csvPath);
  const stores = await parseCsvFile(resolvedPath);
  const clusterIndex = buildClusterIndex(stores);
  const stateSummaries = aggregateStates(stores);

  const metadata = {
    totalStores: stores.length,
    states: [...new Set(stores.map((store) => store.state))].sort(),
    brands: [...new Set(stores.map((store) => store.brand_name))].sort(),
    statuses: [...new Set(stores.map((store) => store.status))].sort()
  };

  return {
    metadata,
    query({ bounds: rawBounds, zoom, filters }) {
      const bounds = normalizeBounds(rawBounds);
      const tier = zoom <= 5 ? "state" : zoom <= 9 ? "cluster" : "store";
      const filteredStores = applyFilters(stores, filters);

      if (tier === "state") {
        const summaries = filteredStores === stores
          ? stateSummaries
          : aggregateStates(filteredStores);

        const statesInView = summaries.filter((summary) =>
          isCoordinateWithinBounds(summary.latitude, summary.longitude, bounds)
        );

        return {
          tier,
          total: statesInView.length,
          items: statesInView
        };
      }

      if (tier === "cluster" && filteredStores === stores) {
        const clusters = clusterIndex
          .getClusters(
            [bounds.west, bounds.south, bounds.east, bounds.north],
            Math.round(zoom)
          )
          .map((feature) => {
            const [longitude, latitude] = feature.geometry.coordinates;

            if (feature.properties.cluster) {
              return {
                kind: "cluster",
                id: feature.id,
                latitude,
                longitude,
                count: feature.properties.point_count
              };
            }

            return {
              kind: "store",
              id: feature.properties.storeId,
              latitude,
              longitude,
              brand_name: feature.properties.brand_name,
              state: feature.properties.state,
              city: feature.properties.city,
              zipcode: feature.properties.zipcode,
              status: feature.properties.status,
              type: feature.properties.type,
              channel: feature.properties.channel,
              address: feature.properties.address
            };
          });

        return {
          tier,
          total: clusters.length,
          items: clusters
        };
      }

      const storesInView = filteredStores.filter((store) =>
        isPointWithinBounds(store, bounds)
      );

      if (tier === "cluster") {
        const filteredClusterIndex = buildClusterIndex(storesInView);
        const clusters = filteredClusterIndex
          .getClusters(
            [bounds.west, bounds.south, bounds.east, bounds.north],
            Math.round(zoom)
          )
          .map((feature) => {
            const [longitude, latitude] = feature.geometry.coordinates;

            if (feature.properties.cluster) {
              return {
                kind: "cluster",
                id: feature.id,
                latitude,
                longitude,
                count: feature.properties.point_count
              };
            }

            return {
              kind: "store",
              id: feature.properties.storeId,
              latitude,
              longitude,
              brand_name: feature.properties.brand_name,
              state: feature.properties.state,
              city: feature.properties.city,
              zipcode: feature.properties.zipcode,
              status: feature.properties.status,
              type: feature.properties.type,
              channel: feature.properties.channel,
              address: feature.properties.address
            };
          });

        return {
          tier,
          total: clusters.length,
          items: clusters
        };
      }

      return {
        tier,
        total: storesInView.length,
        items: storesInView
      };
    }
  };
}
