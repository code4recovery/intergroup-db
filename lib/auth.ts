import "server-only";
import { createHash, randomBytes } from "node:crypto";
import { cookies } from "next/headers";
import { io } from "next/cache";
import { redirect } from "next/navigation";
import { and, eq, gt, isNull, lt, or } from "drizzle-orm";
import { db, schema } from "./db";
import { emailLinkUrl, sendEmail } from "./email";
import { nowSql } from "./format";
import { logChange } from "./history";

export const SESSION_COOKIE = "session";
const SESSION_DAYS = 30;
const TOKEN_MINUTES = 30;
// After its first use a link keeps working this long, so an email scanner opening it first
// doesn't use it up. It never works past TOKEN_MINUTES from when it was sent.
const REUSE_MINUTES = 15;

const hash = (value: string) => createHash("sha256").update(value).digest("hex");
const sqlTime = (ms: number) => new Date(ms).toISOString().replace("T", " ").slice(0, 19);

export type User = typeof schema.users.$inferSelect;

/** Whether anyone can create an account at /register. Off unless ALLOW_REGISTRATION=true. */
export const registrationEnabled = () => process.env.ALLOW_REGISTRATION === "true";

/**
 * Creates an editor account and emails a sign-in link. An address that already has an account
 * just gets the link (its name is left alone), so the reply never reveals who has an account.
 */
export async function registerUser(email: string, name: string) {
  if (!registrationEnabled()) throw new Error("Registration is turned off.");
  const normalized = email.trim().toLowerCase();
  const existing = db.select().from(schema.users).where(eq(schema.users.email, normalized)).get();
  if (!existing) {
    const user = db.insert(schema.users).values({ email: normalized, name, role: "editor" }).returning().get();
    logChange({ userId: user.id, entityType: "user", entityId: user.id, action: "create", diff: { email: [null, normalized], name: [null, name], role: [null, "editor"] } });
  }
  await sendLoginLink(normalized);
}

/** Emails a sign-in link. Does nothing (silently) for unknown addresses. */
export async function sendLoginLink(email: string) {
  const user = db.select().from(schema.users).where(eq(schema.users.email, email.trim().toLowerCase())).get();
  if (!user || user.deletedAt) return;
  const token = randomBytes(32).toString("base64url");
  db.delete(schema.loginTokens).where(lt(schema.loginTokens.expiresAt, nowSql())).run();
  db.insert(schema.loginTokens)
    .values({ tokenHash: hash(token), userId: user.id, expiresAt: sqlTime(Date.now() + TOKEN_MINUTES * 60_000) })
    .run();
  await sendEmail({
    to: user.email,
    subject: "Sign in to the Meeting Database",
    text: `Click to sign in (link expires in ${TOKEN_MINUTES} minutes):\n\n${await emailLinkUrl(`/auth/verify?token=${token}`)}\n\nIf you didn't ask for this, you can ignore this email.`,
  });
}

/** Exchanges a login token for a session cookie. Returns false if the token is invalid, expired, or past its reuse window. */
export async function redeemLoginToken(token: string) {
  const row = db
    .select()
    .from(schema.loginTokens)
    .where(
      and(
        eq(schema.loginTokens.tokenHash, hash(token)),
        or(isNull(schema.loginTokens.usedAt), gt(schema.loginTokens.usedAt, sqlTime(Date.now() - REUSE_MINUTES * 60_000))),
        gt(schema.loginTokens.expiresAt, nowSql()),
      ),
    )
    .get();
  if (!row) return false;
  const owner = db.select({ deletedAt: schema.users.deletedAt }).from(schema.users).where(eq(schema.users.id, row.userId)).get();
  if (!owner || owner.deletedAt) return false;
  if (!row.usedAt) {
    db.update(schema.loginTokens).set({ usedAt: nowSql() }).where(eq(schema.loginTokens.tokenHash, row.tokenHash)).run();
  }
  const sessionId = randomBytes(32).toString("base64url");
  const expires = Date.now() + SESSION_DAYS * 86_400_000;
  db.insert(schema.sessions).values({ idHash: hash(sessionId), userId: row.userId, expiresAt: sqlTime(expires) }).run();
  db.update(schema.users).set({ lastLoginAt: nowSql() }).where(eq(schema.users.id, row.userId)).run();
  (await cookies()).set(SESSION_COOKIE, sessionId, {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax",
    path: "/",
    expires: new Date(expires),
  });
  return true;
}

export async function getUser(): Promise<User | null> {
  const sessionId = (await cookies()).get(SESSION_COOKIE)?.value;
  if (!sessionId) return null;
  await io(); // the database read below happens per request
  const row = db
    .select({ user: schema.users })
    .from(schema.sessions)
    .innerJoin(schema.users, eq(schema.users.id, schema.sessions.userId))
    .where(and(eq(schema.sessions.idHash, hash(sessionId)), gt(schema.sessions.expiresAt, nowSql()), isNull(schema.users.deletedAt)))
    .get();
  return row?.user ?? null;
}

export async function requireUser() {
  const user = await getUser();
  if (!user) redirect("/");
  return user;
}

export async function requireAdmin() {
  const user = await requireUser();
  if (user.role !== "admin") redirect("/meetings");
  return user;
}

export async function signOut() {
  const store = await cookies();
  const sessionId = store.get(SESSION_COOKIE)?.value;
  if (sessionId) db.delete(schema.sessions).where(eq(schema.sessions.idHash, hash(sessionId))).run();
  store.delete(SESSION_COOKIE);
}
