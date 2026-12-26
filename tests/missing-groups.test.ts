import { eq } from "drizzle-orm";
import { expect, it } from "vitest";
import { db, schema } from "@/lib/db";
import { applyMissingGroups, planMissingGroups } from "@/lib/missing-groups";

let n = 0;
const place = (name: string) => db.insert(schema.locations).values({ name, formattedAddress: `${n++} Main St` }).returning().get().id;
const meeting = (name: string, extra: Partial<typeof schema.meetings.$inferInsert> = {}) =>
  db.insert(schema.meetings).values({ slug: `missing-${n++}`, name, updatedAt: "2020-05-01 00:00:00", ...extra }).returning().get().id;
const groupOf = (id: number) => {
  const { groupId } = db.select().from(schema.meetings).where(eq(schema.meetings.id, id)).get()!;
  return groupId ? db.select().from(schema.groups).where(eq(schema.groups.id, groupId)).get()! : null;
};

it("gives each active meeting without a group one, and leaves the unsure ones", () => {
  const church = place("Faith Church");
  const hall = place("Town Hall");
  const existing = db.insert(schema.groups).values({ name: "Already Here" }).returning().get();
  const plain = meeting("The Knuckleheads", { locationId: church });
  const generic = meeting("Step Study", { locationId: church });
  const online = meeting("Saturday Noon Meeting");
  const [here, there] = [meeting("Two Places", { locationId: church }), meeting("Two Places", { locationId: hall })];
  const [mon, tue] = [meeting("Twice Weekly", { locationId: hall, day: 1 }), meeting("twice weekly", { locationId: hall, day: 2 })];
  const joins = meeting("Already here");
  const unsure = meeting("Armistice Big Book Study");
  const archived = meeting("Long Gone", { archivedAt: "2021-01-01 00:00:00" });

  const plan = planMissingGroups();
  expect(groupOf(plain)).toBeNull(); // planning changes nothing
  applyMissingGroups(plan);

  expect([plain, generic, online, here, there].map((id) => groupOf(id)?.name)).toEqual([
    "The Knuckleheads",
    "Step Study (Faith Church)",
    "Saturday Noon Meeting (Online)",
    "Two Places (Faith Church)",
    "Two Places (Town Hall)",
  ]);
  expect(groupOf(plain)?.updatedAt).toBe("2020-05-01 00:00:00");
  expect(groupOf(mon)?.id).toBe(groupOf(tue)?.id);
  expect(groupOf(joins)?.id).toBe(existing.id);
  expect(groupOf(unsure)).toBeNull();
  expect(groupOf(archived)).toBeNull();
  expect(plan.unsure.map((u) => u.meeting.id)).toEqual([unsure]);

  const log = db.select().from(schema.changes).where(eq(schema.changes.entityId, plain)).all();
  expect(log).toContainEqual(expect.objectContaining({ entityType: "meeting", action: "update", diff: { groupId: [null, groupOf(plain)!.id] } }));
  expect(planMissingGroups().groups).toEqual([]); // a second run has nothing left to do
});
