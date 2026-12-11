"use client";

import { useActionState, useState } from "react";
import { keepValues } from "@/components/keep-values";
import { DAYS } from "@/lib/format";
import { Field } from "./field";
import type { FormState } from "./form-state";
import { TypeCheckboxes } from "./type-checkboxes";
import { AttendanceCheckboxes, type Attendance } from "./attendance-checkboxes";
import { GroupNameField } from "./group-name-field";
import { DEFAULT_DURATION, durationMinutes } from "@/lib/normalize";
import { LocationFields, type LocationDefaults, type RegionOption } from "./location-fields";

export type MeetingDefaults = {
  name?: string | null;
  slug?: string | null;
  day?: number | null;
  time?: string | null;
  endTime?: string | null;
  types?: string[];
  notes?: string | null;
  groupName?: string | null;
  locationId?: number | null;
  approximateAddress?: string | null;
  regionId?: number | null;
  conferenceUrl?: string | null;
  conferenceUrlNotes?: string | null;
  conferencePhone?: string | null;
  conferencePhoneNotes?: string | null;
  website?: string | null;
  email?: string | null;
  venmo?: string | null;
  paypal?: string | null;
  square?: string | null;
  newLocation?: LocationDefaults | null;
};


export function MeetingForm({
  action,
  defaults = {},
  locations,
  groups,
  regions,
  typesInUse,
  submitLabel = "Save meeting",
  groupRequired = false,
}: {
  action: (prev: FormState, form: FormData) => Promise<FormState>;
  defaults?: MeetingDefaults;
  locations: { id: number; label: string }[];
  groups: string[];
  regions: RegionOption[];
  /** Type codes at least one meeting uses; others hide behind "Show all". */
  typesInUse: string[];
  submitLabel?: string;
  /** Approving a request needs a group, which gets the person who sent it as a contact. */
  groupRequired?: boolean;
}) {
  const [state, formAction, pending] = useActionState(action, undefined);
  const errors = state?.fields ?? {};
  const hasOnline = Boolean(defaults.conferenceUrl || defaults.conferencePhone);
  const inPerson = Boolean(defaults.locationId || defaults.newLocation);
  const [attendance, setAttendance] = useState<Attendance>(
    inPerson ? (hasOnline ? "hybrid" : "in_person") : hasOnline || defaults.approximateAddress ? "online" : "in_person",
  );
  const [locationId, setLocationId] = useState(
    defaults.locationId ? String(defaults.locationId) : defaults.newLocation ? "new" : "",
  );

  return (
    <form action={formAction} onSubmit={keepValues(formAction)} className="space-y-6">
      {state?.error && <p className="alert alert-error">{state.error}</p>}

      <section className="card space-y-4">
        <h2>Meeting</h2>
        <div className="grid gap-4 md:grid-cols-2">
          <Field label="Name" name="name" error={errors.name}>
            <input id="name" name="name" className="input" defaultValue={defaults.name ?? ""} required />
          </Field>
          <GroupNameField groups={groups} defaultValue={defaults.groupName ?? ""} required={groupRequired} error={errors.groupName} />
        </div>
        <div className="grid gap-4 md:grid-cols-3">
          <Field label="Day" name="day">
            <select id="day" name="day" className="input" defaultValue={defaults.day ?? ""}>
              {DAYS.map((d, i) => (
                <option key={d} value={i}>
                  {d}
                </option>
              ))}
              <option value="">By appointment</option>
            </select>
          </Field>
          <Field label="Start time" name="time" error={errors.time}>
            <input id="time" name="time" type="time" className="input" defaultValue={defaults.time ?? ""} />
          </Field>
          <Field label="Duration (minutes)" name="duration" error={errors.duration}>
            <input
              id="duration"
              name="duration"
              type="number"
              inputMode="numeric"
              min={1}
              max={1440}
              step={1}
              className="input"
              defaultValue={durationMinutes(defaults.time, defaults.endTime) ?? DEFAULT_DURATION}
            />
          </Field>
        </div>
        <Field label="Notes" name="notes" hint="Public. No last names.">
          <textarea id="notes" name="notes" className="input" rows={3} defaultValue={defaults.notes ?? ""} />
        </Field>
      </section>

      <section className="card space-y-3">
        <h2>Types</h2>
        <TypeCheckboxes defaultChecked={defaults.types ?? []} inUse={typesInUse} error={errors.types} />
      </section>

      <section className="card space-y-4">
        <h2>Where</h2>
        <AttendanceCheckboxes value={attendance} onChange={setAttendance} />

        {attendance !== "online" && (
          <div className="space-y-3">
            <Field label="Location" name="locationId" error={errors.locationId}>
              <select id="locationId" name="locationId" className="input" value={locationId} onChange={(e) => setLocationId(e.target.value)}>
                <option value="">Choose a saved location…</option>
                <option value="new">+ New location</option>
                {locations.map((l) => (
                  <option key={l.id} value={l.id}>
                    {l.label}
                  </option>
                ))}
              </select>
            </Field>
            {locationId === "new" && (
              <LocationFields
                prefix="loc_"
                regions={regions}
                defaults={defaults.newLocation ?? {}}
                errors={errors}
                onUseExisting={(id) => setLocationId(String(id))}
              />
            )}
          </div>
        )}

        {attendance === "online" && (
          <div className="grid gap-4 md:grid-cols-2">
            <Field
              label="Based in (city)"
              name="approximateAddress"
              error={errors.approximateAddress}
              hint="Not a street address: the Meeting Guide app uses this to show online meetings near people."
            >
              <input id="approximateAddress" name="approximateAddress" className="input" placeholder="San Jose, CA, USA" defaultValue={defaults.approximateAddress ?? ""} />
            </Field>
            <Field label="Region" name="regionId" error={errors.regionId}>
              <select id="regionId" name="regionId" className="input" defaultValue={defaults.regionId ?? ""}>
                <option value="">—</option>
                {regions.map((r) => (
                  <option key={r.id} value={r.id}>
                    {r.label}
                  </option>
                ))}
              </select>
            </Field>
          </div>
        )}

        {attendance !== "in_person" && (
          <div className="grid gap-4 md:grid-cols-2">
            <Field label="Meeting link" name="conferenceUrl" error={errors.conferenceUrl}>
              <input id="conferenceUrl" name="conferenceUrl" className="input" placeholder="https://zoom.us/j/…" defaultValue={defaults.conferenceUrl ?? ""} />
            </Field>
            <Field label="Link notes" name="conferenceUrlNotes" hint="e.g. Meeting ID and password">
              <input id="conferenceUrlNotes" name="conferenceUrlNotes" className="input" defaultValue={defaults.conferenceUrlNotes ?? ""} />
            </Field>
            <Field label="Dial-in phone" name="conferencePhone" hint="e.g. +16699009128,,6186242512#">
              <input id="conferencePhone" name="conferencePhone" className="input" defaultValue={defaults.conferencePhone ?? ""} />
            </Field>
            <Field label="Phone notes" name="conferencePhoneNotes">
              <input id="conferencePhoneNotes" name="conferencePhoneNotes" className="input" defaultValue={defaults.conferencePhoneNotes ?? ""} />
            </Field>
          </div>
        )}
      </section>

      <section className="card space-y-4">
        <h2>Public contact &amp; 7th Tradition</h2>
        <p className="text-sm text-stone-600">Published with the meeting. Use group addresses, not personal names.</p>
        <div className="grid gap-4 md:grid-cols-2">
          <Field label="Website" name="website" error={errors.website}>
            <input id="website" name="website" className="input" placeholder="https://" defaultValue={defaults.website ?? ""} />
          </Field>
          <Field label="Email" name="email">
            <input id="email" name="email" type="email" className="input" defaultValue={defaults.email ?? ""} />
          </Field>
          <Field label="Venmo" name="venmo" error={errors.venmo}>
            <input id="venmo" name="venmo" className="input" placeholder="@handle" defaultValue={defaults.venmo ?? ""} />
          </Field>
          <Field label="PayPal" name="paypal" error={errors.paypal} hint="The name in your paypal.me link">
            <input id="paypal" name="paypal" className="input" placeholder="Group-Name" defaultValue={defaults.paypal ?? ""} />
          </Field>
          <Field label="Square" name="square" error={errors.square} hint="Cash App $cashtag">
            <input id="square" name="square" className="input" placeholder="$cashtag" defaultValue={defaults.square ?? ""} />
          </Field>
        </div>
      </section>

      <div className="flex gap-3">
        <button className="btn btn-primary" disabled={pending}>
          {pending ? "Saving…" : submitLabel}
        </button>
      </div>
    </form>
  );
}
