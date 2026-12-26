import type { Metadata } from "next";
import { requireEditor } from "@/lib/auth";
import { listRegions } from "@/lib/regions";
import { LocationForm } from "@/components/location-form";
import { saveLocationAction } from "../actions";

// Admin pages read the session and live data on every request.
export const instant = false;

export const metadata: Metadata = { title: "Add location" };

export default async function NewLocationPage() {
  await requireEditor();
  return (
    <div className="max-w-2xl space-y-4">
      <h1>Add location</h1>
      <LocationForm action={saveLocationAction.bind(null, null)} regions={listRegions()} />
    </div>
  );
}
