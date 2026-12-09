import { eq } from "drizzle-orm";
import { describe, expect, it } from "vitest";
import { db, schema } from "@/lib/db";
import { areaRecordView, areaSyncDue, findAreaGroup, formatAreaValue, searchAreaGroups, storeAreaRecords, type AreaRecord } from "@/lib/area";
import { saveGroup } from "@/lib/data";

const record = (fields: Record<string, unknown>): AreaRecord => ({ id: `rec${Math.random()}`, fields });
const records = [
  record({ "Group ID": "000111111", "Group Name": "Up the Creek Group", "Group City": "Los Gatos", District: "40 Santa Clara South", "Group Status": ["Active"] }),
  record({ "Group ID": "000222222", "Group Name": "Grupo Esperanza", "Group City": "San Jose", District: "17 Spanish South", "Group Status": ["Unknown"] }),
  record({ "Group ID": "333333", "Group Name": "Unpadded Group", "Group City": "Palo Alto", District: "04 Santa Clara North", "Group Status": ["New"] }),
  record({ "Group ID": "000444444", "Group Name": "Closed Down Group", "Group City": "San Jose", District: "40 Santa Clara South", "Group Status": ["Inactive", "Merged"] }),
  record({ "Group ID": "000555555", "Group Name": "Faraway Group", "Group City": "San Francisco", District: "06 San Francisco", "Group Status": ["Active"] }),
  record({ "Group ID": "Not Applicable", "Group Name": "No Number Group", District: "40 Santa Clara South", "Group Status": ["Active"] }),
  // The same number twice: the Active record wins.
  record({ "Group ID": "000666666", "Group Name": "Old Name", "Group City": "Gilroy", District: "40 Santa Clara South", "Group Status": ["Unknown"] }),
  record({ "Group ID": "000666666", "Group Name": "Current Name", "Group City": "Gilroy", District: "40 Santa Clara South", "Group Status": ["Active"] }),
];

describe("Area import", () => {
  it("keeps groups in districts 04, 40 and 17 that aren't inactive", () => {
    const userGroup = db.insert(schema.groups).values({ name: "Linked Group", areaId: "000111111" }).returning().get();
    expect(storeAreaRecords(records)).toEqual({ imported: 4, linked: 1 });
    const numbers = db.select().from(schema.areaGroups).all().map((g) => g.serviceNumber).sort();
    expect(numbers).toEqual(["000111111", "000222222", "000333333", "000666666"]);
    expect(findAreaGroup("000666666")?.name).toBe("Current Name");
    const linked = db.select().from(schema.groups).where(eq(schema.groups.id, userGroup.id)).get();
    expect(linked?.areaRecord).toMatchObject({ "Group Name": "Up the Creek Group" });
    expect(areaSyncDue()).toBe(false);
  });

  it("replaces the previous import", () => {
    storeAreaRecords(records.slice(0, 1));
    expect(db.select().from(schema.areaGroups).all()).toHaveLength(1);
    storeAreaRecords(records);
  });

  it("searches name, city and number", () => {
    expect(searchAreaGroups("creek").map((g) => g.name)).toEqual(["Up the Creek Group"]);
    expect(searchAreaGroups("san jose").map((g) => g.name)).toEqual(["Grupo Esperanza"]);
    expect(searchAreaGroups("333").map((g) => g.serviceNumber)).toEqual(["000333333"]);
    expect(searchAreaGroups("group los").map((g) => g.name)).toEqual(["Up the Creek Group"]);
    expect(searchAreaGroups("faraway")).toEqual([]);
    expect(searchAreaGroups("  ")).toEqual([]);
  });

  it("links a group's Area record as soon as its number is saved", async () => {
    const userId = db.insert(schema.users).values({ email: "area-test@example.org", role: "admin" }).returning().get().id;
    const form = new FormData();
    form.set("name", "Newly Linked Group");
    form.set("areaId", "222222");
    const id = await saveGroup(null, form, userId);
    const group = db.select().from(schema.groups).where(eq(schema.groups.id, id)).get();
    expect(group?.areaId).toBe("000222222");
    expect(group?.areaRecord).toMatchObject({ "Group Name": "Grupo Esperanza" });
  });
});

describe("Area record view", () => {
  it("formats dates as Feb 25, 2022", () => {
    expect(formatAreaValue("2022-02-25")).toBe("Feb 25, 2022");
    // Timestamps are the day it was in California (this is Feb 24 there).
    expect(formatAreaValue("2022-02-25T02:31:29.000Z")).toBe("Feb 24, 2022");
    expect(formatAreaValue(["Active", "New"])).toBe("Active, New");
    expect(formatAreaValue("7:00 PM")).toBe("7:00 PM");
  });

  it("puts the name first, group details next and the meeting last", () => {
    const view = areaRecordView({
      "Meeting Time": "7:00 PM",
      "Group Address": "25 N 14th St",
      "Group Location": "Trinity Presbyterian Church",
      "Member(s) Linked": ["recNVPW0YUcJeVuri"],
      "Group Name": "Grupo Un Dia A La Vez",
      "Group Status": ["Active"],
      "Group Zip": "95116",
      "Group City": "San Jose",
      "Group State": "CA",
      "Group ID": "000028528",
      "Group Start": "2016-04-10",
      FNV: "719267",
      Members: "15",
      District: "17 Spanish South",
      "Sub District": "002",
      "Meeting Day": ["Daily"],
      "Something New": "x",
    });
    expect(view.name).toBe("Grupo Un Dia A La Vez");
    expect(view.group).toEqual([
      [["Service number", "000028528"], ["FNV", "719267"]],
      [["Group Status", "Active"]],
      [["District", "17 Spanish South"], ["Sub District", "002"]],
      // A pair with only one value is a row of one.
      [["Group Start", "Apr 10, 2016"]],
      [["Something New", "x"]],
    ]);
    expect(view.meeting).toEqual([
      [["Meeting Day", "Daily"], ["Meeting Time", "7:00 PM"]],
      [["Group Location", "Trinity Presbyterian Church\n25 N 14th St, San Jose, CA 95116"]],
    ]);
  });
});
