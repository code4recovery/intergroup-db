"use client";

import { useActionState } from "react";
import { Field } from "./field";
import type { FormState } from "./form-state";
import type { AreaSuggestion } from "@/lib/area";
import { ServiceNumberField } from "./service-number-field";

export function GroupForm({
  action,
  defaults = {},
  areaMatch = null,
}: {
  action: (prev: FormState, form: FormData) => Promise<FormState>;
  /** The Area group for the saved service number, shown under the field. */
  areaMatch?: AreaSuggestion | null;
  defaults?: { name?: string; notes?: string | null; intergroupId?: string | null; areaId?: string | null };
}) {
  const [state, formAction, pending] = useActionState(action, undefined);
  const errors = state?.fields ?? {};
  return (
    <form action={formAction} className="card space-y-4">
      {state?.error && <p className="rounded-md bg-red-50 p-3 text-sm text-red-800">{state.error}</p>}
      <Field label="Group name" name="name" error={errors.name}>
        <input id="name" name="name" className="input" defaultValue={defaults.name ?? ""} required />
      </Field>
      <div className="grid gap-4 md:grid-cols-2">
        <Field label="Intergroup ID" name="intergroupId">
          <input id="intergroupId" name="intergroupId" className="input" defaultValue={defaults.intergroupId ?? ""} />
        </Field>
        <ServiceNumberField defaultValue={defaults.areaId ?? ""} defaultMatch={areaMatch} error={errors.areaId} />
      </div>
      <Field label="Group notes" name="notes" hint="Public: shown with each of the group's meetings.">
        <textarea id="notes" name="notes" className="input" rows={2} defaultValue={defaults.notes ?? ""} />
      </Field>
      <button className="btn btn-primary" disabled={pending}>
        {pending ? "Saving…" : "Save group"}
      </button>
    </form>
  );
}
