import { eq } from "drizzle-orm";
import { describe, expect, it } from "vitest";
import { db, schema } from "@/lib/db";
import { saveGroup, ValidationError } from "@/lib/data";
import { isArchived } from "@/lib/format";

const userId = db.insert(schema.users).values({ email: "groups-test@example.org", role: "admin" }).returning().get().id;
const form = (fields: Record<string, string>) => {
  const data = new FormData();
  for (const [key, value] of Object.entries(fields)) data.set(key, value);
  return data;
};

describe("saveGroup service number", () => {
  it("saves it zero-padded to nine digits", async () => {
    const id = await saveGroup(null, form({ name: "Padded Group", areaId: "4321" }), userId);
    expect(db.select().from(schema.groups).where(eq(schema.groups.id, id)).get()?.areaId).toBe("000004321");
  });

  it("refuses anything but digits", async () => {
    await expect(saveGroup(null, form({ name: "Bad Number Group", areaId: "12-34" }), userId)).rejects.toThrow(ValidationError);
    await expect(saveGroup(null, form({ name: "Long Number Group", areaId: "1234567890" }), userId)).rejects.toThrow("up to 9 digits");
  });

  it("allows no number", async () => {
    const id = await saveGroup(null, form({ name: "No Number Group", areaId: "" }), userId);
    expect(db.select().from(schema.groups).where(eq(schema.groups.id, id)).get()?.areaId).toBeNull();
  });
});

describe("archived groups and locations", () => {
  it("are archived only when they have meetings and all are archived", () => {
    expect(isArchived(3, 0)).toBe(true);
    expect(isArchived(3, 1)).toBe(false);
    // A new group or location with no meetings yet isn't archived.
    expect(isArchived(0, 0)).toBe(false);
  });
});
