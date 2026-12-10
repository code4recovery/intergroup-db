"use client";

import Script from "next/script";
import { useActionState } from "react";
import { keepValues } from "@/components/keep-values";
import { register } from "./actions";

/** `turnstileSiteKey` is null when Turnstile isn't set up. */
export function RegisterForm({ turnstileSiteKey }: { turnstileSiteKey: string | null }) {
  const [state, action, pending] = useActionState(register, undefined);
  if (state?.ok) return <p className="text-sm text-stone-700">{state.ok}</p>;
  const fields = state?.fields ?? {};
  return (
    <form action={action} onSubmit={keepValues(action)} className="space-y-3">
      {turnstileSiteKey && <Script src="https://challenges.cloudflare.com/turnstile/v0/api.js" async defer />}
      {/* Honeypot: hidden from people, filled in by bots. */}
      <input type="text" name="company" tabIndex={-1} autoComplete="off" className="hidden" aria-hidden />
      <div>
        <label className="label" htmlFor="name">
          Name
        </label>
        <input id="name" name="name" required autoComplete="name" className="input" autoFocus />
        {fields.name && <p className="error">{fields.name}</p>}
      </div>
      <div>
        <label className="label" htmlFor="email">
          Email address
        </label>
        <input id="email" name="email" type="email" required autoComplete="email" className="input" />
        {fields.email && <p className="error">{fields.email}</p>}
      </div>
      {turnstileSiteKey && (
        // The widget draws its own 1px border inside a 65px-tall frame we can't style. This box is
        // exactly that tall and clips the outer pixel on every side, then draws the inputs' border instead.
        <div className="mt-4 h-[65px] overflow-hidden rounded-md border border-stone-300">
          <div className="cf-turnstile -m-px" data-sitekey={turnstileSiteKey} data-size="flexible" />
        </div>
      )}
      {state?.error && !state.fields && <p className="error">{state.error}</p>}
      <button className="btn btn-primary mt-1 w-full" disabled={pending}>
        {pending ? "Creating account…" : "Create account"}
      </button>
    </form>
  );
}
