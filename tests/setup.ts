import fs from "node:fs";
import os from "node:os";
import path from "node:path";

// Every test run gets a throwaway database and feed file, and talks to no outside service:
// geocoding is off, and without these keys email prints to the console and the feed stays local.
const dir = fs.mkdtempSync(path.join(os.tmpdir(), "intergroup-db-test-"));
process.env.DATABASE_PATH = path.join(dir, "test.db");
process.env.LOCAL_FEED_PATH = path.join(dir, "meetings.json");
process.env.GEOCODER_URL = "off";
delete process.env.ALLOW_REGISTRATION;
for (const key of [
  "BUCKET_NAME",
  "AWS_ACCESS_KEY_ID",
  "AWS_SECRET_ACCESS_KEY",
  "RESEND_API_KEY",
  "TURNSTILE_SITE_KEY",
  "TURNSTILE_SECRET_KEY",
  "AIRTABLE_TOKEN",
]) {
  delete process.env[key];
}
