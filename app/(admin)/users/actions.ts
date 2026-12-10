"use server";

import { redirect } from "next/navigation";
import { eq } from "drizzle-orm";
import { requireAdmin } from "@/lib/auth";
import { db, schema } from "@/lib/db";
import { logChange } from "@/lib/history";
import { nowSql } from "@/lib/format";
import { clean, cleanEmail } from "@/lib/normalize";

export async function addUserAction(form: FormData) {
  const admin = await requireAdmin();
  const email = cleanEmail(form.get("email"));
  if (!email || !/^\S+@\S+\.\S+$/.test(email)) redirect("/users?error=email");
  const role = form.get("role") === "admin" ? "admin" : "editor";
  const existing = db.select().from(schema.users).where(eq(schema.users.email, email)).get();
  if (existing && !existing.deletedAt) redirect("/users?error=exists");
  if (existing) {
    // Adding a deleted user's email again restores them, with the role (and name, if given) from the form.
    const name = clean(form.get("name")) ?? existing.name;
    db.update(schema.users).set({ deletedAt: null, role, name, updatedAt: nowSql() }).where(eq(schema.users.id, existing.id)).run();
    logChange({ userId: admin.id, entityType: "user", entityId: existing.id, action: "restore", diff: { role: [existing.role, role] } });
    redirect("/users");
  }
  const user = db.insert(schema.users).values({ email, name: clean(form.get("name")), role }).returning().get();
  logChange({ userId: admin.id, entityType: "user", entityId: user.id, action: "create", diff: { email: [null, email], role: [null, role] } });
  redirect("/users");
}

export async function setRoleAction(id: number, form: FormData) {
  const admin = await requireAdmin();
  if (id === admin.id) redirect("/users?error=self");
  const role = form.get("role") === "admin" ? "admin" : "editor";
  const user = db.select().from(schema.users).where(eq(schema.users.id, id)).get();
  if (user && !user.deletedAt && user.role !== role) {
    db.update(schema.users).set({ role, updatedAt: nowSql() }).where(eq(schema.users.id, id)).run();
    logChange({ userId: admin.id, entityType: "user", entityId: id, action: "update", diff: { role: [user.role, role] } });
  }
  redirect("/users");
}

/** Soft delete: the row and its history stay, struck through on the Users page, but they can't sign in. */
export async function deleteUserAction(id: number) {
  const admin = await requireAdmin();
  if (id === admin.id) redirect("/users?error=self");
  const user = db.select().from(schema.users).where(eq(schema.users.id, id)).get();
  if (user && !user.deletedAt) {
    db.delete(schema.sessions).where(eq(schema.sessions.userId, id)).run();
    db.delete(schema.loginTokens).where(eq(schema.loginTokens.userId, id)).run();
    const now = nowSql();
    db.update(schema.users).set({ deletedAt: now, updatedAt: now }).where(eq(schema.users.id, id)).run();
    logChange({ userId: admin.id, entityType: "user", entityId: id, action: "delete", diff: { deletedAt: [null, now] } });
  }
  redirect("/users");
}

export async function restoreUserAction(id: number) {
  const admin = await requireAdmin();
  const user = db.select().from(schema.users).where(eq(schema.users.id, id)).get();
  if (user?.deletedAt) {
    // Users deleted before soft delete may carry a removed-<id>- prefix; give back the original email if it's free.
    const email = user.email.replace(/^removed-\d+-/, "");
    if (email !== user.email && db.select().from(schema.users).where(eq(schema.users.email, email)).get()) redirect("/users?error=exists");
    db.update(schema.users).set({ email, deletedAt: null, updatedAt: nowSql() }).where(eq(schema.users.id, id)).run();
    logChange({ userId: admin.id, entityType: "user", entityId: id, action: "restore", diff: { deletedAt: [user.deletedAt, null] } });
  }
  redirect("/users");
}
