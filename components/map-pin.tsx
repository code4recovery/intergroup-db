"use client";

import { useEffect, useRef } from "react";

/* eslint-disable @typescript-eslint/no-explicit-any */
declare global {
  interface Window {
    google?: any;
    __gmapsReady?: Promise<void>;
  }
}

const KEY = process.env.NEXT_PUBLIC_GOOGLE_MAPS_API_KEY;
const MAP_ID = process.env.NEXT_PUBLIC_GOOGLE_MAPS_MAP_ID ?? "DEMO_MAP_ID";

function loadGoogleMaps() {
  window.__gmapsReady ??= new Promise<void>((resolve, reject) => {
    const callback = "__gmapsInit";
    (window as any)[callback] = () => resolve();
    const script = document.createElement("script");
    script.src = `https://maps.googleapis.com/maps/api/js?key=${KEY}&v=weekly&libraries=marker&loading=async&callback=${callback}`;
    script.async = true;
    script.onerror = reject;
    document.head.appendChild(script);
  });
  return window.__gmapsReady;
}

/** Shows a pin. With a Google Maps key the pin can be dragged to correct it. */
export function MapPin({
  latitude,
  longitude,
  onMove,
}: {
  latitude: number;
  longitude: number;
  onMove?: (lat: number, lng: number) => void;
}) {
  const el = useRef<HTMLDivElement>(null);
  const state = useRef<{ map?: any; marker?: any }>({});
  const onMoveRef = useRef(onMove);
  useEffect(() => {
    onMoveRef.current = onMove;
  });

  useEffect(() => {
    if (!KEY || !el.current) return;
    let cancelled = false;
    loadGoogleMaps().then(() => {
      if (cancelled || !el.current) return;
      const g = window.google;
      const position = { lat: latitude, lng: longitude };
      if (!state.current.map) {
        const map = new g.maps.Map(el.current, { center: position, zoom: 17, mapId: MAP_ID, streetViewControl: false });
        const marker = new g.maps.marker.AdvancedMarkerElement({ map, position, gmpDraggable: Boolean(onMoveRef.current) });
        marker.addListener("dragend", () => {
          const p = marker.position;
          const lat = typeof p.lat === "function" ? p.lat() : p.lat;
          const lng = typeof p.lng === "function" ? p.lng() : p.lng;
          onMoveRef.current?.(Math.round(lat * 1e6) / 1e6, Math.round(lng * 1e6) / 1e6);
        });
        state.current = { map, marker };
      } else {
        state.current.marker.position = position;
        state.current.map.panTo(position);
      }
    });
    return () => {
      cancelled = true;
    };
  }, [latitude, longitude]);

  if (KEY) return <div ref={el} className="h-64 w-full rounded-md border border-stone-200" />;

  const d = 0.004;
  const bbox = [longitude - d, latitude - d, longitude + d, latitude + d].join(",");
  return (
    <div>
      <iframe
        title="Map"
        className="h-64 w-full rounded-md border border-stone-200"
        src={`https://www.openstreetmap.org/export/embed.html?bbox=${bbox}&layer=mapnik&marker=${latitude},${longitude}`}
      />
      <p className="hint">Set NEXT_PUBLIC_GOOGLE_MAPS_API_KEY to drag the pin; for now, adjust the coordinates by hand.</p>
    </div>
  );
}
