import type { ReactNode } from "react";
import { DatabaseIcon } from "@/components/database-icon";

/** The card used by the sign-in and registration pages: icon, app name, then the page's form. */
export function SignInCard({ children, footer }: { children: ReactNode; footer?: ReactNode }) {
  return (
    <main className="mx-auto mt-24 w-full max-w-sm space-y-4 px-4">
      <div className="card space-y-4">
        <div className="space-y-3">
          <DatabaseIcon className="size-8 text-stone-900" />
          <div>
            <h1 className="text-xl">Meeting Database</h1>
            <p className="text-sm text-stone-600">Santa Clara County Intergroup Central Office</p>
          </div>
        </div>
        {children}
      </div>
      {footer && <p className="text-center text-sm text-stone-600">{footer}</p>}
    </main>
  );
}
