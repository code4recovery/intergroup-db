"use client";

import { useActionState } from "react";
import { keepValues } from "@/components/keep-values";
import type { FormState } from "./form-state";
import { LocationFields, type LocationDefaults, type RegionOption } from "./location-fields";

export function LocationForm({
  action,
  defaults,
  regions,
}: {
  action: (prev: FormState, form: FormData) => Promise<FormState>;
  defaults?: LocationDefaults;
  regions: RegionOption[];
}) {
  const [state, formAction, pending] = useActionState(action, undefined);
  return (
    <form action={formAction} onSubmit={keepValues(formAction)} className="card space-y-4">
      {state?.error && <p className="alert alert-error">{state.error}</p>}
      <LocationFields defaults={defaults} regions={regions} errors={state?.fields} />
      <button className="btn btn-primary" disabled={pending}>
        {pending ? "Saving…" : "Save location"}
      </button>
    </form>
  );
}
