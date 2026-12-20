"use client";

import { useEffect } from "react";
import { MapContainer, Marker, TileLayer, useMap } from "react-leaflet";
import L from "leaflet";
import "leaflet/dist/leaflet.css";
import type { MapArtist } from "@/lib/types";

const pinIcon = L.divIcon({
  className: "amber-pin",
  html: '<span class="pin-glow"></span><span class="pin-core"></span>',
  iconSize: [28, 28],
  iconAnchor: [14, 14],
});

const activeIcon = L.divIcon({
  className: "amber-pin is-active",
  html: '<span class="pin-glow"></span><span class="pin-core"></span>',
  iconSize: [28, 28],
  iconAnchor: [14, 14],
});

/** Public CARTO Dark Matter raster tiles (HTTPS). Do not append `?key=` — that 403s. */
const CARTO_DARK_TILES = "https://{s}.basemaps.cartocdn.com/dark_all/{z}/{x}/{y}{r}.png";

function cartoDarkTileUrl() {
  const key = process.env.NEXT_PUBLIC_CARTO_API_KEY?.trim();
  // Public basemap CDN works without auth. If a key is configured, use `api_key`
  // (CARTO’s param). The old `?key=` query returns 403 and leaves a black map.
  return key ? `${CARTO_DARK_TILES}?api_key=${encodeURIComponent(key)}` : CARTO_DARK_TILES;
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
    if (!artist) return;
    const zoom = focusZoom ?? Math.max(map.getZoom(), 5);
    map.flyTo([artist.lat, artist.lng], zoom, { duration: 0.6 });
  }, [artist, focusZoom, map]);
  return null;
}

/** Fixes blank/black tiles when the map mounts in a hidden or flex-sized container. */
function InvalidateOnMount() {
  const map = useMap();
  useEffect(() => {
    const run = () => map.invalidateSize({ pan: false });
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
  const selected = artists.find((artist) => artist.id === selectedId) ?? null;
  const initial = selected ?? artists[0] ?? null;

  return (
    <MapContainer
      center={initial ? [initial.lat, initial.lng] : [39.5, -96]}
      zoom={focusZoom ?? 4}
      scrollWheelZoom
      className="live-map h-full w-full"
      style={{ background: "#0a0a0c", height: "100%", width: "100%" }}
    >
      <TileLayer
        attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> &copy; <a href="https://carto.com/attributions">CARTO</a>'
        url={cartoDarkTileUrl()}
        subdomains="abcd"
        maxZoom={20}
        errorTileUrl="data:image/gif;base64,R0lGODlhAQABAIAAAAAAAP///yH5BAEAAAAALAAAAAABAAEAAAIBRAA7"
      />
      <InvalidateOnMount />
      <FlyTo artist={selected} focusZoom={focusZoom} />
      {artists.map((artist) => (
        <Marker
          key={artist.id}
          position={[artist.lat, artist.lng]}
          icon={artist.id === selectedId ? activeIcon : pinIcon}
          eventHandlers={{ click: () => onSelect(artist.id) }}
          title={artist.name}
        />
      ))}
    </MapContainer>
  );
}
