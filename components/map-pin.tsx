"use client";

import "leaflet/dist/leaflet.css";
import type { Circle, Map as LeafletMap, Marker } from "leaflet";
import { useEffect, useRef } from "react";
import { MAX_PIN_DISTANCE, clampToRadius } from "@/lib/distance";

type Point = { latitude: number; longitude: number };

// A map pin drawn in SVG, so no marker images need serving.
const PIN_SVG = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 32" width="28" height="37">
  <path d="M12 1C6 1 1.5 5.4 1.5 11.2 1.5 19 12 31 12 31s10.5-12 10.5-19.8C22.5 5.4 18 1 12 1z" fill="#dc2626" stroke="#7f1d1d" stroke-width="1.5"/>
  <circle cx="12" cy="11" r="4" fill="#fff"/>
</svg>`;

/**
 * An OpenStreetMap map with the location's pin. With `onMove`, the pin can be dragged, but no
 * further than MAX_PIN_DISTANCE from `center` (where the address puts it), shown as a circle.
 */
export function MapPin({ pin, center, onMove }: { pin: Point; center: Point; onMove?: (point: Point) => void }) {
  const el = useRef<HTMLDivElement>(null);
  const map = useRef<{ map: LeafletMap; marker: Marker; circle: Circle } | null>(null);
  const centerRef = useRef(center);
  const onMoveRef = useRef(onMove);
  useEffect(() => {
    centerRef.current = center;
    onMoveRef.current = onMove;
  });

  // Create the map once. Leaflet needs `window`, so it's loaded here rather than imported at the top.
  useEffect(() => {
    let cancelled = false;
    import("leaflet").then((L) => {
      if (cancelled || !el.current || map.current) return;
      const start: [number, number] = [pin.latitude, pin.longitude];
      const m = L.map(el.current, { scrollWheelZoom: false }).setView(start, 17); // the whole 100 m circle fits at this zoom
      L.tileLayer("https://tile.openstreetmap.org/{z}/{x}/{y}.png", {
        maxZoom: 19,
        attribution: '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors',
      }).addTo(m);
      const circle = L.circle([centerRef.current.latitude, centerRef.current.longitude], {
        radius: MAX_PIN_DISTANCE,
        color: "#dc2626",
        weight: 2,
        dashArray: "6 6",
        fillOpacity: 0.08,
        interactive: false,
      }).addTo(m);
      const marker = L.marker(start, {
        draggable: Boolean(onMoveRef.current),
        autoPan: true,
        icon: L.divIcon({ html: PIN_SVG, className: "", iconSize: [28, 37], iconAnchor: [14, 36] }),
        keyboard: false,
      }).addTo(m);
      // Stop the pin at the edge of the circle while dragging.
      marker.on("drag", () => {
        const p = marker.getLatLng();
        const kept = clampToRadius(centerRef.current, { latitude: p.lat, longitude: p.lng });
        if (kept.latitude !== p.lat || kept.longitude !== p.lng) marker.setLatLng([kept.latitude, kept.longitude]);
      });
      marker.on("dragend", () => {
        const p = marker.getLatLng();
        const round = (n: number) => Math.round(n * 1e6) / 1e6;
        onMoveRef.current?.({ latitude: round(p.lat), longitude: round(p.lng) });
      });
      map.current = { map: m, marker, circle };
    });
    return () => {
      cancelled = true;
      map.current?.map.remove();
      map.current = null;
    };
    // The map is created once; the effects below follow later changes.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Follow coordinates typed by hand, or a new lookup.
  useEffect(() => {
    const current = map.current;
    if (!current) return;
    const p = current.marker.getLatLng();
    if (p.lat !== pin.latitude || p.lng !== pin.longitude) {
      current.marker.setLatLng([pin.latitude, pin.longitude]);
      current.map.panTo([pin.latitude, pin.longitude]);
    }
  }, [pin.latitude, pin.longitude]);

  useEffect(() => {
    map.current?.circle.setLatLng([center.latitude, center.longitude]);
  }, [center.latitude, center.longitude]);

  return <div ref={el} className="z-0 h-72 w-full rounded-md border border-stone-200" />;
}
