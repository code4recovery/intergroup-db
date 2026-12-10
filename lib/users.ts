import "server-only";
import { and, eq, ne, or } from "drizzle-orm";
import { db, schema } from "./db";
import { logChange } from "./history";
import { nowSql } from "./format";

/**
 * Whether someone has done anything the history keeps: a change to anything but their own user
 * record (people who signed themselves up, when that was possible, logged one under their own id),
 * or a reviewed request.
 */
export function hasHistory(id: number) {
  const change = db
    .select({ id: schema.changes.id })
    .from(schema.changes)
    .where(
      and(
        eq(schema.changes.userId, id),
        or(ne(schema.changes.entityType, "user"), ne(schema.changes.entityId, id)),
      ),
    )
    .get();
  const review = db.select({ id: schema.requests.id }).from(schema.requests).where(eq(schema.requests.reviewedBy, id)).get();
  return Boolean(change || review);
}

/**
 * Deletes a user. Someone with history is soft deleted, so the history can still say who did what;
 * anyone else is removed for good. Either way their sessions and sign-in links go, and the
 * deletion is logged. Returns which it was, or null if there was no one to delete.
 */
export function deleteUser(id: number, adminId: number): "hard" | "soft" | null {
  const user = db.select().from(schema.users).where(eq(schema.users.id, id)).get();
  if (!user || user.deletedAt) return null;
  db.delete(schema.sessions).where(eq(schema.sessions.userId, id)).run();
  db.delete(schema.loginTokens).where(eq(schema.loginTokens.userId, id)).run();

  if (hasHistory(id)) {
    const now = nowSql();
    db.update(schema.users).set({ deletedAt: now, updatedAt: now }).where(eq(schema.users.id, id)).run();
    logChange({ userId: adminId, entityType: "user", entityId: id, action: "delete", diff: { deletedAt: [null, now] } });
    return "soft";
  }

  // Their own sign-up is the only entry under their id: keep it, without the link to the deleted row.
  db.update(schema.changes).set({ userId: null }).where(eq(schema.changes.userId, id)).run();
  db.delete(schema.users).where(eq(schema.users.id, id)).run();
  logChange({
    userId: adminId,
    entityType: "user",
    entityId: id,
    action: "delete",
    diff: { email: [user.email, null], ...(user.name ? { name: [user.name, null] } : {}), role: [user.role, null] },
  });
  return "hard";
}
