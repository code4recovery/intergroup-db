/**
 * Adds English to every meeting that has no language type, and logs each change in history.
 * Every meeting needs a language (the forms require one), and the import already does this for new
 * data; run this once on a database imported before that rule.
 *
 *   npm run add-english -- --dry-run   # count only
 *   npm run add-english
 */
import { eq } from "drizzle-orm";
import { db, schema } from "../lib/db";
import { publishFeed } from "../lib/feed";
import { diff, logChange } from "../lib/history";
import { hasLanguage, withDefaultLanguage } from "../lib/meeting-types";

const dryRun = process.argv.includes("--dry-run");

async function main() {
  const missing = db
    .select({ id: schema.meetings.id, types: schema.meetings.types })
    .from(schema.meetings)
    .all()
    .filter((m) => !hasLanguage(m.types));

  console.log(`${missing.length} meetings have no language.`);
  if (dryRun || missing.length === 0) return;

  db.transaction((tx) => {
    for (const m of missing) {
      const types = withDefaultLanguage(m.types);
      tx.update(schema.meetings).set({ types }).where(eq(schema.meetings.id, m.id)).run();
      logChange({ userId: null, entityType: "meeting", entityId: m.id, action: "update", diff: diff({ types: m.types }, { types }) });
    }
  });
  console.log(`Added English to ${missing.length} meetings.`);

  const feed = await publishFeed();
  console.log(`Feed written with ${feed.count} meetings${feed.uploaded ? " and uploaded to Tigris" : " (local only)"}.`);
}

main().catch((e) => {
  console.error(e instanceof Error ? e.message : e);
  process.exit(1);
});
