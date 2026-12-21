"use client";

import { useEffect, useMemo, useState } from "react";
import { MapContainer, Marker, TileLayer, useMap } from "react-leaflet";
import L from "leaflet";
import "leaflet/dist/leaflet.css";
import type { MapArtist } from "@/lib/types";

/** Free OpenStreetMap raster tiles — no API key. Dark styling via CSS filter. */
const OSM_TILES = "https://tile.openstreetmap.org/{z}/{x}/{y}.png";
const DEFAULT_CENTER: [number, number] = [39.5, -96];
const DEFAULT_ZOOM = 4;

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

function pinsSignature(artists: MapArtist[]) {
  return artists.map((artist) => `${artist.id}:${artist.lat},${artist.lng}`).join("|");
}

function usePinIcons() {
  return useMemo(
    () => ({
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
    }),
    [],
  );
}

function FlyTo({
  artist,
  focusZoom,
}: {
  artist: MapArtist | null;
  focusZoom?: number;
}) {
  const map = useMap();
  useEffect(() => {
    if (!artist || !hasPlottableCoords(artist)) return;
    try {
      const zoom = focusZoom ?? Math.max(map.getZoom(), 5);
      map.flyTo([artist.lat, artist.lng], zoom, { duration: 0.6 });
    } catch {
      /* map may already be torn down */
    }
  }, [artist, focusZoom, map]);
  return null;
}

/**
 * Reframe the map when the pin set changes.
 * - 0 pins: leave the current view alone (fitBounds on empty bounds throws).
 * - 1 pin: setView (fitBounds needs ≥2 points for a valid box).
 * - 2+ pins: fitBounds when the box is valid.
 */
function FitToPins({ artists }: { artists: MapArtist[] }) {
  const map = useMap();
  const signature = pinsSignature(artists);

  useEffect(() => {
    if (artists.length === 0) return;

    try {
      if (artists.length === 1) {
        const only = artists[0];
        if (!hasPlottableCoords(only)) return;
        map.setView([only.lat, only.lng], Math.max(map.getZoom(), 5), { animate: true });
        return;
      }

      const points = artists
        .filter(hasPlottableCoords)
        .map((artist) => L.latLng(artist.lat, artist.lng));
      if (points.length < 2) {
        if (points.length === 1) {
          map.setView(points[0], Math.max(map.getZoom(), 5), { animate: true });
        }
        return;
      }

      const bounds = L.latLngBounds(points);
      if (!bounds.isValid()) return;
      map.fitBounds(bounds, { padding: [48, 48], maxZoom: 8, animate: true });
    } catch {
      /* invalid bounds or map already torn down */
    }
    // signature captures the pin set; artists is read for coords
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [signature, map]);

  return null;
}

/** Fixes blank/black tiles when the map mounts in a hidden or flex-sized container. */
function InvalidateOnMount() {
  const map = useMap();
  useEffect(() => {
    const run = () => {
      try {
        map.invalidateSize({ pan: false });
      } catch {
        /* map may already be torn down */
      }
    };
    run();
    const t1 = window.setTimeout(run, 100);
    const t2 = window.setTimeout(run, 400);
    window.addEventListener("resize", run);
    const ro =
      typeof ResizeObserver !== "undefined"
        ? new ResizeObserver(() => run())
        : null;
    const el = map.getContainer();
    ro?.observe(el);
    return () => {
      window.clearTimeout(t1);
      window.clearTimeout(t2);
      window.removeEventListener("resize", run);
      ro?.disconnect();
    };
  }, [map]);
  return null;
}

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
  // Client-only gate: avoids Leaflet touching window/document during SSR/hydration.
  // Mount once — do not remount MapContainer when the filter/pin set changes.
  const [mounted, setMounted] = useState(false);
  useEffect(() => {
    setMounted(true);
  }, []);

  const icons = usePinIcons();
  const plottable = useMemo(
    () => (Array.isArray(artists) ? artists.filter(hasPlottableCoords) : []),
    [artists],
  );
  const selected = plottable.find((artist) => artist.id === selectedId) ?? null;
  const initial = selected ?? plottable[0] ?? null;

  if (!mounted) {
    return (
      <div className="grid h-full place-items-center text-sm text-muted" style={{ background: "#0d0d0d" }}>
        Loading map…
      </div>
    );
  }

  return (
    <MapContainer
      center={initial ? [initial.lat, initial.lng] : DEFAULT_CENTER}
      zoom={focusZoom ?? DEFAULT_ZOOM}
      scrollWheelZoom
      className="live-map h-full w-full"
      style={{ background: "#0d0d0d", height: "100%", width: "100%" }}
    >
      <TileLayer
        attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>'
        url={OSM_TILES}
        maxZoom={19}
        className="live-map-tiles"
        errorTileUrl="data:image/gif;base64,R0lGODlhAQABAIAAAAAAAP///yH5BAEAAAAALAAAAAABAAEAAAIBRAA7"
      />
      <InvalidateOnMount />
      <FitToPins artists={plottable} />
      <FlyTo artist={selected} focusZoom={focusZoom} />
      {plottable.map((artist) => (
        <Marker
          key={artist.id}
          position={[artist.lat, artist.lng]}
          icon={artist.id === selectedId ? icons.active : icons.pin}
          eventHandlers={{ click: () => onSelect(artist.id) }}
          title={artist.name}
        />
      ))}
    </MapContainer>
  );
}
