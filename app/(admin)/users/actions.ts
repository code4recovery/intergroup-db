"use server";

import { redirect } from "next/navigation";
import { eq } from "drizzle-orm";
import { requireAdmin } from "@/lib/auth";
import { db, schema } from "@/lib/db";
import { logChange } from "@/lib/history";
import { clean, cleanEmail } from "@/lib/normalize";

export async function addUserAction(form: FormData) {
  const admin = await requireAdmin();
  const email = cleanEmail(form.get("email"));
  if (!email || !/^\S+@\S+\.\S+$/.test(email)) redirect("/users?error=email");
  const role = form.get("role") === "admin" ? "admin" : "editor";
  const existing = db.select().from(schema.users).where(eq(schema.users.email, email)).get();
  if (existing) redirect("/users?error=exists");
  const user = db.insert(schema.users).values({ email, name: clean(form.get("name")), role }).returning().get();
  logChange({ userId: admin.id, entityType: "user", entityId: user.id, action: "create", diff: { email: [null, email], role: [null, role] } });
  redirect("/users");
}

export async function setRoleAction(id: number, role: "admin" | "editor") {
  const admin = await requireAdmin();
  if (id === admin.id) redirect("/users?error=self");
  db.update(schema.users).set({ role }).where(eq(schema.users.id, id)).run();
  logChange({ userId: admin.id, entityType: "user", entityId: id, action: "update", diff: { role: [null, role] } });
  redirect("/users");
}

export async function removeUserAction(id: number) {
  const admin = await requireAdmin();
  if (id === admin.id) redirect("/users?error=self");
  db.delete(schema.sessions).where(eq(schema.sessions.userId, id)).run();
  db.delete(schema.loginTokens).where(eq(schema.loginTokens.userId, id)).run();
  // Keep the row (and its history) but make it unable to sign in by renaming the email.
  const user = db.select().from(schema.users).where(eq(schema.users.id, id)).get();
  if (user) {
    db.update(schema.users).set({ email: `removed-${id}-${user.email}`, role: "editor" }).where(eq(schema.users.id, id)).run();
    logChange({ userId: admin.id, entityType: "user", entityId: id, action: "delete", diff: { email: [user.email, null] } });
  }
  redirect("/users");
}
