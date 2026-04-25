import { useEffect, useMemo, useRef, useState } from "react";
import {
  GoogleMap,
  InfoWindowF,
  MarkerF,
  useJsApiLoader
} from "@react-google-maps/api";
import { getBrandConfig, getBrandLogoUrl, getBrandColor } from "./brandConfig";

const API_BASE_URL = import.meta.env.VITE_API_BASE_URL || "http://localhost:3001";
const GOOGLE_MAPS_API_KEY = import.meta.env.VITE_GOOGLE_MAPS_API_KEY || "";
const INITIAL_CENTER = { lat: 39.8283, lng: -98.5795 };
const INITIAL_ZOOM = 4;
const MAP_CONTAINER_STYLE = { width: "100%", height: "100%" };

function formatCompactCount(count) {
  return new Intl.NumberFormat("en-US", {
    notation: "compact",
    maximumFractionDigits: 1
  }).format(count);
}

function roundCoordinate(value) {
  return Math.round(value * 10) / 10;
}

function createCacheKey(bounds, zoom, filters) {
  return JSON.stringify({
    tier: zoom <= 5 ? "state" : zoom <= 9 ? "cluster" : "store",
    bounds: {
      neLat: roundCoordinate(bounds.neLat),
      neLng: roundCoordinate(bounds.neLng),
      swLat: roundCoordinate(bounds.swLat),
      swLng: roundCoordinate(bounds.swLng)
    },
    filters
  });
}

function buildParams(bounds, zoom, filters) {
  const params = new URLSearchParams({
    neLat: bounds.neLat.toString(),
    neLng: bounds.neLng.toString(),
    swLat: bounds.swLat.toString(),
    swLng: bounds.swLng.toString(),
    zoom: zoom.toString()
  });

  for (const [key, value] of Object.entries(filters)) {
    if (value) {
      params.set(key, value);
    }
  }

  return params.toString();
}

function getBoundsFromMap(map) {
  const bounds = map.getBounds();

  if (!bounds) {
    return null;
  }

  const northEast = bounds.getNorthEast();
  const southWest = bounds.getSouthWest();

  return {
    neLat: northEast.lat(),
    neLng: northEast.lng(),
    swLat: southWest.lat(),
    swLng: southWest.lng()
  };
}

function createMarkerIcon(label, background, size = 48) {
  const svg = window.btoa(`
    <svg xmlns="http://www.w3.org/2000/svg" width="${size}" height="${size}">
      <circle cx="${size / 2}" cy="${size / 2}" r="${size / 2 - 2}" fill="${background}" stroke="#ffffff" stroke-width="3" />
      <text x="50%" y="54%" text-anchor="middle" font-family="Arial, sans-serif" font-size="${size / 2.8}" font-weight="700" fill="#ffffff">${label}</text>
    </svg>
  `);

  return {
    url: `data:image/svg+xml;base64,${svg}`,
    scaledSize: new window.google.maps.Size(size, size)
  };
}

function createStateMarker(summary) {
  return {
    position: { lat: summary.latitude, lng: summary.longitude },
    label: `${summary.abbreviation} ${formatCompactCount(summary.count)}`,
    count: summary.count
  };
}

function createStoreMarker(store) {
  const brandColor = getBrandColor(store.brand_name);
  return {
    position: { lat: store.latitude, lng: store.longitude },
    icon: createMarkerIcon(store.brand_name, brandColor, 40)
  };
}

function BrandLogo({ code, size = 48 }) {
  const config = getBrandConfig(code);
  const logoUrl = getBrandLogoUrl(code);
  const [error, setError] = useState(false);

  if (logoUrl && !error) {
    return (
      <img
        src={logoUrl}
        alt={`${config.name} logo`}
        width={size}
        height={size}
        style={{ objectFit: "contain", borderRadius: "8px" }}
        onError={() => setError(true)}
      />
    );
  }

  return (
    <div
      style={{
        width: size,
        height: size,
        borderRadius: "50%",
        background: config.color,
        color: "#fff",
        display: "flex",
        alignItems: "center",
        justifyContent: "center",
        fontWeight: 700,
        fontSize: size * 0.45,
        fontFamily: "Arial, sans-serif",
        textTransform: "uppercase",
        letterSpacing: "0.05em",
        flexShrink: 0,
      }}
    >
      {code?.slice(0, 2) || "?"}
    </div>
  );
}

function StoreInfoWindow({ store, onClose }) {
  const config = getBrandConfig(store.brand_name);
  const logoUrl = getBrandLogoUrl(store.brand_name);
  const [imgError, setImgError] = useState(false);

  return (
    <div className="info-window">
      <div className="info-window-header" style={{ borderColor: config.color }}>
        {logoUrl && !imgError ? (
          <img
            src={logoUrl}
            alt={`${config.name} logo`}
            className="info-window-logo"
            onError={() => setImgError(true)}
          />
        ) : (
          <div
            className="info-window-initial"
            style={{ background: config.color }}
          >
            {store.brand_name?.slice(0, 2) || "?"}
          </div>
        )}
        <div className="info-window-title">
          <strong style={{ color: config.color }}>{config.name}</strong>
          <span className="info-window-code">{store.brand_name}</span>
        </div>
      </div>

      <div className="info-window-body">
        <p className="info-window-address">{store.address}</p>
        <p className="info-window-city">
          {store.city}, {store.state} {store.zipcode}
        </p>

        <div className="info-window-tags">
          <span
            className="info-window-tag"
            style={{
              background: config.bgColor,
              color: config.color,
            }}
          >
            {store.status}
          </span>
          {store.type && (
            <span className="info-window-tag info-window-tag--muted">
              {store.type}
            </span>
          )}
          {store.channel && (
            <span className="info-window-tag info-window-tag--muted">
              {store.channel}
            </span>
          )}
        </div>
      </div>
    </div>
  );
}

function Filters({ metadata, filters, onChange, onReset }) {
  return (
    <aside className="sidebar">
      <div>
        <p className="eyebrow">Server-side filters</p>
        <h1>US Retail Locations</h1>
        <p className="muted">
          Viewport-aware fetching with state summaries, clusters, and individual store markers.
        </p>
      </div>

      <label>
        <span>State</span>
        <select value={filters.state} onChange={(event) => onChange("state", event.target.value)}>
          <option value="">All states</option>
          {metadata.states.map((state) => (
            <option key={state} value={state}>
              {state}
            </option>
          ))}
        </select>
      </label>

      <label>
        <span>Brand</span>
        <select value={filters.brand} onChange={(event) => onChange("brand", event.target.value)}>
          <option value="">All brands</option>
          {metadata.brands.map((brand) => (
            <option key={brand} value={brand}>
              {brand}
            </option>
          ))}
        </select>
      </label>

      <label>
        <span>Status</span>
        <select value={filters.status} onChange={(event) => onChange("status", event.target.value)}>
          <option value="">All statuses</option>
          {metadata.statuses.map((status) => (
            <option key={status} value={status}>
              {status}
            </option>
          ))}
        </select>
      </label>

      <button className="secondary-button" type="button" onClick={onReset}>
        Reset filters
      </button>
    </aside>
  );
}

export default function App() {
  const mapRef = useRef(null);
  const cacheRef = useRef(new Map());
  const debounceRef = useRef();

  const [metadata, setMetadata] = useState({ states: [], brands: [], statuses: [] });
  const [filters, setFilters] = useState({ state: "", brand: "", status: "" });
  const [mapState, setMapState] = useState({
    center: INITIAL_CENTER,
    zoom: INITIAL_ZOOM
  });
  const [locationsResponse, setLocationsResponse] = useState({ tier: "state", items: [], total: 0 });
  const [selectedStore, setSelectedStore] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  const { isLoaded } = useJsApiLoader({
    id: "google-map-script",
    googleMapsApiKey: GOOGLE_MAPS_API_KEY
  });

  useEffect(() => {
    fetch(`${API_BASE_URL}/api/meta`)
      .then((response) => response.json())
      .then((data) => setMetadata(data))
      .catch(() => setMetadata({ states: [], brands: [], statuses: [] }));
  }, []);

  const handleFilterChange = (key, value) => {
    cacheRef.current.clear();
    setFilters((current) => ({ ...current, [key]: value }));
  };

  const handleResetFilters = () => {
    cacheRef.current.clear();
    setFilters({ state: "", brand: "", status: "" });
  };

  const fetchViewportData = (map) => {
    const bounds = getBoundsFromMap(map);
    if (!bounds) {
      return;
    }

    const zoom = map.getZoom() || INITIAL_ZOOM;
    const cacheKey = createCacheKey(bounds, zoom, filters);
    const cachedResponse = cacheRef.current.get(cacheKey);

    setMapState({
      center: map.getCenter()?.toJSON() || INITIAL_CENTER,
      zoom
    });

    if (cachedResponse) {
      setLocationsResponse(cachedResponse);
      setLoading(false);
      setError("");
      return;
    }

    setLoading(true);
    fetch(`${API_BASE_URL}/api/locations?${buildParams(bounds, zoom, filters)}`)
      .then(async (response) => {
        if (!response.ok) {
          const message = await response.text();
          throw new Error(message || "Failed to fetch locations");
        }

        return response.json();
      })
      .then((data) => {
        cacheRef.current.set(cacheKey, data);
        setLocationsResponse(data);
        setError("");
      })
      .catch((fetchError) => {
        setError(fetchError.message);
      })
      .finally(() => {
        setLoading(false);
      });
  };

  useEffect(() => {
    if (mapRef.current) {
      fetchViewportData(mapRef.current);
    }
  }, [filters]);

  const summaryText = useMemo(() => {
    const tierLabels = {
      state: "State totals",
      cluster: "Viewport clusters",
      store: "Store markers"
    };

    return `${tierLabels[locationsResponse.tier] || "Locations"} • ${locationsResponse.total} item${locationsResponse.total === 1 ? "" : "s"}`;
  }, [locationsResponse]);

  const onMapLoad = (map) => {
    mapRef.current = map;
    fetchViewportData(map);
  };

  const onMapIdle = () => {
    if (!mapRef.current) {
      return;
    }

    window.clearTimeout(debounceRef.current);
    debounceRef.current = window.setTimeout(() => {
      fetchViewportData(mapRef.current);
    }, 250);
  };


  if (!isLoaded) {
    return <div className="fullscreen-message">Loading Google Maps…</div>;
  }

  return (
    <div className="app-shell">
      <Filters
        metadata={metadata}
        filters={filters}
        onChange={handleFilterChange}
        onReset={handleResetFilters}
      />

      <main className="map-panel">
        <div className="map-toolbar">
          <div>
            <p className="eyebrow">Current tier</p>
            <strong>{summaryText}</strong>
          </div>
          <div className="status-row">
            <span>Zoom {mapState.zoom.toFixed(1)}</span>
            {loading ? <span className="pill">Fetching viewport…</span> : null}
          </div>
        </div>

        <div className="map-frame">
          <GoogleMap
            mapContainerStyle={MAP_CONTAINER_STYLE}
            center={mapState.center}
            zoom={mapState.zoom}
            onLoad={onMapLoad}
            onIdle={onMapIdle}
            options={{
              mapTypeControl: false,
              streetViewControl: false,
              fullscreenControl: false,
              zoomControl: true,
              minZoom: 3
            }}
          >
            {locationsResponse.tier === "state" &&
              locationsResponse.items.map((summary) => {
                const marker = createStateMarker(summary);

                return (
                  <MarkerF
                    key={summary.state}
                    position={marker.position}
                    label={{
                      text: marker.label,
                      color: "#12313b",
                      fontWeight: "700",
                      className: "state-label"
                    }}
                    icon={{
                      path: window.google.maps.SymbolPath.CIRCLE,
                      scale: 18,
                      fillColor: "#f97316",
                      fillOpacity: 0.95,
                      strokeColor: "#fff7ed",
                      strokeWeight: 2
                    }}
                  />
                );
              })}

            {locationsResponse.tier === "cluster" &&
              locationsResponse.items.map((item) => (
                <MarkerF
                  key={`${item.kind}-${item.id}`}
                  position={{ lat: item.latitude, lng: item.longitude }}
                  clickable={item.kind !== "cluster"}
                  icon={
                    item.kind === "cluster"
                      ? createMarkerIcon(String(item.count), "#ea580c", 52)
                      : createStoreMarker(item).icon
                  }
                />
              ))}

            {locationsResponse.tier === "store" &&
              locationsResponse.items.map((store) => (
                <MarkerF
                  key={store.id}
                  position={{ lat: store.latitude, lng: store.longitude }}
                  icon={createStoreMarker(store).icon}
                  onClick={() => setSelectedStore(store)}
                />
              ))}

            {selectedStore ? (
              <InfoWindowF
                position={{ lat: selectedStore.latitude, lng: selectedStore.longitude }}
                onCloseClick={() => setSelectedStore(null)}
              >
                <StoreInfoWindow store={selectedStore} />
              </InfoWindowF>
            ) : null}
          </GoogleMap>

          {error ? <div className="overlay-card error-card">{error}</div> : null}
          {!loading && locationsResponse.items.length === 0 ? (
            <div className="overlay-card">No stores matched the current viewport and filters.</div>
          ) : null}
        </div>
      </main>
    </div>
  );
}
