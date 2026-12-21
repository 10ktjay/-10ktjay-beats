"use client";

import { useEffect, useRef, useState } from "react";
import L from "leaflet";
import "leaflet/dist/leaflet.css";
import type { MapArtist } from "@/lib/types";

/** Free OpenStreetMap raster tiles — no API key. Dark styling via CSS filter. */
const OSM_TILES = "https://tile.openstreetmap.org/{z}/{x}/{y}.png";
const DEFAULT_CENTER: L.LatLngExpression = [39.5, -96];
const DEFAULT_ZOOM = 4;
/** ~1 m — treat coords within this as the same city pin. */
const OVERLAP_EPS = 1e-5;
/** ~45 m ring so stacked Atlanta pins stay separately clickable. */
const OFFSET_RADIUS_DEG = 0.0004;

type LeafletEl = HTMLElement & { _leaflet_id?: number | null };

function isFiniteCoord(value: unknown): value is number {
  return typeof value === "number" && Number.isFinite(value);
}

function hasPlottableCoords(artist: MapArtist) {
  return (
    isFiniteCoord(artist.lat) &&
    isFiniteCoord(artist.lng) &&
    artist.lat >= -90 &&
    artist.lat <= 90 &&
    artist.lng >= -180 &&
    artist.lng <= 180
  );
}

function clearLeafletId(el: HTMLElement | null | undefined) {
  if (!el) return;
  const node = el as LeafletEl;
  if (node._leaflet_id != null) {
    delete node._leaflet_id;
  }
}

function pinsSignature(artists: MapArtist[]) {
  return artists
    .map((artist) => `${artist.id}:${artist.lat},${artist.lng}:${artist.queueLabel ?? artist.status}`)
    .join("|");
}

function escapeHtml(value: string) {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

function popupHtml(artist: MapArtist) {
  const badge = escapeHtml(artist.queueLabel || artist.status || "");
  const title = escapeHtml(artist.track || artist.name || "Submission");
  const place = escapeHtml([artist.city, artist.region].filter(Boolean).join(", "));
  return `<div class="map-pin-popup"><div class="map-pin-popup-badge">${badge}</div><div class="map-pin-popup-title">${title}</div>${
    place ? `<div class="map-pin-popup-place">${place}</div>` : ""
  }</div>`;
}

/**
 * Spread pins that share the same lat/lng into a small ring so each stays clickable
 * (common for multiple Atlanta submissions geocoded to the same city point).
 */
export function offsetOverlappingPins(artists: MapArtist[]): MapArtist[] {
  const groups = new Map<string, MapArtist[]>();
  for (const artist of artists) {
    const key = `${Math.round(artist.lat / OVERLAP_EPS)}:${Math.round(artist.lng / OVERLAP_EPS)}`;
    const bucket = groups.get(key);
    if (bucket) bucket.push(artist);
    else groups.set(key, [artist]);
  }

  const out: MapArtist[] = [];
  for (const group of groups.values()) {
    if (group.length === 1) {
      out.push(group[0]);
      continue;
    }
    group.forEach((artist, index) => {
      const angle = (2 * Math.PI * index) / group.length - Math.PI / 2;
      out.push({
        ...artist,
        lat: artist.lat + OFFSET_RADIUS_DEG * Math.cos(angle),
        lng: artist.lng + OFFSET_RADIUS_DEG * Math.sin(angle),
      });
    });
  }
  return out;
}

/**
 * Frame the map for a pin set.
 * - 0 pins: no-op
 * - 1 pin or fully overlapping box: setView (fitBounds on a zero-area box throws / no-ops badly)
 * - 2+ distinct pins: fitBounds when valid
 */
function frameMap(map: L.Map, artists: MapArtist[], focusZoom?: number) {
  if (artists.length === 0) return;

  if (artists.length === 1) {
    const only = artists[0];
    map.setView([only.lat, only.lng], Math.max(map.getZoom(), focusZoom ?? 5), { animate: true });
    return;
  }

  const points = artists.map((artist) => L.latLng(artist.lat, artist.lng));
  const bounds = L.latLngBounds(points);
  if (!bounds.isValid()) return;

  const sw = bounds.getSouthWest();
  const ne = bounds.getNorthEast();
  const overlapping =
    Math.abs(sw.lat - ne.lat) < OVERLAP_EPS && Math.abs(sw.lng - ne.lng) < OVERLAP_EPS;
  if (overlapping) {
    map.setView(bounds.getCenter(), Math.max(map.getZoom(), focusZoom ?? 5), { animate: true });
    return;
  }

  map.fitBounds(bounds, { padding: [48, 48], maxZoom: 8, animate: true });
}

function makeIcons() {
  return {
    pin: L.divIcon({
      className: "amber-pin",
      html: '<span class="pin-glow"></span><span class="pin-core"></span>',
      iconSize: [28, 28],
      iconAnchor: [14, 14],
    }),
    active: L.divIcon({
      className: "amber-pin is-active",
      html: '<span class="pin-glow"></span><span class="pin-core"></span>',
      iconSize: [28, 28],
      iconAnchor: [14, 14],
    }),
  };
}

/**
 * Imperative Leaflet map — avoids react-leaflet MapContainer remount races on
 * Next.js client navigations ("Map container is already initialized").
 * Map is created once; filter/pin changes only rewrite the marker layer.
 */
export default function LiveMap({
  artists,
  selectedId,
  onSelect,
  focusZoom,
}: {
  artists: MapArtist[];
  selectedId: string | null;
  onSelect: (id: string) => void;
  focusZoom?: number;
}) {
  const containerRef = useRef<HTMLDivElement>(null);
  const mapRef = useRef<L.Map | null>(null);
  const markersRef = useRef<L.LayerGroup | null>(null);
  const iconsRef = useRef<ReturnType<typeof makeIcons> | null>(null);
  const onSelectRef = useRef(onSelect);
  const focusZoomRef = useRef(focusZoom);
  const prevPinsSigRef = useRef<string>("");
  const prevSelectedRef = useRef<string | null>(null);
  const [mapReady, setMapReady] = useState(false);

  onSelectRef.current = onSelect;
  focusZoomRef.current = focusZoom;

  // Create map once; always destroy + clear _leaflet_id on unmount (client-nav safe).
  useEffect(() => {
    const el = containerRef.current;
    if (!el) return;

    clearLeafletId(el);
    el.replaceChildren();

    let map: L.Map;
    try {
      map = L.map(el, { scrollWheelZoom: true });
    } catch {
      // Stale _leaflet_id from a prior SPA mount — clear and retry.
      clearLeafletId(el);
      el.replaceChildren();
      map = L.map(el, { scrollWheelZoom: true });
    }

    map.setView(DEFAULT_CENTER, DEFAULT_ZOOM);
    L.tileLayer(OSM_TILES, {
      attribution: '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>',
      maxZoom: 19,
      className: "live-map-tiles",
      errorTileUrl: "data:image/gif;base64,R0lGODlhAQABAIAAAAAAAP///yH5BAEAAAAALAAAAAABAAEAAAIBRAA7",
    }).addTo(map);

    const markers = L.layerGroup().addTo(map);
    mapRef.current = map;
    markersRef.current = markers;
    iconsRef.current = makeIcons();
    setMapReady(true);

    const invalidate = () => {
      try {
        map.invalidateSize({ pan: false });
      } catch {
        /* torn down */
      }
    };
    invalidate();
    const t1 = window.setTimeout(invalidate, 100);
    const t2 = window.setTimeout(invalidate, 400);
    window.addEventListener("resize", invalidate);
    const ro = typeof ResizeObserver !== "undefined" ? new ResizeObserver(() => invalidate()) : null;
    ro?.observe(el);

    return () => {
      window.clearTimeout(t1);
      window.clearTimeout(t2);
      window.removeEventListener("resize", invalidate);
      ro?.disconnect();
      setMapReady(false);
      try {
        map.remove();
      } catch {
        /* already removed */
      }
      mapRef.current = null;
      markersRef.current = null;
      iconsRef.current = null;
      clearLeafletId(el);
    };
  }, []);

  // Markers-only updates — never recreate L.map when the filter/pin set changes.
  useEffect(() => {
    if (!mapReady) return;
    const map = mapRef.current;
    const markers = markersRef.current;
    const icons = iconsRef.current;
    if (!map || !markers || !icons) return;

    const plottable = (Array.isArray(artists) ? artists : []).filter(hasPlottableCoords);
    const spaced = offsetOverlappingPins(plottable);
    const signature = pinsSignature(spaced);
    const pinsChanged = signature !== prevPinsSigRef.current;
    const selectedChanged = selectedId !== prevSelectedRef.current;

    markers.clearLayers();
    let selectedMarker: L.Marker | null = null;
    for (const artist of spaced) {
      const marker = L.marker([artist.lat, artist.lng], {
        icon: artist.id === selectedId ? icons.active : icons.pin,
        title: artist.queueLabel ? `${artist.name} · ${artist.queueLabel}` : artist.name,
      });
      marker.bindPopup(popupHtml(artist), {
        className: "map-pin-popup-pane",
        closeButton: false,
        maxWidth: 220,
      });
      marker.on("click", () => onSelectRef.current(artist.id));
      markers.addLayer(marker);
      if (artist.id === selectedId) selectedMarker = marker;
    }

    try {
      if (pinsChanged) {
        frameMap(map, spaced, focusZoomRef.current);
      }
      const selected = spaced.find((artist) => artist.id === selectedId) ?? null;
      if (selected && (selectedChanged || pinsChanged)) {
        const zoom = focusZoomRef.current ?? Math.max(map.getZoom(), 5);
        map.flyTo([selected.lat, selected.lng], zoom, { duration: 0.6 });
      }
      if (selectedMarker) {
        selectedMarker.openPopup();
      } else {
        map.closePopup();
      }
    } catch {
      /* invalid bounds or map already torn down */
    }

    prevPinsSigRef.current = signature;
    prevSelectedRef.current = selectedId;
  }, [artists, selectedId, mapReady]);

  return (
    <div
      ref={containerRef}
      className="live-map h-full w-full"
      style={{ background: "#0d0d0d", height: "100%", width: "100%" }}
    />
  );
}
