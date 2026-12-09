import { NextResponse, type NextRequest } from "next/server";

// Optimistic check only: pages and actions verify the session themselves.
// The home page (sign-in) and /register are public, and check the session themselves.
export function proxy(request: NextRequest) {
  if (request.nextUrl.pathname === "/" || request.nextUrl.pathname === "/register") return;
  if (!request.cookies.has("session")) {
    return NextResponse.redirect(new URL("/", request.url));
  }
}

export const config = {
  matcher: ["/((?!auth|submit|demo|meetings\\.json|_next|favicon\\.ico|.*\\.(?:svg|png|ico|txt)$).*)"],
};
