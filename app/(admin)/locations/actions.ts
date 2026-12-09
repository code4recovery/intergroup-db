"use server";

import { redirect } from "next/navigation";
import { requireUser } from "@/lib/auth";
import { findLocationByAddress, saveLocation, ValidationError } from "@/lib/data";
import { geocode, geocodingEnabled } from "@/lib/geocode";
import type { FormState } from "@/components/form-state";

export type GeocodeResponse = {
  error?: string;
  result?: { formattedAddress: string; latitude: number; longitude: number; city?: string };
  existing?: { id: number; label: string };
};

export async function geocodeAction(address: string): Promise<GeocodeResponse> {
  await requireUser();
  if (!address.trim()) return { error: "Type an address first." };
  const known = findLocationByAddress(address);
  if (known) return { existing: { id: known.id, label: known.name ?? known.formattedAddress } };
  if (!geocodingEnabled()) return { error: "Address lookup isn't set up (GOOGLE_MAPS_API_KEY). Enter the address and coordinates by hand." };
  const result = await geocode(address);
  if (!result) return { error: "Couldn't find that address. Check it and try again." };
  const existing = findLocationByAddress(result.formattedAddress);
  if (existing) return { result, existing: { id: existing.id, label: existing.name ?? existing.formattedAddress } };
  return { result };
}

export async function saveLocationAction(id: number | null, _prev: FormState, form: FormData): Promise<FormState> {
  const user = await requireUser();
  let locationId: number;
  try {
    locationId = await saveLocation(id, form, user.id);
  } catch (e) {
    if (e instanceof ValidationError) return { error: "Please fix the highlighted fields.", fields: e.fields };
    throw e;
  }
  redirect(`/locations/${locationId}`);
}
