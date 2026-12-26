// Saving meetings and approving requests against a throwaway database (see tests/setup.ts).
import fs from "node:fs";
import { eq } from "drizzle-orm";
import { beforeAll, describe, expect, it } from "vitest";
import { db, schema } from "@/lib/db";
import { GROUP_REQUIRED, REQUEST_GROUP_REQUIRED, ValidationError, readMeetingForm, saveMeeting, setMeetingArchived } from "@/lib/data";
import { buildFeed, publishFeed } from "@/lib/feed";
import { LOCAL_FEED_PATH } from "@/lib/storage";
import { approveRequest, markApprovedAfterEdit, needsGroup } from "@/lib/requests";
import { ensureRegion } from "@/lib/regions";

let userId: number;
let regionId: number;

beforeAll(() => {
  userId = db.insert(schema.users).values({ email: "editor@example.org", name: "Editor", role: "admin" }).returning().get().id;
  regionId = ensureRegion("San Jose")!;
});

/** A valid online meeting form; override or remove fields per test. */
function onlineForm(fields: Record<string, string | string[] | null> = {}) {
  const values: Record<string, string | string[] | null> = {
    name: "Test Meeting",
    groupName: "Test Group",
    day: "2",
    time: "7:00 PM",
    types: ["O", "D", "EN"],
    attendance: "online",
    conferenceUrl: "zoom.us/j/123",
    approximateAddress: "San Jose, CA, USA",
    regionId: String(regionId),
    ...fields,
  };
  const form = new FormData();
  for (const [key, value] of Object.entries(values)) {
    if (value == null) continue;
    for (const v of Array.isArray(value) ? value : [value]) form.append(key, v);
  }
  return form;
}

function fieldErrors(form: FormData, meetingId: number | null = null) {
  try {
    readMeetingForm(form, userId, meetingId);
    return {};
  } catch (error) {
    if (error instanceof ValidationError) return error.fields;
    throw error;
  }
}

describe("the meeting form", () => {
  it("accepts a complete online meeting and cleans it up", () => {
    const { input } = readMeetingForm(onlineForm(), userId);
    expect(input).toMatchObject({
      name: "Test Meeting",
      slug: "test-meeting",
      day: 2,
      time: "19:00",
      types: ["D", "EN", "O"],
      conferenceUrl: "https://zoom.us/j/123",
      approximateAddress: "San Jose, CA, USA",
      regionId,
      locationId: null,
    });
  });

  it("requires a name and a start time", () => {
    expect(fieldErrors(onlineForm({ name: " ", time: null }))).toMatchObject({ name: expect.any(String), time: expect.any(String) });
  });

  it("requires a group, on new and existing meetings", () => {
    const id = db.insert(schema.meetings).values(readMeetingForm(onlineForm({ name: "Grouped" }), userId).input).returning().get().id;
    for (const meetingId of [null, id]) {
      expect(fieldErrors(onlineForm({ groupName: " " }), meetingId)).toEqual({ groupName: GROUP_REQUIRED });
    }
  });

  it("requires a language", () => {
    expect(fieldErrors(onlineForm({ types: ["O", "D"] }))).toMatchObject({ types: "Choose at least one language." });
  });

  it("limits types to six, and Open or Closed but not both", () => {
    expect(fieldErrors(onlineForm({ types: ["O", "D", "EN", "X", "XB", "B", "BE"] }))).toMatchObject({ types: "Choose up to 6 types." });
    expect(fieldErrors(onlineForm({ types: ["O", "C", "EN"] }))).toMatchObject({ types: "Choose Open or Closed, not both." });
  });

  it("lets an existing meeting with more than six types be saved without adding more", async () => {
    const seven = ["B", "BE", "D", "EN", "O", "X", "XB"];
    const id = db.insert(schema.meetings).values({ ...readMeetingForm(onlineForm({ name: "Older Meeting" }), userId).input, types: seven }).returning().get().id;
    expect(fieldErrors(onlineForm({ types: seven }), id)).toEqual({});
    expect(fieldErrors(onlineForm({ types: [...seven, "ST"] }), id)).toMatchObject({ types: expect.stringContaining("already has 7 types") });
  });

  it("requires a region, a city and a link for online meetings", () => {
    const errors = fieldErrors(onlineForm({ regionId: null, approximateAddress: null, conferenceUrl: null }));
    expect(errors).toMatchObject({ regionId: "Choose a region.", approximateAddress: expect.any(String), conferenceUrl: expect.any(String) });
  });

  it("requires a location for in-person meetings", () => {
    expect(fieldErrors(onlineForm({ attendance: "in_person" }))).toMatchObject({ locationId: expect.any(String) });
  });

  it("requires an address and region for a new location", () => {
    const errors = fieldErrors(onlineForm({ attendance: "in_person", locationId: "new" }));
    expect(errors).toMatchObject({ loc_formattedAddress: expect.any(String), loc_regionId: "Choose a region." });
  });
});

describe("saving meetings", () => {
  it("creates the meeting, records it in history and adds it to the feed", async () => {
    const id = await saveMeeting(null, readMeetingForm(onlineForm({ name: "Saved Meeting" }), userId), userId);
    const meeting = db.select().from(schema.meetings).where(eq(schema.meetings.id, id)).get()!;
    expect(meeting.slug).toBe("saved-meeting");

    const history = db.select().from(schema.changes).where(eq(schema.changes.entityId, id)).all();
    expect(history).toContainEqual(expect.objectContaining({ entityType: "meeting", action: "create", userId }));

    expect(buildFeed().map((m) => m.slug)).toContain("saved-meeting");
  });

  it("publishes updated in local time", async () => {
    const id = await saveMeeting(null, readMeetingForm(onlineForm({ name: "Updated Time Meeting" }), userId), userId);
    // Its group is new, which would count as the latest change.
    db.update(schema.meetings).set({ groupId: null, updatedAt: "2021-12-17 08:00:00" }).where(eq(schema.meetings.id, id)).run();
    expect(buildFeed().find((m) => m.slug === "updated-time-meeting")!.updated).toBe("2021-12-17 00:00:00");
  });

  it("publishes updated as the latest change to the meeting, its location or its group", async () => {
    const id = await saveMeeting(null, readMeetingForm(onlineForm({ name: "Latest Change Meeting" }), userId), userId);
    const groupId = db.insert(schema.groups).values({ name: "Latest Change Group", updatedAt: "2022-03-01 20:00:00" }).returning().get().id;
    db.update(schema.meetings).set({ groupId, updatedAt: "2021-12-17 08:00:00" }).where(eq(schema.meetings.id, id)).run();
    const updated = () => buildFeed().find((m) => m.slug === "latest-change-meeting")!.updated;
    expect(updated()).toBe("2022-03-01 12:00:00");
    db.update(schema.groups).set({ updatedAt: "2020-01-01 08:00:00" }).where(eq(schema.groups.id, groupId)).run();
    expect(updated()).toBe("2021-12-17 00:00:00");
  });

  it("links each meeting to the form, filled in, from APP_URL", async () => {
    await saveMeeting(null, readMeetingForm(onlineForm({ name: "Feedback Meeting" }), userId), userId);
    const entry = () => buildFeed().find((m) => m.slug === "feedback-meeting")!;
    const before = process.env.APP_URL;
    try {
      process.env.APP_URL = "https://db.example.org/";
      expect(entry().feedback_url).toBe("https://db.example.org/submit?slug=feedback-meeting");
      delete process.env.APP_URL;
      expect(entry().feedback_url).toBe("http://localhost:3000/submit?slug=feedback-meeting");
    } finally {
      if (before === undefined) delete process.env.APP_URL;
      else process.env.APP_URL = before;
    }
  });

  it("gives a repeated name a unique slug", async () => {
    const first = await saveMeeting(null, readMeetingForm(onlineForm({ name: "Same Name" }), userId), userId);
    const second = await saveMeeting(null, readMeetingForm(onlineForm({ name: "Same Name" }), userId), userId);
    const slugs = [first, second].map((id) => db.select().from(schema.meetings).where(eq(schema.meetings.id, id)).get()!.slug);
    expect(slugs).toEqual(["same-name", "same-name-2"]);
  });

  it("keeps a meeting's slug when it's renamed, so links to it still work", async () => {
    const id = await saveMeeting(null, readMeetingForm(onlineForm({ name: "First Name" }), userId), userId);
    await saveMeeting(id, readMeetingForm(onlineForm({ name: "Second Name" }), userId, id), userId);
    expect(db.select().from(schema.meetings).where(eq(schema.meetings.id, id)).get()!.slug).toBe("first-name");
  });

  it("records only what changed on an update", async () => {
    const id = await saveMeeting(null, readMeetingForm(onlineForm({ name: "Edited Meeting" }), userId), userId);
    await saveMeeting(id, readMeetingForm(onlineForm({ name: "Edited Meeting", time: "8:00 PM" }), userId), userId);
    const update = db.select().from(schema.changes).all().filter((c) => c.entityId === id && c.action === "update")[0];
    expect(update.diff).toEqual({ time: ["19:00", "20:00"] });
  });

  it("publishes the group's service number as a zero-padded group_id", async () => {
    const feedEntry = async (name: string, areaId: string | null) => {
      const group = db.insert(schema.groups).values({ name: `${name} Group`, areaId }).returning().get();
      const id = await saveMeeting(null, readMeetingForm(onlineForm({ name }), userId), userId);
      db.update(schema.meetings).set({ groupId: group.id }).where(eq(schema.meetings.id, id)).run();
      const slug = db.select().from(schema.meetings).where(eq(schema.meetings.id, id)).get()!.slug;
      return buildFeed().find((m) => m.slug === slug)!;
    };
    expect((await feedEntry("Numbered Meeting", "000043294")).group_id).toBe("000043294");
    // Saved before numbers were checked: padded, or left out when it isn't a number.
    expect((await feedEntry("Short Number Meeting", "123")).group_id).toBe("000000123");
    expect(await feedEntry("Bad Number Meeting", "TBD")).not.toHaveProperty("group_id");
    expect(await feedEntry("No Number Meeting", null)).not.toHaveProperty("group_id");
  });

  it("drops archived meetings from the feed", async () => {
    const id = await saveMeeting(null, readMeetingForm(onlineForm({ name: "Archived Meeting" }), userId), userId);
    await setMeetingArchived(id, true, userId);
    expect(buildFeed().map((m) => m.slug)).not.toContain("archived-meeting");
  });

  it("writes the feed to the test folder, not the project's data folder", async () => {
    await publishFeed();
    expect(LOCAL_FEED_PATH).toBe(process.env.LOCAL_FEED_PATH);
    const feed = JSON.parse(fs.readFileSync(LOCAL_FEED_PATH, "utf8"));
    expect(feed.map((m: { slug: string }) => m.slug)).toContain("saved-meeting");
  });
});

describe("approving a public request", () => {
  it("creates the meeting, adds English, and links the request", async () => {
    const request = db
      .insert(schema.requests)
      .values({
        kind: "new",
        data: { name: "Requested Meeting", day: 4, time: "12:00", types: ["O"], attendance: "online", city: "San Jose, CA, USA", conferenceUrl: "https://zoom.us/j/9", groupName: "Requested Group" },
        submitterEmail: "someone@example.org",
      })
      .returning()
      .get();

    const meetingId = await approveRequest(request, userId);
    const meeting = db.select().from(schema.meetings).where(eq(schema.meetings.id, meetingId!)).get()!;
    expect(meeting).toMatchObject({ name: "Requested Meeting", types: ["EN", "O"], approximateAddress: "San Jose, CA, USA" });

    const after = db.select().from(schema.requests).where(eq(schema.requests.id, request.id)).get()!;
    expect(after).toMatchObject({ status: "approved", meetingId, reviewedBy: userId });

    const history = db.select().from(schema.changes).where(eq(schema.changes.entityId, meetingId!)).all();
    expect(history).toContainEqual(expect.objectContaining({ action: "create", requestId: request.id }));
  });

  /** A pending online request; override its data or submitter per test. */
  function newRequest(name: string, extra: Partial<typeof schema.requests.$inferInsert> = {}, data: Record<string, unknown> = {}) {
    return db
      .insert(schema.requests)
      .values({
        kind: "new",
        data: { name, day: 1, time: "18:00", types: ["O"], attendance: "online", city: "San Jose, CA, USA", conferenceUrl: "https://zoom.us/j/1", groupName: "Contact Test Group", ...data },
        submitterName: "Pat",
        submitterEmail: "pat@example.org",
        ...extra,
      })
      .returning()
      .get();
  }
  const contactsOf = (groupId: number) => db.select().from(schema.contacts).where(eq(schema.contacts.groupId, groupId)).all();
  const meetingById = (id: number) => db.select().from(schema.meetings).where(eq(schema.meetings.id, id)).get()!;

  it("won't approve without a group, and changes nothing", async () => {
    const request = newRequest("Groupless Request", {}, { groupName: null });
    expect(needsGroup(request)).toBe(true);
    const error = await approveRequest(request, userId).catch((e) => e);
    expect(error).toBeInstanceOf(ValidationError);
    expect(error.fields).toEqual({ groupName: REQUEST_GROUP_REQUIRED });
    expect(db.select().from(schema.meetings).where(eq(schema.meetings.name, "Groupless Request")).all()).toEqual([]);
    expect(db.select().from(schema.requests).where(eq(schema.requests.id, request.id)).get()!.status).toBe("pending");
  });

  it("keeps a change request's current group", async () => {
    const meetingId = await approveRequest(newRequest("Has A Group", {}, { groupName: "Kept Group" }), userId);
    const change = newRequest("Has A Group", { kind: "change", meetingId }, { groupName: undefined, notes: "New notes" });
    expect(needsGroup(change)).toBe(false);
  });

  it("adds the submitter as a contact of the group", async () => {
    const request = newRequest("Contact Group Meeting", {}, { groupName: "New Contact Group" });
    const meeting = meetingById((await approveRequest(request, userId))!);
    const group = db.select().from(schema.groups).where(eq(schema.groups.id, meeting.groupId!)).get()!;
    expect(group.name).toBe("New Contact Group");
    expect(contactsOf(group.id)).toEqual([
      expect.objectContaining({ name: "Pat", email: "pat@example.org", notes: `Sent request #${request.id}.` }),
    ]);
    const history = db.select().from(schema.changes).where(eq(schema.changes.requestId, request.id)).all();
    expect(history).toContainEqual(expect.objectContaining({ entityType: "contact", action: "create" }));
  });

  it("adds the contact to the meeting's existing group, once per email", async () => {
    const first = meetingById((await approveRequest(newRequest("Grouped Meeting", {}, { groupName: "Contact Test Group" }), userId))!);
    await approveRequest(newRequest("Grouped Meeting 2", { submitterEmail: "PAT@example.org" }, { groupName: "Contact Test Group" }), userId);
    expect(contactsOf(first.groupId!)).toHaveLength(1);
  });

  it("uses the email as the name when the submitter gave none", async () => {
    const meeting = meetingById((await approveRequest(newRequest("Nameless Submitter", { submitterName: null }, { groupName: "Nameless Group" }), userId))!);
    expect(contactsOf(meeting.groupId!)).toEqual([expect.objectContaining({ name: "pat@example.org" })]);
  });

  it("needs a group in the edit-then-approve form", () => {
    const error = (() => {
      try {
        readMeetingForm(onlineForm({ name: "No Group Edit", groupName: null }), userId, null, { forRequest: true });
      } catch (e) {
        return e as ValidationError;
      }
    })();
    expect(error?.fields).toEqual({ groupName: REQUEST_GROUP_REQUIRED });
  });

  it("adds the contact when a request is approved with edits", async () => {
    const request = newRequest("Edited Request");
    const form = onlineForm({ name: "Edited Request Meeting", groupName: "Edited Group" });
    const meetingId = await saveMeeting(null, readMeetingForm(form, userId, null, { forRequest: true }), userId, request.id);
    markApprovedAfterEdit(request, meetingId, userId);
    const meeting = meetingById(meetingId);
    expect(contactsOf(meeting.groupId!)).toEqual([expect.objectContaining({ email: "pat@example.org" })]);
  });

  it("adds no contact for a close request", async () => {
    const meetingId = await approveRequest(newRequest("Closing Meeting", { submitterEmail: "other@example.org" }, { groupName: "Closing Group" }), userId);
    const close = newRequest("Closing Meeting", { kind: "close", meetingId, submitterEmail: "closer@example.org" });
    await approveRequest(close, userId);
    const groupId = meetingById(meetingId!).groupId!;
    expect(contactsOf(groupId).map((c) => c.email)).toEqual(["other@example.org"]);
  });
});
