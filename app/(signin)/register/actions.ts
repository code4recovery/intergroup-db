"use server";

import { headers } from "next/headers";
import { registerUser, registrationEnabled } from "@/lib/auth";
import { clean, cleanEmail } from "@/lib/normalize";
import { verifyTurnstile } from "@/lib/turnstile";
import type { FormState } from "@/components/form-state";

export async function register(_prev: FormState, form: FormData): Promise<FormState> {
  if (!registrationEnabled()) return { error: "Registration is turned off." };
  const done = { ok: "Thanks! Check your email for a link to sign in." };
  // Honeypot: real people never see this field.
  if (clean(form.get("company"))) return done;
  const ip = (await headers()).get("fly-client-ip") ?? (await headers()).get("x-forwarded-for");
  if (!(await verifyTurnstile(clean(form.get("cf-turnstile-response")), ip))) {
    return { error: "Please complete the spam check and try again." };
  }

  const name = clean(form.get("name"));
  const email = cleanEmail(form.get("email"));
  const fields: Record<string, string> = {};
  if (!name) fields.name = "Enter your name.";
  if (!email || !/^\S+@\S+\.\S+$/.test(email)) fields.email = "Enter a valid email address.";
  if (Object.keys(fields).length) return { error: "Please fix the highlighted fields.", fields };

  await registerUser(email!, name!);
  return done;
}
