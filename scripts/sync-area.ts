/**
 * Imports groups from the Area Database (Airtable) now, instead of waiting for the daily import
 * the server runs. See lib/area.ts.
 *
 *   npm run sync:area
 */
import { areaConfigured, syncArea } from "../lib/area";

async function main() {
  if (!areaConfigured()) {
    console.log("AIRTABLE_TOKEN and AIRTABLE_BASE_ID are not set; skipping Area sync.");
    return;
  }
  const result = await syncArea();
  console.log(`Imported ${result?.imported} Area groups; linked ${result?.linked} of ours.`);
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
