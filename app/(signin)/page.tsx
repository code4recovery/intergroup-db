import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { Suspense } from "react";
import { getUser } from "@/lib/auth";
import { ExpiredNotice } from "./expired-notice";
import { LoginForm } from "./login-form";
import { SignInCard } from "./sign-in-card";

export const metadata: Metadata = { title: "Sign in" };

// Reads the session on every request, to send signed-in people on to their meetings.
export const instant = false;

/** The home page is the sign-in form; signed-in users go straight to Meetings. */
export default async function SignInPage() {
  if (await getUser()) redirect("/meetings");
  return (
    <SignInCard>
      <Suspense>
        <ExpiredNotice />
      </Suspense>
      <LoginForm />
    </SignInCard>
  );
}
