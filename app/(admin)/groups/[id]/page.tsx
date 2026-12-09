import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { eq } from "drizzle-orm";
import { requireUser } from "@/lib/auth";
import { db, schema } from "@/lib/db";
import { dayName, formatDateTime, formatTime } from "@/lib/format";
import { GroupForm } from "@/components/group-form";
import { HistoryList } from "@/components/history-list";
import { deleteContactAction, saveContactAction, saveGroupAction } from "../actions";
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
function AreaRecord({ view, syncedAt }: { view: AreaRecordView; syncedAt: string | null }) {
  return (
    <div className="space-y-3">
      {view.name && <p className="font-medium">{view.name}</p>}
      <AreaDetails rows={view.group} />
      {view.meeting.length > 0 && (
        <div className="space-y-3 border-t border-stone-200 pt-3">
          <h3 className="text-xs font-semibold tracking-wide text-stone-500 uppercase">Meeting</h3>
          <AreaDetails rows={view.meeting} />
        </div>
      )}
      <p className="hint">Synced {formatDateTime(syncedAt)}</p>
    </div>
  );
}

function ContactFields({ contact }: { contact?: Contact }) {
  return (
    <div className="grid gap-2 md:grid-cols-3">
      <input name="name" className="input" placeholder="Name" defaultValue={contact?.name ?? ""} required />
      <input name="role" className="input" placeholder="Role (e.g. Intergroup Rep)" defaultValue={contact?.role ?? ""} />
      <input name="email" type="email" className="input" placeholder="Email" defaultValue={contact?.email ?? ""} />
      <input name="phone" type="tel" className="input" placeholder="Phone" defaultValue={contact?.phone ?? ""} />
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
  await requireUser();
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

  return (
    <div className="grid gap-6 lg:grid-cols-[1fr_20rem]">
      <div className="space-y-6">
        <div>
          <Link href="/groups" className="text-sm text-stone-500 hover:underline">
            ← Groups
          </Link>
          <h1 className="mt-1">{group.name}</h1>
          {saved && <p className="mt-2 rounded-md bg-green-50 p-2 text-sm text-green-900">Saved.</p>}
        </div>

        <GroupForm key={group.updatedAt} action={saveGroupAction.bind(null, id)} defaults={group} areaMatch={areaMatch(group)} />

        <section className="card p-0">
          <div className="flex items-center justify-between p-4 pb-2">
            <h2>Meetings ({meetings.length})</h2>
            <Link href="/meetings/new" className="btn">
              Add meeting
            </Link>
          </div>
          <table className="table">
            <tbody>
              {meetings.map(({ meeting, location }) => (
                <tr key={meeting.id} className={meeting.archivedAt ? "opacity-50" : ""}>
                  <td className="whitespace-nowrap">{dayName(meeting.day)}</td>
                  <td className="whitespace-nowrap tabular-nums">{formatTime(meeting.time)}</td>
                  <td>
                    <Link className="link row-link font-semibold" href={`/meetings/${meeting.id}`}>
                      {meeting.name}
                    </Link>
                    {meeting.archivedAt && <span className="badge ml-2">archived</span>}
                  </td>
                  <td className="text-stone-600">{location?.name ?? location?.formattedAddress ?? "Online"}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </section>

        <section id="contacts" className="card space-y-4">
          <div>
            <h2>Intergroup contacts</h2>
            <p className="text-sm text-stone-600">Private. Never published.</p>
          </div>
          {contacts.map((contact) => (
            <details key={contact.id} className="rounded-md border border-stone-200 p-3">
              <summary className="cursor-pointer text-sm">
                <strong>{contact.name}</strong>
                {contact.role && <span className="text-stone-600"> · {contact.role}</span>}
                {contact.email && <span className="text-stone-600"> · {contact.email}</span>}
                {contact.phone && <span className="text-stone-600"> · {contact.phone}</span>}
                {(contact.termStart || contact.termEnd) && (
                  <span className="text-stone-500">
                    {" "}
                    · term {contact.termStart ?? "?"} – {contact.termEnd ?? "?"}
                  </span>
                )}
              </summary>
              <form action={saveContactAction.bind(null, id, contact.id)} className="mt-3 space-y-2">
                <ContactFields contact={contact} />
                <div className="flex gap-2">
                  <button className="btn btn-primary">Save contact</button>
                  <button formAction={deleteContactAction.bind(null, id, contact.id)} className="btn btn-danger">
                    Remove
                  </button>
                </div>
              </form>
            </details>
          ))}
          <form action={saveContactAction.bind(null, id, null)} className="space-y-2 rounded-md bg-stone-50 p-3">
            <h3 className="text-sm font-semibold">Add a contact</h3>
            <ContactFields />
            <button className="btn">Add contact</button>
          </form>
        </section>
      </div>

      <aside className="space-y-4">
        <div className="card text-sm">
          <h2 className="mb-2 text-base">Area Database record</h2>
          {group.areaRecord ? (
            <AreaRecord view={areaRecordView(group.areaRecord)} syncedAt={group.areaSyncedAt} />
          ) : (
            <p className="text-stone-500">
              {group.areaId ? "Not synced yet." : "Add the group's service number to link its Area record."}
            </p>
          )}
        </div>
        <div className="card">
          <h2 className="mb-2 text-base">History</h2>
          <HistoryList entityType="group" entityId={id} />
        </div>
      </aside>
    </div>
  );
}
