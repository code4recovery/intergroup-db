import { connection } from "next/server";
import { buildFeed } from "@/lib/feed";

// A live preview of the feed. The public copy is the file published to Tigris (feed.aasanjose.org/meetings.json).
export async function GET() {
  await connection();
  return Response.json(buildFeed(), {
    headers: { "Access-Control-Allow-Origin": "*", "Cache-Control": "no-store" },
  });
}
