import { eq, isNull, and } from "drizzle-orm";
import { db, schema } from "./db";
import { diff, logChange } from "./history";
import { groupKey } from "./normalize";

/** Names too general for a group on their own: their groups get the place too, "Step Study (Faith Lutheran Church)". */
const GENERIC_NAMES = [
  "11th Step Meditation Meeting",
  "As Bill Sees It",
  "Beginners Big Book Workshop",
  "Daily Reflections Meditation",
  "Men's Basic Big Book Study",
  "Men's Group",
  "Men's Topic Meeting",
  "Newcomer Q&A",
  "Reflections & Meditation",
  "Saturday Noon Meeting",
  "Step Study",
  "Women's 12 Steps and Topics",
];

/** Meetings that may belong to a group we have, or to each other: left for someone who knows to assign. */
const UNSURE: Record<string, string> = {
  "Armistice Big Book Study": 'maybe "Armistice"',
  "No Bull South Women's Book Study": 'maybe "No Bull Big Book"',
  "Attitude in the Park (Denny's 6AM Extension)": 'maybe "The Attitude Adjustment Hour"',
  "Third Tradition": 'maybe one group with "The Third Tradition Group Big Book Study"',
  "The Third Tradition Group Big Book Study": 'maybe one group with "Third Tradition"',
};

const generic = new Set(GENERIC_NAMES.map(groupKey));
const unsure = new Map(Object.entries(UNSURE).map(([name, why]) => [groupKey(name), why]));

type Meeting = { id: number; name: string; updatedAt: string; place: string };
export type PlannedGroup = { name: string; existingId: number | null; meetings: Meeting[] };
export type GroupPlan = { groups: PlannedGroup[]; unsure: { meeting: Meeting; why: string }[] };

/** What to do for each active meeting without a group: a group named after it, or the one that already has that name. */
export function planMissingGroups(): GroupPlan {
  const meetings: Meeting[] = db
    .select({ m: schema.meetings, l: schema.locations })
    .from(schema.meetings)
    .leftJoin(schema.locations, eq(schema.locations.id, schema.meetings.locationId))
    .where(and(isNull(schema.meetings.groupId), isNull(schema.meetings.archivedAt)))
    .orderBy(schema.meetings.name, schema.meetings.id)
    .all()
    .map(({ m, l }) => ({ id: m.id, name: m.name, updatedAt: m.updatedAt, place: l ? l.name ?? l.formattedAddress : "Online" }));
  const existing = new Map(db.select().from(schema.groups).all().map((g) => [groupKey(g.name), g]));

  // The same name at different places is probably different groups, so those get the place too.
  const places = new Map<string, Set<string>>();
  for (const m of meetings) places.set(groupKey(m.name), (places.get(groupKey(m.name)) ?? new Set()).add(m.place));

  const plan: GroupPlan = { groups: [], unsure: [] };
  const byKey = new Map<string, PlannedGroup>();
  for (const meeting of meetings) {
    const key = groupKey(meeting.name);
    const why = unsure.get(key);
    if (why) {
      plan.unsure.push({ meeting, why });
      continue;
    }
    const name = generic.has(key) || places.get(key)!.size > 1 ? `${meeting.name} (${meeting.place})` : meeting.name;
    let group = byKey.get(groupKey(name));
    if (!group) {
      const match = existing.get(groupKey(name));
      group = { name: match?.name ?? name, existingId: match?.id ?? null, meetings: [] };
      byKey.set(groupKey(name), group);
      plan.groups.push(group);
    }
    group.meetings.push(meeting);
  }
  return plan;
}

/** Creates the plan's groups and puts its meetings in them, all or nothing, with each change in history. */
export function applyMissingGroups(plan: GroupPlan) {
  db.transaction((tx) => {
    for (const { name, existingId, meetings } of plan.groups) {
      let groupId = existingId;
      if (groupId === null) {
        // Dated by its oldest meeting, like imported groups, so a bulk change doesn't make the feed's "updated" look new.
        const date = meetings.map((m) => m.updatedAt).sort()[0];
        groupId = tx.insert(schema.groups).values({ name, createdAt: date, updatedAt: date }).returning().get().id;
        logChange({ userId: null, entityType: "group", entityId: groupId, action: "create", diff: diff(null, { name }) });
      }
      for (const m of meetings) {
        tx.update(schema.meetings).set({ groupId }).where(eq(schema.meetings.id, m.id)).run();
        logChange({ userId: null, entityType: "meeting", entityId: m.id, action: "update", diff: diff({ groupId: null }, { groupId }) });
      }
    }
  });
}
