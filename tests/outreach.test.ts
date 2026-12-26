import { and, eq } from "drizzle-orm";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { db, schema } from "@/lib/db";
import { deleteVisit, saveVisit, ValidationError } from "@/lib/data";
import { today } from "@/lib/format";
import type { Role } from "@/lib/roles";

// Actions run as whoever `signIn` picked; a redirect throws its destination, as in Next.
let sessionId = "";
vi.mock("next/headers", () => ({ cookies: async () => ({ get: () => ({ value: sessionId }) }) }));
vi.mock("next/navigation", () => ({
  redirect: (to: string) => {
    throw new Error(`redirect ${to}`);
  },
}));
vi.mock("next/cache", () => ({ refresh: () => {}, io: async () => {} }));

const { createHash } = await import("node:crypto");
const groupActions = await import("@/app/(admin)/groups/actions");
const meetingActions = await import("@/app/(admin)/meetings/actions");
const locationActions = await import("@/app/(admin)/locations/actions");
const requestActions = await import("@/app/(admin)/requests/actions");
const userActions = await import("@/app/(admin)/users/actions");

let n = 0;
function addUser(role: Role) {
  const user = db.insert(schema.users).values({ email: `outreach-test-${n++}@example.org`, role }).returning().get();
  db.insert(schema.sessions)
    .values({ idHash: createHash("sha256").update(`s${user.id}`).digest("hex"), userId: user.id, expiresAt: "2999-01-01 00:00:00" })
    .run();
  return user;
}
const signIn = (user: { id: number }) => (sessionId = `s${user.id}`);
const form = (fields: Record<string, string>) => {
  const data = new FormData();
  for (const [key, value] of Object.entries(fields)) data.set(key, value);
  return data;
};
const visitsOf = (groupId: number) => db.select().from(schema.visits).where(eq(schema.visits.groupId, groupId)).all();

let groupId: number;
const outreach = addUser("outreach");
const other = addUser("outreach");
const editor = addUser("editor");

beforeEach(() => {
  groupId = db.insert(schema.groups).values({ name: `Visited Group ${n++}` }).returning().get().id;
  signIn(outreach);
});

describe("outreach members", () => {
  it("log visits, and change and remove their own", async () => {
    await expect(groupActions.saveVisitAction(groupId, null, form({ visitedOn: "2026-12-01", notes: "Warm welcome" }))).rejects.toThrow(`redirect /groups/${groupId}#visits`);
    const [visit] = visitsOf(groupId);
    expect(visit).toMatchObject({ userId: outreach.id, visitedOn: "2026-12-01", notes: "Warm welcome" });
    await expect(groupActions.saveVisitAction(groupId, visit.id, form({ visitedOn: "2026-12-02" }))).rejects.toThrow("#visits");
    expect(visitsOf(groupId)[0]).toMatchObject({ userId: outreach.id, visitedOn: "2026-12-02", notes: null });
    await expect(groupActions.deleteVisitAction(groupId, visit.id)).rejects.toThrow("#visits");
    expect(visitsOf(groupId)).toEqual([]);
  });

  it("can't change or remove someone else's visit, but an editor can", async () => {
    saveVisit(null, groupId, form({ visitedOn: "2026-12-01" }), other.id);
    const [visit] = visitsOf(groupId);
    await expect(groupActions.saveVisitAction(groupId, visit.id, form({ visitedOn: "2026-12-02" }))).rejects.toThrow(/redirect \/groups\/\d+$/);
    await expect(groupActions.deleteVisitAction(groupId, visit.id)).rejects.toThrow(/redirect \/groups\/\d+$/);
    expect(visitsOf(groupId)).toEqual([visit]);
    signIn(editor);
    await expect(groupActions.deleteVisitAction(groupId, visit.id)).rejects.toThrow("#visits");
    expect(visitsOf(groupId)).toEqual([]);
  });

  it("add contacts, but can't change or remove them", async () => {
    await expect(groupActions.saveContactAction(groupId, null, form({ name: "Pat" }))).rejects.toThrow("#contacts");
    const contacts = () => db.select().from(schema.contacts).where(eq(schema.contacts.groupId, groupId)).all();
    const before = contacts();
    expect(before.map((c) => c.name)).toEqual(["Pat"]);
    await expect(groupActions.saveContactAction(groupId, before[0].id, form({ name: "Sam" }))).rejects.toThrow(/redirect \/groups$/);
    await expect(groupActions.deleteContactAction(groupId, before[0].id)).rejects.toThrow(/redirect \/groups$/);
    expect(contacts()).toEqual(before);
  });

  it("can't change groups, meetings, locations, requests or users", async () => {
    const empty = form({ name: "Changed" });
    const refused = /redirect \/groups$/;
    await expect(groupActions.saveGroupAction(groupId, undefined, empty)).rejects.toThrow(refused);
    await expect(meetingActions.saveMeetingAction(null, undefined, empty)).rejects.toThrow(refused);
    await expect(meetingActions.archiveMeetingAction(1, true)).rejects.toThrow(refused);
    await expect(locationActions.saveLocationAction(null, undefined, empty)).rejects.toThrow(refused);
    await expect(locationActions.geocodeAction("1 Main St")).rejects.toThrow(refused);
    await expect(requestActions.approveAction(1)).rejects.toThrow(refused);
    await expect(requestActions.declineAction(1, empty)).rejects.toThrow(refused);
    await expect(requestActions.approveWithEditsAction(1, undefined, empty)).rejects.toThrow(refused);
    await expect(userActions.setRoleAction(outreach.id, form({ role: "admin" }))).rejects.toThrow("redirect /meetings");
    expect(db.select().from(schema.groups).where(eq(schema.groups.id, groupId)).get()?.name).not.toBe("Changed");
    expect(db.select().from(schema.users).where(eq(schema.users.id, outreach.id)).get()?.role).toBe("outreach");
  });
});

describe("visits", () => {
  it("need a real date that isn't in the future", () => {
    for (const visitedOn of ["", "yesterday", "2026-02-30", "2999-01-01"]) {
      expect(() => saveVisit(null, groupId, form({ visitedOn }), outreach.id)).toThrow(ValidationError);
    }
    saveVisit(null, groupId, form({ visitedOn: today() }), outreach.id);
    expect(visitsOf(groupId)).toHaveLength(1);
  });

  it("are kept in the history, with their group", () => {
    saveVisit(null, groupId, form({ visitedOn: "2026-12-01" }), outreach.id);
    const { id } = visitsOf(groupId)[0];
    deleteVisit(id, outreach.id);
    const log = db.select().from(schema.changes).where(and(eq(schema.changes.entityType, "visit"), eq(schema.changes.entityId, id))).all();
    expect(log.map((c) => [c.action, c.diff?.groupId])).toEqual([
      ["create", [null, groupId]],
      ["delete", [groupId, null]],
    ]);
  });
});
