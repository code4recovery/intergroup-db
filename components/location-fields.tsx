"use client";

import { useEffect, useState, useTransition } from "react";
import Link from "next/link";
import { geocodeAction, type GeocodeResponse } from "@/app/(admin)/locations/actions";
import { Field } from "./field";
import { MapPin } from "./map-pin";
import { MAX_PIN_DISTANCE, PIN_TOO_FAR, distanceMeters } from "@/lib/distance";

export type RegionOption = { id: number; label: string };
export type LocationDefaults = {
  name?: string | null;
  formattedAddress?: string | null;
  latitude?: number | null;
  longitude?: number | null;
  geocodedLatitude?: number | null;
  geocodedLongitude?: number | null;
  regionId?: number | null;
  notes?: string | null;
};

/** Address, pin and details for a location. Field names are prefixed so they can sit inside the meeting form. */
export function LocationFields({
  prefix = "",
  defaults = {},
  regions,
  errors = {},
  onUseExisting,
}: {
  prefix?: string;
  defaults?: LocationDefaults;
  regions: RegionOption[];
  errors?: Record<string, string>;
  onUseExisting?: (id: number) => void;
}) {
  const [address, setAddress] = useState(defaults.formattedAddress ?? "");
  const [lat, setLat] = useState(defaults.latitude?.toString() ?? "");
  const [lng, setLng] = useState(defaults.longitude?.toString() ?? "");
  // Where the address puts the location: the pin can be dragged up to MAX_PIN_DISTANCE from here.
  const [geocoded, setGeocoded] = useState(() => {
    const latitude = defaults.geocodedLatitude ?? defaults.latitude;
    const longitude = defaults.geocodedLongitude ?? defaults.longitude;
    return latitude != null && longitude != null ? { latitude, longitude } : null;
  });
  const [regionId, setRegionId] = useState(defaults.regionId?.toString() ?? "");
  const [lookup, setLookup] = useState<GeocodeResponse | null>(null);
  const [pending, startTransition] = useTransition();
  // The last address looked up, so leaving the field doesn't look the same address up again.
  const [lookedUp, setLookedUp] = useState(defaults.formattedAddress ?? "");

  const find = () =>
    startTransition(async () => {
      setLookedUp(address);
      const response = await geocodeAction(address);
      setLookup(response);
      if (response.result) {
        setAddress(response.result.formattedAddress);
        setLookedUp(response.result.formattedAddress);
        setLat(String(response.result.latitude));
        setLng(String(response.result.longitude));
        setGeocoded({ latitude: response.result.latitude, longitude: response.result.longitude });
        const city = response.result.city?.toLowerCase();
        if (city && !regionId) {
          const match = regions.find((r) => r.label.toLowerCase() === city);
          if (match) setRegionId(String(match.id));
        }
      }
    });

  // An address with no point yet, as from a public request: look it up when the form opens.
  useEffect(() => {
    if (defaults.formattedAddress && defaults.latitude == null) find();
    // Once, on mount.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const hasPin = lat !== "" && lng !== "" && Number.isFinite(Number(lat)) && Number.isFinite(Number(lng));
  const pin = hasPin ? { latitude: Number(lat), longitude: Number(lng) } : null;
  const center = geocoded ?? pin;
  const tooFar = Boolean(pin && center && distanceMeters(center, pin) > MAX_PIN_DISTANCE + 1);

  return (
    <div className="space-y-3">
      <Field label="Address" name={`${prefix}formattedAddress`} error={errors[`${prefix}formattedAddress`]}>
        <div className="flex gap-2">
          <input
            id={`${prefix}formattedAddress`}
            name={`${prefix}formattedAddress`}
            className="input"
            value={address}
            onChange={(e) => {
              setAddress(e.target.value);
              setLookup(null);
            }}
            onBlur={() => {
              if (address.trim() && address !== lookedUp) find();
            }}
            onKeyDown={(e) => {
              if (e.key === "Enter") {
                e.preventDefault();
                find();
              }
            }}
            placeholder="1122 Fair Ave, San Jose, CA 95122, USA"
            required
          />
          <button type="button" className="btn whitespace-nowrap" onClick={find} disabled={pending}>
            {pending ? "Looking up…" : "Find on map"}
          </button>
        </div>
      </Field>
      {lookup?.error && lookup.error !== errors[`${prefix}formattedAddress`] && <p className="error">{lookup.error}</p>}
      {lookup?.existing && (
        <p className="alert alert-warning">
          This address is already saved as <strong>{lookup.existing.label}</strong>.{" "}
          {onUseExisting ? (
            <button type="button" className="link cursor-pointer" onClick={() => onUseExisting(lookup.existing!.id)}>
              Use that location
            </button>
          ) : (
            <Link className="link" href={`/locations/${lookup.existing.id}`}>
              Open it
            </Link>
          )}
        </p>
      )}
      {pin && center && (
        <div className="space-y-1">
          <MapPin
            pin={pin}
            center={center}
            onMove={(p) => {
              setLat(String(p.latitude));
              setLng(String(p.longitude));
            }}
          />
          <p className="hint">Drag the pin to the entrance if the address puts it in the wrong spot. It can move up to {MAX_PIN_DISTANCE} m.</p>
        </div>
      )}
      <input type="hidden" name={`${prefix}geocodedLatitude`} value={geocoded?.latitude ?? ""} />
      <input type="hidden" name={`${prefix}geocodedLongitude`} value={geocoded?.longitude ?? ""} />
      <div className="grid grid-cols-2 gap-3">
        <Field label="Latitude" name={`${prefix}latitude`} error={errors[`${prefix}latitude`] ?? (tooFar ? PIN_TOO_FAR : undefined)}>
          <input id={`${prefix}latitude`} name={`${prefix}latitude`} className="input" value={lat} onChange={(e) => setLat(e.target.value)} required />
        </Field>
        <Field label="Longitude" name={`${prefix}longitude`}>
          <input id={`${prefix}longitude`} name={`${prefix}longitude`} className="input" value={lng} onChange={(e) => setLng(e.target.value)} required />
        </Field>
      </div>
      <div className="grid grid-cols-2 gap-3">
        <Field label="Location name" name={`${prefix}name`} hint="e.g. Alano Club of San Jose" error={errors[`${prefix}name`]}>
          <input id={`${prefix}name`} name={`${prefix}name`} className="input" defaultValue={defaults.name ?? ""} required />
        </Field>
        <Field label="Region" name={`${prefix}regionId`} error={errors[`${prefix}regionId`]}>
          <select id={`${prefix}regionId`} name={`${prefix}regionId`} className="input" value={regionId} onChange={(e) => setRegionId(e.target.value)} required>
            <option value="">—</option>
            {regions.map((r) => (
              <option key={r.id} value={r.id}>
                {r.label}
              </option>
            ))}
          </select>
        </Field>
      </div>
      <Field label="Location notes" name={`${prefix}notes`} hint="Shared by every meeting here, e.g. parking or which door to use.">
        <textarea id={`${prefix}notes`} name={`${prefix}notes`} className="input" rows={2} defaultValue={defaults.notes ?? ""} />
      </Field>
    </div>
  );
}
