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

function FlyTo({ artist }: { artist: MapArtist | null }) {
  const map = useMap();
  useEffect(() => {
    if (!artist) return;
    map.flyTo([artist.lat, artist.lng], Math.max(map.getZoom(), 5), { duration: 0.6 });
  }, [artist, map]);
  return null;
}

const CARTO_DARK_TILES = "https://{s}.basemaps.cartocdn.com/dark_all/{z}/{x}/{y}{r}.png";

function cartoDarkTileUrl() {
  const key = process.env.NEXT_PUBLIC_CARTO_API_KEY?.trim();
  return key ? `${CARTO_DARK_TILES}?key=${encodeURIComponent(key)}` : CARTO_DARK_TILES;
}

export default function LiveMap({
  artists,
  selectedId,
  onSelect,
}: {
  artists: MapArtist[];
  selectedId: string | null;
  onSelect: (id: string) => void;
}) {
  const selected = artists.find((artist) => artist.id === selectedId) ?? null;

  return (
    <MapContainer
      center={[39.5, -96]}
      zoom={4}
      scrollWheelZoom
      className="h-full w-full"
      style={{ background: "#0A0A0A", height: "100%", width: "100%" }}
    >
      <TileLayer
        attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> &copy; <a href="https://carto.com/attributions">CARTO</a>'
        url={cartoDarkTileUrl()}
        subdomains="abcd"
      />
      <FlyTo artist={selected} />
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
