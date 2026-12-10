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
