import { eq } from "drizzle-orm";
import { afterEach, describe, expect, it, vi } from "vitest";
import { db, schema } from "@/lib/db";
import { registerUser, registrationEnabled } from "@/lib/auth";

const userByEmail = (email: string) => db.select().from(schema.users).where(eq(schema.users.email, email)).get();

describe("registration", () => {
  afterEach(() => {
    delete process.env.ALLOW_REGISTRATION;
    vi.restoreAllMocks();
  });

  it("is off unless ALLOW_REGISTRATION=true", async () => {
    expect(registrationEnabled()).toBe(false);
    process.env.ALLOW_REGISTRATION = "yes";
    expect(registrationEnabled()).toBe(false);
    await expect(registerUser("nobody@example.org", "Nobody")).rejects.toThrow("turned off");
    expect(userByEmail("nobody@example.org")).toBeUndefined();
  });

  it("creates an editor and emails a sign-in link", async () => {
    process.env.ALLOW_REGISTRATION = "true";
    const log = vi.spyOn(console, "log").mockImplementation(() => {});
    await registerUser(" New.Person@Example.org ", "New Person");
    expect(userByEmail("new.person@example.org")).toMatchObject({ name: "New Person", role: "editor" });
    expect(log.mock.calls.join("\n")).toContain("/auth/verify?token=");
    const history = db.select().from(schema.changes).where(eq(schema.changes.entityType, "user")).all();
    expect(history).toContainEqual(expect.objectContaining({ action: "create", diff: expect.objectContaining({ role: [null, "editor"] }) }));
  });

  it("only sends a link to an existing account, without changing it", async () => {
    process.env.ALLOW_REGISTRATION = "true";
    db.insert(schema.users).values({ email: "boss@example.org", name: "Boss", role: "admin" }).run();
    const log = vi.spyOn(console, "log").mockImplementation(() => {});
    await registerUser("boss@example.org", "Someone Else");
    expect(userByEmail("boss@example.org")).toMatchObject({ name: "Boss", role: "admin" });
    expect(log.mock.calls.join("\n")).toContain("/auth/verify?token=");
  });
});
