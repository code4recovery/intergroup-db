import { connection, type NextRequest } from "next/server";
import { redirect } from "next/navigation";
import { getUser, redeemLoginToken } from "@/lib/auth";

// The emailed sign-in link lands here: exchange the token for a session and go to the dashboard.
export async function GET(request: NextRequest) {
  await connection();
  const token = request.nextUrl.searchParams.get("token");
  const ok = token ? await redeemLoginToken(token) : false;
  // A used link is fine if this browser is already signed in (e.g. the link was clicked twice).
  redirect(ok || (await getUser()) ? "/" : "/login?expired=1");
}
