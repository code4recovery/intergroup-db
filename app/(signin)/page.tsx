import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { Suspense } from "react";
import { getUser } from "@/lib/auth";
import { ExpiredNotice } from "./expired-notice";
import { LoginForm } from "./login-form";

export const metadata: Metadata = { title: "Sign in" };

// Reads the session on every request, to send signed-in people on to their meetings.
export const instant = false;

/** The home page is the sign-in form; signed-in users go straight to Meetings. */
export default async function SignInPage() {
  if (await getUser()) redirect("/meetings");
  return (
    <main className="mx-auto mt-24 w-full max-w-sm px-4">
      <div className="card space-y-4">
        <div>
          <h1 className="text-xl">Meeting Database</h1>
          <p className="text-sm text-stone-600">Santa Clara County Intergroup Central Office</p>
        </div>
        <Suspense>
          <ExpiredNotice />
        </Suspense>
        <LoginForm />
      </div>
    </main>
  );
}
