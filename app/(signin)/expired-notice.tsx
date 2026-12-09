"use client";

import { useSearchParams } from "next/navigation";

export function ExpiredNotice() {
  if (!useSearchParams().get("expired")) return null;
  return (
    <p className="rounded-md bg-amber-50 p-2 text-sm text-amber-900">
      That sign-in link has expired or was already used. Enter your email to get a new one.
    </p>
  );
}
