"use server";

import { sendLoginLink } from "@/lib/auth";
import type { FormState } from "@/components/form-state";

export async function requestLink(_prev: FormState, form: FormData): Promise<FormState> {
  const email = String(form.get("email") ?? "").trim();
  if (!/^\S+@\S+\.\S+$/.test(email)) return { error: "Enter a valid email address." };
  await sendLoginLink(email);
  return { ok: `If ${email} has an account, a sign-in link is on its way. Check your email.` };
}
