"use client";

import { useActionState } from "react";
import { keepValues } from "@/components/keep-values";
import { requestLink } from "./actions";

export function LoginForm() {
  const [state, action, pending] = useActionState(requestLink, undefined);
  if (state?.ok) return <p className="text-sm text-stone-700">{state.ok}</p>;
  return (
    <form action={action} onSubmit={keepValues(action)} className="space-y-3">
      <div>
        <label className="label" htmlFor="email">
          Email address
        </label>
        <input id="email" name="email" type="email" required autoComplete="email" className="input" autoFocus />
        {state?.error && <p className="error">{state.error}</p>}
      </div>
      <button className="btn btn-primary mt-1 w-full" disabled={pending}>
        {pending ? "Sending…" : "Email me a sign-in link"}
      </button>
    </form>
  );
}
