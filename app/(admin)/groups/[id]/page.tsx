import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { desc, eq } from "drizzle-orm";
import { requireUser } from "@/lib/auth";
import { db, schema } from "@/lib/db";
import { canChangeVisit, canEdit } from "@/lib/roles";
import { dayName, demoMeetingUrl, formatDate, formatDateTime, formatTime, today } from "@/lib/format";
import { cleanPhone } from "@/lib/normalize";
import { GroupForm } from "@/components/group-form";
import { Panel } from "@/components/panel";
import { ArchiveButton } from "@/components/archive-button";
import { HistoryList } from "@/components/history-list";
import { deleteContactAction, deleteVisitAction, saveContactAction, saveGroupAction, saveVisitAction } from "../actions";
import type { Contact } from "@/lib/data";
import { AREA_FIELDS, areaRecordView, findAreaGroup, type AreaRecordRow, type AreaRecordView, type AreaSuggestion } from "@/lib/area";

// Admin pages read the session and live data on every request.
export const instant = false;

export const metadata: Metadata = { title: "Group" };

/** The Area group for the saved service number: from today's import, or else the record saved on the group. */
function areaMatch(group: typeof schema.groups.$inferSelect): AreaSuggestion | null {
  const found = findAreaGroup(group.areaId);
  if (found) return { serviceNumber: found.serviceNumber, name: found.name, city: found.city };
  const name = group.areaRecord?.[AREA_FIELDS.name];
  if (!group.areaId || typeof name !== "string") return null;
  const city = group.areaRecord?.[AREA_FIELDS.city];
  return { serviceNumber: group.areaId, name, city: typeof city === "string" ? city : null };
}

function AreaDetails({ rows }: { rows: AreaRecordRow[] }) {
  return (
    <dl className="space-y-3">
      {rows.map((row) => (
        <div key={row[0][0]} className={row.length > 1 ? "grid grid-cols-2 gap-3" : undefined}>
          {row.map(([label, value]) => (
            <div key={label}>
              <dt className="text-xs text-stone-500">{label}</dt>
              <dd className="whitespace-pre-line">{value}</dd>
            </div>
          ))}
        </div>
      ))}
    </dl>
  );
}

/** The group's record in the Area Database: its name, then the group's details, then its meeting. */
function AreaRecord({ view }: { view: AreaRecordView }) {
  return (
    <div className="space-y-3">
      {view.name && <p className="font-medium">{view.name}</p>}
      <AreaDetails rows={[...view.group, ...view.meeting]} />
    </div>
  );
}

/** An envelope, drawn like ExternalLinkIcon. */
function EmailIcon() {
  return (
    <svg aria-hidden="true" viewBox="0 0 24 24" className="h-4 w-4" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round">
      <rect x="3" y="5" width="18" height="14" rx="2" />
      <path d="M3 7l9 6 9-6" />
    </svg>
  );
}

function ContactSummary({ contact }: { contact: Contact }) {
  return (
    <>
      <strong>{contact.name}</strong>
      {contact.role && <span className="text-stone-600"> · {contact.role}</span>}
      {contact.email && <span className="text-stone-600"> · {contact.email}</span>}
      {contact.phone && <span className="text-stone-600"> · {cleanPhone(contact.phone)}</span>}
      {(contact.termStart || contact.termEnd) && (
        <span className="text-stone-500">
          {" "}
          · term {contact.termStart ?? "?"} – {contact.termEnd ?? "?"}
        </span>
      )}
    </>
  );
}

/** The group's details for people who can't edit them. */
function GroupDetails({ group }: { group: typeof schema.groups.$inferSelect }) {
  const rows = [
    ["Intergroup ID", group.intergroupId],
    ["GSO / Area service number", group.areaId],
    ["Group notes", group.notes],
  ];
  return (
    <dl className="card space-y-3 text-sm">
      {rows.map(([label, value]) => (
        <div key={label}>
          <dt className="text-xs text-stone-500">{label}</dt>
          <dd className="whitespace-pre-line">{value ?? "—"}</dd>
        </div>
      ))}
    </dl>
  );
}

function VisitFields({ visit, latest }: { visit?: typeof schema.visits.$inferSelect; latest: string }) {
  return (
    <div className="space-y-2">
      <label className="flex items-center gap-2 text-xs text-stone-600">
        Date
        <input name="visitedOn" type="date" className="input w-auto" defaultValue={visit?.visitedOn ?? latest} max={latest} required />
      </label>
      <textarea name="notes" className="input" rows={3} placeholder="Notes" aria-label="Notes" defaultValue={visit?.notes ?? ""} />
    </div>
  );
}

function ContactFields({ contact }: { contact?: Contact }) {
  return (
    <div className="grid gap-2 md:grid-cols-3">
      <input name="name" className="input" placeholder="Name" defaultValue={contact?.name ?? ""} required />
      <input name="role" className="input" placeholder="Role (e.g. Intergroup Rep)" defaultValue={contact?.role ?? ""} />
      <input name="email" type="email" className="input" placeholder="Email" defaultValue={contact?.email ?? ""} />
      <input name="phone" type="tel" className="input" placeholder="Phone" defaultValue={cleanPhone(contact?.phone) ?? ""} />
      <label className="flex items-center gap-2 text-xs text-stone-600">
        Term from
        <input name="termStart" type="date" className="input" defaultValue={contact?.termStart ?? ""} />
      </label>
      <label className="flex items-center gap-2 text-xs text-stone-600">
        to
        <input name="termEnd" type="date" className="input" defaultValue={contact?.termEnd ?? ""} />
      </label>
      <input name="notes" className="input md:col-span-3" placeholder="Notes" defaultValue={contact?.notes ?? ""} />
    </div>
  );
}

export default async function GroupPage({ params, searchParams }: PageProps<"/groups/[id]">) {
  const user = await requireUser();
  const editor = canEdit(user);
  const id = Number((await params).id);
  const { saved } = await searchParams;
  const group = db.select().from(schema.groups).where(eq(schema.groups.id, id)).get();
  if (!group) notFound();
  const meetings = db
    .select({ meeting: schema.meetings, location: schema.locations })
    .from(schema.meetings)
    .leftJoin(schema.locations, eq(schema.locations.id, schema.meetings.locationId))
    .where(eq(schema.meetings.groupId, id))
    .all()
    .sort((a, b) => (a.meeting.day ?? 7) - (b.meeting.day ?? 7) || (a.meeting.time ?? "").localeCompare(b.meeting.time ?? ""));
  const contacts = db.select().from(schema.contacts).where(eq(schema.contacts.groupId, id)).orderBy(schema.contacts.name).all();
  const visits = db
    .select({ visit: schema.visits, visitor: { name: schema.users.name, email: schema.users.email } })
    .from(schema.visits)
    .innerJoin(schema.users, eq(schema.users.id, schema.visits.userId))
    .where(eq(schema.visits.groupId, id))
    .orderBy(desc(schema.visits.visitedOn), desc(schema.visits.id))
    .all();
  const latest = today();
  const emails = [...new Set(contacts.map((c) => c.email).filter((e): e is string => !!e))];

  return (
    <div className="grid gap-6 lg:grid-cols-[1fr_20rem]">
      <div className="space-y-6">
        <div>
          <Link href="/groups" className="text-sm text-stone-500 hover:underline">
            ← Groups
          </Link>
          <h1 className="mt-1">{group.name}</h1>
          {saved && <p className="mt-2 alert alert-success">Saved.</p>}
        </div>

        {editor ? (
          <GroupForm key={group.updatedAt} action={saveGroupAction.bind(null, id)} defaults={group} areaMatch={areaMatch(group)} />
        ) : (
          <GroupDetails group={group} />
        )}

        <Panel
          title="Meetings"
          count={meetings.length}
          bodyClassName=""
          actions={
            editor && (
              <Link href="/meetings/new" className="btn">
                Add meeting
              </Link>
            )
          }
        >
          <table className="table">
            <thead>
              <tr>
                <th>Day</th>
                <th>Time</th>
                <th>Name</th>
                <th>Location</th>
              </tr>
            </thead>
            <tbody>
              {meetings.map(({ meeting, location }) => (
                <tr key={meeting.id} className={meeting.archivedAt ? "opacity-50" : ""}>
                  <td className="whitespace-nowrap">{dayName(meeting.day)}</td>
                  <td className="whitespace-nowrap tabular-nums">{formatTime(meeting.time)}</td>
                  <td>
                    <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
                      {editor ? (
                        <Link className="link row-link font-semibold" href={`/meetings/${meeting.id}`}>
                          {meeting.name}
                        </Link>
                      ) : meeting.archivedAt ? (
                        <span className="font-semibold">{meeting.name}</span>
                      ) : (
                        // The meeting's own page is an edit form, so others get its public page.
                        <a className="link row-link font-semibold" href={demoMeetingUrl(meeting.slug)} target="_blank" rel="noopener noreferrer">
                          {meeting.name}
                          <span className="sr-only"> (opens in a new window)</span>
                        </a>
                      )}
                      {meeting.types.includes("W") && <span className="badge">Women</span>}
                      {meeting.types.includes("M") && <span className="badge">Men</span>}
                      {meeting.archivedAt && <span className="badge">Archived</span>}
                    </div>
                  </td>
                  <td className="text-stone-600">
                    {location?.name ?? location?.formattedAddress ?? "Online"}
                    {!editor && location?.name && <div className="text-xs text-stone-500">{location.formattedAddress}</div>}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </Panel>

        <Panel id="visits" title="Outreach visits" count={visits.length} bodyClassName="space-y-4 p-5">
          <p className="text-sm text-stone-600">Private. Never published.</p>
          {visits.map(({ visit, visitor }) => (
            <div key={visit.id} className="rounded-md border border-stone-200 p-3 text-sm">
              <p>
                <strong>{formatDate(visit.visitedOn)}</strong>
                <span className="text-stone-600"> · {visitor.name ?? visitor.email}</span>
              </p>
              {visit.notes && <p className="mt-1 whitespace-pre-line">{visit.notes}</p>}
              {canChangeVisit(user, visit) && (
                // Keyed by the last save, so the form closes once a change is saved.
                <details key={visit.updatedAt} className="mt-2">
                  <summary className="cursor-pointer text-stone-600">Edit</summary>
                  <form action={saveVisitAction.bind(null, id, visit.id)} className="mt-3 space-y-2">
                    <VisitFields visit={visit} latest={latest} />
                    <div className="flex justify-between gap-2">
                      <button className="btn btn-primary">Save visit</button>
                      <ArchiveButton label="Remove" pendingLabel="Removing…" icon="delete" formAction={deleteVisitAction.bind(null, id, visit.id)} />
                    </div>
                  </form>
                </details>
              )}
            </div>
          ))}
          <form action={saveVisitAction.bind(null, id, null)} className="space-y-2 rounded-md bg-stone-50 p-3">
            <h3 className="text-sm font-semibold">Log a visit</h3>
            <VisitFields latest={latest} />
            <button className="btn">Log visit</button>
          </form>
        </Panel>

        <Panel
          id="contacts"
          title="Group contacts"
          bodyClassName="space-y-4 p-5"
          actions={
            emails.length > 0 && (
              <a href={`mailto:${emails.join(",")}`} className="btn">
                <EmailIcon />
                Email {emails.length === 1 ? "contact" : "contacts"}
              </a>
            )
          }
        >
          <p className="text-sm text-stone-600">Private. Never published.</p>
          {contacts.map((contact) =>
            !editor ? (
              <div key={contact.id} className="rounded-md border border-stone-200 p-3 text-sm">
                <ContactSummary contact={contact} />
                {contact.notes && <p className="mt-1 whitespace-pre-line text-stone-600">{contact.notes}</p>}
              </div>
            ) : (
              <details key={contact.id} className="rounded-md border border-stone-200 p-3">
                <summary className="cursor-pointer text-sm">
                  <ContactSummary contact={contact} />
                </summary>
                <form action={saveContactAction.bind(null, id, contact.id)} className="mt-3 space-y-2">
                  <ContactFields contact={contact} />
                  <div className="flex justify-between gap-2">
                    <button className="btn btn-primary">Save contact</button>
                    <ArchiveButton label="Remove" pendingLabel="Removing…" icon="delete" formAction={deleteContactAction.bind(null, id, contact.id)} />
                  </div>
                </form>
              </details>
            ),
          )}
          <form action={saveContactAction.bind(null, id, null)} className="space-y-2 rounded-md bg-stone-50 p-3">
            <h3 className="text-sm font-semibold">Add a contact</h3>
            <ContactFields />
            <button className="btn">Add contact</button>
          </form>
        </Panel>
      </div>

      <aside className="space-y-4">
        <Panel
          title="Area record"
          compact
          className="text-sm"
          footer={group.areaRecord && group.areaSyncedAt ? `Synced ${formatDateTime(group.areaSyncedAt)}` : undefined}
        >
          {group.areaRecord ? (
            <AreaRecord view={areaRecordView(group.areaRecord)} />
          ) : (
            <p className="text-stone-500">
              {group.areaId ? "Not synced yet." : !editor ? "No service number yet." : "Add the group's service number to link its Area record."}
            </p>
          )}
        </Panel>
        {editor && (
          <Panel title="History" compact>
            <HistoryList entityType="group" entityId={id} />
          </Panel>
        )}
      </aside>
    </div>
  );
}
