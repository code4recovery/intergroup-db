import { PutObjectCommand, S3Client } from "@aws-sdk/client-s3";
import fs from "node:fs/promises";
import path from "node:path";

// Tigris is S3-compatible. `fly storage create` sets these variables on the app.
const bucket = process.env.BUCKET_NAME;
const configured = Boolean(bucket && process.env.AWS_ACCESS_KEY_ID && process.env.AWS_SECRET_ACCESS_KEY);

let client: S3Client | null = null;
function s3() {
  client ??= new S3Client({
    region: process.env.AWS_REGION ?? "auto",
    endpoint: process.env.AWS_ENDPOINT_URL_S3 ?? "https://fly.storage.tigris.dev",
  });
  return client;
}

export const FEED_KEY = process.env.FEED_KEY ?? "meetings.json";
export const LOCAL_FEED_PATH = path.join(process.cwd(), "data", "feed", FEED_KEY);

/** Writes the feed locally, and to Tigris when configured. */
export async function putFeed(body: string) {
  await fs.mkdir(path.dirname(LOCAL_FEED_PATH), { recursive: true });
  await fs.writeFile(LOCAL_FEED_PATH, body);
  if (!configured) return { uploaded: false };
  await s3().send(
    new PutObjectCommand({
      Bucket: bucket,
      Key: FEED_KEY,
      Body: body,
      ContentType: "application/json; charset=utf-8",
      CacheControl: "public, max-age=60",
    }),
  );
  return { uploaded: true };
}
