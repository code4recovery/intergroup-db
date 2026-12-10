import { createHash } from "node:crypto";
import { eq } from "drizzle-orm";
import { afterEach, describe, expect, it, vi } from "vitest";
import { db, schema } from "@/lib/db";
import { redeemLoginToken, sendLoginLink } from "@/lib/auth";

const hash = (value: string) => createHash("sha256").update(value).digest("hex");

describe("deleted users", () => {
  afterEach(() => vi.restoreAllMocks());

  it("get no sign-in link", async () => {
    db.insert(schema.users).values({ email: "gone@example.org", deletedAt: "2026-01-01 00:00:00" }).run();
    const log = vi.spyOn(console, "log").mockImplementation(() => {});
    await sendLoginLink("gone@example.org");
    expect(log).not.toHaveBeenCalled();
  });

  it("can't redeem a link sent before they were deleted", async () => {
    const user = db.insert(schema.users).values({ email: "later-gone@example.org" }).returning().get();
    db.insert(schema.loginTokens).values({ tokenHash: hash("old-token"), userId: user.id, expiresAt: "2999-01-01 00:00:00" }).run();
    db.update(schema.users).set({ deletedAt: "2026-01-01 00:00:00" }).where(eq(schema.users.id, user.id)).run();
    expect(await redeemLoginToken("old-token")).toBe(false);
  });
});

describe("deleting a user", () => {
  const admin = () => db.insert(schema.users).values({ email: `admin-${Math.random()}@example.org`, role: "admin" }).returning().get().id;

  it("removes someone with no history for good, keeping their sign-up in the log", async () => {
    const { deleteUser } = await import("@/lib/users");
    const user = db.insert(schema.users).values({ email: "never-did-anything@example.org" }).returning().get();
    // Signing yourself up (no longer possible) logged a change under the new user's own id.
    db.insert(schema.changes).values({ userId: user.id, entityType: "user", entityId: user.id, action: "create" }).run();
    expect(deleteUser(user.id, admin())).toBe("hard");
    expect(db.select().from(schema.users).where(eq(schema.users.id, user.id)).get()).toBeUndefined();
    const log = db.select().from(schema.changes).where(eq(schema.changes.entityId, user.id)).all().filter((c) => c.entityType === "user");
    expect(log.map((c) => c.action)).toEqual(["create", "delete"]);
  });

  it("soft deletes someone who changed something", async () => {
    const { deleteUser } = await import("@/lib/users");
    const user = db.insert(schema.users).values({ email: "made-a-change@example.org" }).returning().get();
    db.insert(schema.changes).values({ userId: user.id, entityType: "meeting", entityId: 1, action: "update" }).run();
    expect(deleteUser(user.id, admin())).toBe("soft");
    expect(db.select().from(schema.users).where(eq(schema.users.id, user.id)).get()?.deletedAt).toBeTruthy();
  });

  it("soft deletes someone who reviewed a request", async () => {
    const { deleteUser } = await import("@/lib/users");
    const user = db.insert(schema.users).values({ email: "reviewed-one@example.org" }).returning().get();
    db.insert(schema.requests).values({ kind: "close", data: {}, submitterEmail: "x@example.org", status: "declined", reviewedBy: user.id }).run();
    expect(deleteUser(user.id, admin())).toBe("soft");
  });
});
