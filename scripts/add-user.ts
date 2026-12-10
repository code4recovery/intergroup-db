/** npm run user:add -- someone@example.org "Their Name" [admin|editor] */
import { eq } from "drizzle-orm";
import { db, schema } from "../lib/db";

const [email, name, role = "admin"] = process.argv.slice(2);
if (!email) {
  console.error('Usage: npm run user:add -- email@example.org "Name" [admin|editor]');
  process.exit(1);
}
const normalized = email.trim().toLowerCase();
const existing = db.select().from(schema.users).where(eq(schema.users.email, normalized)).get();
if (existing) {
  // Also restores a deleted user.
  db.update(schema.users).set({ name: name ?? existing.name, role: role as "admin" | "editor", deletedAt: null }).where(eq(schema.users.id, existing.id)).run();
  console.log(`${existing.deletedAt ? "Restored" : "Updated"} ${normalized} (${role})`);
} else {
  db.insert(schema.users).values({ email: normalized, name: name ?? null, role: role as "admin" | "editor" }).run();
  console.log(`Added ${normalized} (${role})`);
}
