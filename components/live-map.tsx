"use client";

import { useEffect, useMemo, useState } from "react";
import { MapContainer, Marker, TileLayer, useMap } from "react-leaflet";
import L from "leaflet";
import "leaflet/dist/leaflet.css";
import type { MapArtist } from "@/lib/types";

/** Free OpenStreetMap raster tiles — no API key. Dark styling via CSS filter. */
const OSM_TILES = "https://tile.openstreetmap.org/{z}/{x}/{y}.png";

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
    const zoom = focusZoom ?? Math.max(map.getZoom(), 5);
    map.flyTo([artist.lat, artist.lng], zoom, { duration: 0.6 });
  }, [artist, focusZoom, map]);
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
      center={initial ? [initial.lat, initial.lng] : [39.5, -96]}
      zoom={focusZoom ?? 4}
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
