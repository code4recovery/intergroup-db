import type { Metadata } from "next";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { getUser, registrationEnabled } from "@/lib/auth";
import { SignInCard } from "../sign-in-card";
import { turnstileSiteKey } from "@/lib/turnstile";
import { RegisterForm } from "./register-form";

export const metadata: Metadata = { title: "Create an account" };

// Reads the session and the ALLOW_REGISTRATION setting on every request.
export const instant = false;

/** Self-service sign-up, only when ALLOW_REGISTRATION=true. */
export default async function RegisterPage() {
  if (!registrationEnabled()) notFound();
  if (await getUser()) redirect("/meetings");
  return (
    <SignInCard
      footer={
        <>
          Already have an account?{" "}
          <Link className="link" href="/">
            Sign in
          </Link>
        </>
      }
    >
      <RegisterForm turnstileSiteKey={turnstileSiteKey()} />
    </SignInCard>
  );
}
