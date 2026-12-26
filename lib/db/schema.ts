import { sql } from "drizzle-orm";
import { ROLES } from "../roles";
import {
  integer,
  real,
  sqliteTable,
  text,
  uniqueIndex,
  index,
  type AnySQLiteColumn,
} from "drizzle-orm/sqlite-core";

const timestamps = {
  createdAt: text("created_at").notNull().default(sql`(datetime('now'))`),
  updatedAt: text("updated_at").notNull().default(sql`(datetime('now'))`),
};

// --- people who can sign in ---------------------------------------------

export const users = sqliteTable("users", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  email: text("email").notNull().unique(),
  name: text("name"),
  role: text("role", { enum: ROLES }).notNull().default("editor"),
  lastLoginAt: text("last_login_at"),
  /** When the user was deleted (soft: the row and its history stay, but they can't sign in). */
  deletedAt: text("deleted_at"),
  ...timestamps,
});

export const loginTokens = sqliteTable("login_tokens", {
  tokenHash: text("token_hash").primaryKey(),
  userId: integer("user_id").notNull().references(() => users.id, { onDelete: "cascade" }),
  expiresAt: text("expires_at").notNull(),
  usedAt: text("used_at"),
});

export const sessions = sqliteTable("sessions", {
  idHash: text("id_hash").primaryKey(),
  userId: integer("user_id").notNull().references(() => users.id, { onDelete: "cascade" }),
  expiresAt: text("expires_at").notNull(),
  createdAt: text("created_at").notNull().default(sql`(datetime('now'))`),
});

// --- meeting data ----------------------------------------------------------

export const regions = sqliteTable(
  "regions",
  {
    id: integer("id").primaryKey({ autoIncrement: true }),
    name: text("name").notNull(),
    parentId: integer("parent_id").references((): AnySQLiteColumn => regions.id),
  },
  (t) => [uniqueIndex("regions_name_parent").on(t.name, t.parentId)],
);

export const groups = sqliteTable("groups", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  name: text("name").notNull().unique(),
  notes: text("notes"), // public: published as group_notes
  intergroupId: text("intergroup_id"), // e.g. id70951 from the sheet
  areaId: text("area_id"), // GSO / Area database service number, used to link Airtable records
  areaRecord: text("area_record", { mode: "json" }).$type<Record<string, unknown>>(),
  areaSyncedAt: text("area_synced_at"),
  archivedAt: text("archived_at"),
  ...timestamps,
});

// Groups in the Area Database (Airtable) that aren't marked Inactive, refreshed daily by lib/area.ts.
// Suggested in the group form's service number field. Private: never published.
export const areaGroups = sqliteTable("area_groups", {
  serviceNumber: text("service_number").primaryKey(), // nine digits, zero-padded
  name: text("name").notNull(),
  city: text("city"),
  district: text("district"),
  status: text("status"), // e.g. "Active", "Unknown", "New"
  record: text("record", { mode: "json" }).notNull().$type<Record<string, unknown>>(),
  syncedAt: text("synced_at").notNull(),
});

// Private: never published.
export const contacts = sqliteTable(
  "contacts",
  {
    id: integer("id").primaryKey({ autoIncrement: true }),
    groupId: integer("group_id").notNull().references(() => groups.id, { onDelete: "cascade" }),
    name: text("name").notNull(),
    role: text("role"), // e.g. Intergroup Rep, Alternate
    email: text("email"),
    phone: text("phone"),
    termStart: text("term_start"),
    termEnd: text("term_end"),
    notes: text("notes"),
    ...timestamps,
  },
  (t) => [index("contacts_group").on(t.groupId)],
);

// Outreach committee visits to groups. Private: never published.
export const visits = sqliteTable(
  "visits",
  {
    id: integer("id").primaryKey({ autoIncrement: true }),
    groupId: integer("group_id").notNull().references(() => groups.id, { onDelete: "cascade" }),
    userId: integer("user_id").notNull().references(() => users.id), // who logged it
    visitedOn: text("visited_on").notNull(), // YYYY-MM-DD, local
    notes: text("notes"),
    ...timestamps,
  },
  (t) => [index("visits_group").on(t.groupId)],
);

export const locations = sqliteTable("locations", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  name: text("name"),
  formattedAddress: text("formatted_address").notNull().unique(),
  // The map pin. Staff can drag it up to MAX_PIN_DISTANCE from where the address puts it.
  latitude: real("latitude"),
  longitude: real("longitude"),
  // Where the address puts it, from the last lookup: the center of the pin's allowed area.
  geocodedLatitude: real("geocoded_latitude"),
  geocodedLongitude: real("geocoded_longitude"),
  regionId: integer("region_id").references(() => regions.id),
  notes: text("notes"), // published as location_notes
  ...timestamps,
});

export const meetings = sqliteTable(
  "meetings",
  {
    id: integer("id").primaryKey({ autoIncrement: true }),
    slug: text("slug").notNull().unique(),
    name: text("name").notNull(),
    day: integer("day"), // 0 = Sunday … 6 = Saturday; null = by appointment
    time: text("time"), // HH:MM, 24h
    endTime: text("end_time"),
    types: text("types", { mode: "json" }).$type<string[]>().notNull().default(sql`'[]'`),
    notes: text("notes"),
    groupId: integer("group_id").references(() => groups.id),
    // In person: a saved location. Online only: no location, an approximate city address instead.
    locationId: integer("location_id").references(() => locations.id),
    approximateAddress: text("approximate_address"),
    latitude: real("latitude"),
    longitude: real("longitude"),
    regionId: integer("region_id").references(() => regions.id),
    conferenceUrl: text("conference_url"),
    conferenceUrlNotes: text("conference_url_notes"),
    conferencePhone: text("conference_phone"),
    conferencePhoneNotes: text("conference_phone_notes"),
    website: text("website"),
    email: text("email"),
    venmo: text("venmo"),
    paypal: text("paypal"),
    square: text("square"),
    archivedAt: text("archived_at"),
    ...timestamps,
  },
  (t) => [
    index("meetings_group").on(t.groupId),
    index("meetings_location").on(t.locationId),
    index("meetings_day").on(t.day),
  ],
);

// --- workflow ----------------------------------------------------------------

export type RequestData = Partial<{
  name: string;
  day: number | null;
  time: string | null;
  endTime: string | null;
  types: string[];
  notes: string | null;
  groupName: string | null;
  attendance: "in_person" | "hybrid" | "online";
  locationName: string | null;
  address: string | null; // in person / hybrid
  city: string | null; // online only, e.g. "San Jose, CA, USA"
  locationNotes: string | null;
  conferenceUrl: string | null;
  conferenceUrlNotes: string | null;
  conferencePhone: string | null;
  conferencePhoneNotes: string | null;
  website: string | null;
  email: string | null;
  venmo: string | null;
  paypal: string | null;
}>;

export const requests = sqliteTable("requests", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  kind: text("kind", { enum: ["new", "change", "close"] }).notNull(),
  meetingId: integer("meeting_id").references(() => meetings.id),
  data: text("data", { mode: "json" }).$type<RequestData>().notNull(),
  message: text("message"),
  submitterName: text("submitter_name"),
  submitterEmail: text("submitter_email"),
  status: text("status", { enum: ["pending", "approved", "declined"] }).notNull().default("pending"),
  reviewedBy: integer("reviewed_by").references(() => users.id),
  reviewedAt: text("reviewed_at"),
  reviewNote: text("review_note"),
  createdAt: text("created_at").notNull().default(sql`(datetime('now'))`),
});

export type Diff = Record<string, [unknown, unknown]>;

export const changes = sqliteTable(
  "changes",
  {
    id: integer("id").primaryKey({ autoIncrement: true }),
    userId: integer("user_id").references(() => users.id),
    entityType: text("entity_type", {
      enum: ["meeting", "group", "location", "contact", "visit", "request", "user"],
    }).notNull(),
    entityId: integer("entity_id").notNull(),
    action: text("action").notNull(), // create, update, archive, restore, delete, import, approve, decline
    diff: text("diff", { mode: "json" }).$type<Diff>(),
    requestId: integer("request_id"),
    createdAt: text("created_at").notNull().default(sql`(datetime('now'))`),
  },
  (t) => [index("changes_entity").on(t.entityType, t.entityId), index("changes_created").on(t.createdAt)],
);
