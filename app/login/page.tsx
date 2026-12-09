import type { Metadata } from "next";
import { Suspense } from "react";
import { ExpiredNotice } from "./expired-notice";
import { LoginForm } from "./login-form";

export const metadata: Metadata = { title: "Sign in" };

export default function LoginPage() {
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
