"use client";

import Script from "next/script";
import { useActionState, useMemo, useState, useTransition } from "react";
import { keepValues } from "@/components/keep-values";
import type { RequestData } from "@/lib/db/schema";
import { DAYS } from "@/lib/format";
import { TypeCheckboxes } from "@/components/type-checkboxes";
import { DEFAULT_LANGUAGE } from "@/lib/meeting-types";
import { DEFAULT_DURATION, durationMinutes } from "@/lib/normalize";
import { Field } from "@/components/field";
import { AttendanceCheckboxes } from "@/components/attendance-checkboxes";
import { lookupAddress, lookupMeeting, submitRequest } from "./actions";

type Kind = "new" | "change" | "close";

export function SubmitForm({
  meetings,
  typesInUse,
  initialSlug,
  initialData,
  turnstileSiteKey,
}: {
  meetings: { slug: string; label: string }[];
  typesInUse: string[];
  initialSlug?: string;
  initialData?: RequestData | null;
  /** Null when Turnstile isn't set up. */
  turnstileSiteKey: string | null;
}) {
  const [state, action, pending] = useActionState(submitRequest, undefined);
  const [kind, setKind] = useState<Kind>(initialSlug ? "change" : "new");
  const [slug, setSlug] = useState(initialSlug ?? "");
  const [search, setSearch] = useState("");
  const [data, setData] = useState<RequestData>(initialData ?? { attendance: "in_person", day: 1, types: [DEFAULT_LANGUAGE] });
  const [version, setVersion] = useState(0);
  const [attendance, setAttendance] = useState(initialData?.attendance ?? "in_person");
  const [loading, startLoading] = useTransition();
  const errors = state?.fields ?? {};

  const matches = useMemo(() => {
    const q = search.toLowerCase();
    return q.length < 2 ? [] : meetings.filter((m) => m.label.toLowerCase().includes(q)).slice(0, 20);
  }, [search, meetings]);

  const choose = (value: string) => {
    setSlug(value);
    setSearch("");
    startLoading(async () => {
      const found = await lookupMeeting(value);
      if (found) {
        setData(found);
        setAttendance(found.attendance ?? "in_person");
        setVersion((v) => v + 1);
      }
    });
  };

  if (state?.done) {
    return (
      <div className="card">
        <h2>Thank you</h2>
        <p className="mt-2 text-sm text-stone-700">The Central Office will review your request and update the meeting list.</p>
      </div>
    );
  }

  const chosen = meetings.find((m) => m.slug === slug);

  return (
    <form action={action} onSubmit={keepValues(action)} className="space-y-6">
      {turnstileSiteKey && <Script src="https://challenges.cloudflare.com/turnstile/v0/api.js" async defer />}
      {state?.error && <p className="alert alert-error">{state.error}</p>}
      <input type="text" name="company" tabIndex={-1} autoComplete="off" className="hidden" aria-hidden />

      <section className="card space-y-3">
        <h2>What would you like to do?</h2>
        <div className="flex flex-wrap gap-4">
          {(
            [
              ["new", "Add a new meeting"],
              ["change", "Update a meeting"],
              ["close", "Report a meeting that has closed"],
            ] as const
          ).map(([value, label]) => (
            <label key={value} className="flex items-center gap-2 text-sm">
              <input type="radio" name="kind" value={value} checked={kind === value} onChange={() => setKind(value)} />
              {label}
            </label>
          ))}
        </div>
        {kind !== "new" && (
          <Field label="Which meeting?" name="meetingSearch" error={errors.meeting}>
            <input type="hidden" name="meeting" value={slug} />
            {chosen ? (
              <div className="flex items-center gap-3 text-sm">
                <strong>{chosen.label}</strong>
                <button type="button" className="link cursor-pointer" onClick={() => setSlug("")}>
                  Change
                </button>
                {loading && <span className="text-stone-500">Loading…</span>}
              </div>
            ) : (
              <>
                <input id="meetingSearch" className="input" placeholder="Start typing the meeting name" value={search} onChange={(e) => setSearch(e.target.value)} />
                {matches.length > 0 && (
                  <ul className="mt-1 max-h-64 overflow-auto rounded-md border border-stone-200 bg-surface text-sm">
                    {matches.map((m) => (
                      <li key={m.slug}>
                        <button type="button" className="w-full px-3 py-1.5 text-left hover:bg-stone-100 cursor-pointer" onClick={() => choose(m.slug)}>
                          {m.label}
                        </button>
                      </li>
                    ))}
                  </ul>
                )}
              </>
            )}
          </Field>
        )}
      </section>

      {kind !== "close" && (kind === "new" || slug) && (
        <div key={version} className="space-y-6">
          <section className="card space-y-4">
            <h2>Meeting details</h2>
            {kind === "change" && <p className="text-sm text-stone-600">Edit anything that has changed.</p>}
            <div className="grid gap-4 md:grid-cols-2">
              <Field label="Meeting name" name="name" error={errors.name}>
                <input id="name" name="name" className="input" defaultValue={data.name ?? ""} />
              </Field>
              <Field label="Group name (if different)" name="groupName">
                <input id="groupName" name="groupName" className="input" defaultValue={data.groupName ?? ""} />
              </Field>
            </div>
            <div className="grid gap-4 md:grid-cols-3">
              <Field label="Day" name="day">
                <select id="day" name="day" className="input" defaultValue={data.day ?? ""}>
                  {DAYS.map((d, i) => (
                    <option key={d} value={i}>
                      {d}
                    </option>
                  ))}
                </select>
              </Field>
              <Field label="Start time" name="time" error={errors.time}>
                <input id="time" name="time" type="time" className="input" defaultValue={data.time ?? ""} />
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
                  defaultValue={durationMinutes(data.time, data.endTime) ?? DEFAULT_DURATION}
                />
              </Field>
            </div>
            <div className="space-y-3">
              <p className="label">Meeting types</p>
              <TypeCheckboxes defaultChecked={data.types ?? []} inUse={typesInUse} omitSections={["Status"]} showAllToggle={false} error={errors.types} />
            </div>
            <Field label="Notes" name="notes" hint="Shown publicly. Please don't include last names.">
              <textarea id="notes" name="notes" className="input" rows={3} defaultValue={data.notes ?? ""} />
            </Field>
          </section>

          <section className="card space-y-4">
            <h2>Where</h2>
            <AttendanceCheckboxes value={attendance} onChange={setAttendance} />
            {attendance !== "online" ? (
              <div className="grid gap-4 md:grid-cols-2">
                <Field label="Location name" name="locationName" hint="e.g. the church or club name" error={errors.locationName}>
                  <input id="locationName" name="locationName" className="input" defaultValue={data.locationName ?? ""} required />
                </Field>
                <AddressField defaultValue={data.address ?? ""} serverError={errors.address} />
              </div>
            ) : (
              <Field label="City" name="city" error={errors.city} hint="The city the meeting is based in.">
                <input id="city" name="city" className="input" placeholder="San Jose, CA" defaultValue={data.city ?? ""} />
              </Field>
            )}
            {attendance !== "in_person" && (
              <div className="grid gap-4 md:grid-cols-2">
                <Field label="Meeting link" name="conferenceUrl" error={errors.conferenceUrl}>
                  <input id="conferenceUrl" name="conferenceUrl" className="input" defaultValue={data.conferenceUrl ?? ""} />
                </Field>
                <Field label="Meeting ID / password" name="conferenceUrlNotes">
                  <input id="conferenceUrlNotes" name="conferenceUrlNotes" className="input" defaultValue={data.conferenceUrlNotes ?? ""} />
                </Field>
                <Field label="Dial-in phone" name="conferencePhone">
                  <input id="conferencePhone" name="conferencePhone" className="input" defaultValue={data.conferencePhone ?? ""} />
                </Field>
                <Field label="Dial-in notes" name="conferencePhoneNotes">
                  <input id="conferencePhoneNotes" name="conferencePhoneNotes" className="input" defaultValue={data.conferencePhoneNotes ?? ""} />
                </Field>
              </div>
            )}
          </section>

          <section className="card space-y-4">
            <h2>Group contact &amp; 7th Tradition (optional, public)</h2>
            <div className="grid gap-4 md:grid-cols-2">
              <Field label="Website" name="website" error={errors.website}>
                <input id="website" name="website" className="input" placeholder="https://" defaultValue={data.website ?? ""} />
              </Field>
              <Field label="Group email" name="email">
                <input id="email" name="email" type="email" className="input" defaultValue={data.email ?? ""} />
              </Field>
              <Field label="Venmo" name="venmo" error={errors.venmo}>
                <input id="venmo" name="venmo" className="input" placeholder="@handle" defaultValue={data.venmo ?? ""} />
              </Field>
              <Field label="PayPal" name="paypal" error={errors.paypal} hint="The name in your paypal.me link">
                <input id="paypal" name="paypal" className="input" placeholder="Group-Name" defaultValue={data.paypal ?? ""} />
              </Field>
            </div>
          </section>
        </div>
      )}

      <section className="card space-y-4">
        <h2>About you</h2>
        <p className="text-sm text-stone-600">Only the Central Office sees this.</p>
        <div className="grid gap-4 md:grid-cols-2">
          <Field label="First name" name="submitterName">
            <input id="submitterName" name="submitterName" className="input" autoComplete="given-name" />
          </Field>
          <Field label="Email" name="submitterEmail" error={errors.submitterEmail}>
            <input id="submitterEmail" name="submitterEmail" type="email" className="input" autoComplete="email" required />
          </Field>
        </div>
        <Field label="Anything else the office should know?" name="message">
          <textarea id="message" name="message" className="input" rows={3} />
        </Field>
        <label className="flex items-center gap-2 text-sm">
          <input type="checkbox" name="sendCopy" defaultChecked /> Email me a copy of this request
        </label>
        {turnstileSiteKey && <div className="cf-turnstile mt-2" data-sitekey={turnstileSiteKey} />}
        <button className="btn btn-primary" disabled={pending}>
          {pending ? "Sending…" : "Send request"}
        </button>
      </section>
    </form>
  );
}

/** Street address, checked against the geocoder when the field loses focus and replaced with its formatted version. */
function AddressField({ defaultValue, serverError }: { defaultValue: string; serverError?: string }) {
  const [address, setAddress] = useState(defaultValue);
  const [checked, setChecked] = useState(defaultValue);
  const [error, setError] = useState<string | null>(null);
  const [checking, startChecking] = useTransition();

  const check = () => {
    if (!address.trim() || address === checked) return;
    setChecked(address);
    startChecking(async () => {
      const result = await lookupAddress(address);
      setError(result.error ?? null);
      if (result.formattedAddress) {
        setAddress(result.formattedAddress);
        setChecked(result.formattedAddress);
      }
    });
  };

  return (
    <Field
      label="Street address"
      name="address"
      error={error ?? (address === checked ? serverError : undefined)}
      hint={checking ? "Checking the address…" : undefined}
    >
      <input
        id="address"
        name="address"
        className="input"
        value={address}
        onChange={(e) => {
          setAddress(e.target.value);
          setError(null);
        }}
        onBlur={check}
      />
    </Field>
  );
}
