import { NextResponse, type NextRequest } from "next/server";

// Optimistic check only: pages and actions verify the session themselves.
export function proxy(request: NextRequest) {
  if (!request.cookies.has("session")) {
    return NextResponse.redirect(new URL("/login", request.url));
  }
}

export const config = {
  matcher: ["/((?!login|auth|submit|meetings\\.json|_next|favicon\\.ico|.*\\.(?:svg|png|ico|txt)$).*)"],
};
