"use client";

import { useSearchParams } from "next/navigation";

export function ExpiredNotice() {
  if (!useSearchParams().get("expired")) return null;
  return (
    <p className="alert alert-warning">
      That sign-in link has expired or was already used. Enter your email to get a new one.
    </p>
  );
}
