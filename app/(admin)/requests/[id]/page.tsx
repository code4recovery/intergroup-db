import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { eq } from "drizzle-orm";
import { requireEditor } from "@/lib/auth";
import { db, schema } from "@/lib/db";
import { formatDateTime } from "@/lib/format";
import { meetingAsRequestData, needsGroup, REQUEST_FIELDS, sameValue } from "@/lib/requests";
import { approveAction, declineAction } from "../actions";

// Admin pages read the session and live data on every request.
export const instant = false;

export const metadata: Metadata = { title: "Request" };

// What approving as submitted can find missing for a new location, as ?missing= keys.
const MISSING: Record<string, string> = {
  address: "an address the map can find",
  locationName: "a location name",
  regionId: "a region",
};

const KIND = { new: "New meeting", change: "Change to a meeting", close: "Meeting has closed" };

export default async function RequestPage({ params, searchParams }: PageProps<"/requests/[id]">) {
  await requireEditor();
  const id = Number((await params).id);
  const { missing } = await searchParams;
  const missingParts = String(missing ?? "")
    .split(",")
    .map((key) => MISSING[key])
    .filter(Boolean);
  const request = db.select().from(schema.requests).where(eq(schema.requests.id, id)).get();
  if (!request) notFound();
  const reviewer = request.reviewedBy ? db.select().from(schema.users).where(eq(schema.users.id, request.reviewedBy)).get() : null;
  const meeting = request.meetingId ? db.select().from(schema.meetings).where(eq(schema.meetings.id, request.meetingId)).get() : null;
  const current = request.meetingId ? meetingAsRequestData(request.meetingId) : {};
  const groupMissing = needsGroup(request);
  // Approve was clicked without a group: the warning becomes an error.
  const triedApprove = String(missing ?? "").split(",").includes("groupName");
  const show = (f: (typeof REQUEST_FIELDS)[number], v: unknown) =>
    v == null || v === "" || (Array.isArray(v) && !v.length) ? <span className="text-stone-400">—</span> : f.format ? f.format(v) : String(v);

  const rows = REQUEST_FIELDS.filter((f) => request.data[f.key] !== undefined || (request.kind !== "new" && current[f.key] != null));

  return (
    <div className="max-w-4xl space-y-4">
      <Link href="/requests" className="text-sm text-stone-500 hover:underline">
        ← Requests
      </Link>
      <div className="flex flex-wrap items-baseline gap-3">
        <h1>
          #{request.id}: {KIND[request.kind]}
        </h1>
        <span className="badge">{request.status}</span>
      </div>
      <div className="card space-y-1 text-sm">
        <p>
          From <strong>{request.submitterName ?? "(no name)"}</strong>{" "}
          {request.submitterEmail && (
            <a className="link" href={`mailto:${request.submitterEmail}`}>
              {request.submitterEmail}
            </a>
          )}{" "}
          on {formatDateTime(request.createdAt)}
        </p>
        {meeting && (
          <p>
            Meeting:{" "}
            <Link className="link" href={`/meetings/${meeting.id}`}>
              {meeting.name}
            </Link>
            {meeting.archivedAt && <span className="badge ml-2">archived</span>}
          </p>
        )}
        {request.message && <p className="whitespace-pre-line rounded-md bg-stone-50 p-2">{request.message}</p>}
        {request.status !== "pending" && (
          <p className="text-stone-600">
            {request.status === "approved" ? "Approved" : "Declined"} by {reviewer?.name ?? reviewer?.email} on {formatDateTime(request.reviewedAt)}
            {request.reviewNote && ` — ${request.reviewNote}`}
          </p>
        )}
      </div>

      {request.kind === "close" ? (
        <div className="card text-sm">Approving will archive this meeting. It will be hidden from the public list and can be restored later.</div>
      ) : (
        <div className="card overflow-x-auto p-0">
          <table className="table">
            <thead>
              <tr>
                <th>Field</th>
                {request.kind === "change" && <th>Now</th>}
                <th>{request.kind === "change" ? "Requested" : "Value"}</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((f) => {
                const proposed = request.data[f.key];
                const changed = proposed !== undefined && !sameValue(proposed, current[f.key]);
                return (
                  <tr key={f.key} className={changed && request.kind === "change" ? "bg-amber-50" : ""}>
                    <td className="font-medium text-stone-600">{f.label}</td>
                    {request.kind === "change" && <td className={changed ? "text-red-700 line-through" : ""}>{show(f, current[f.key])}</td>}
                    <td className={changed && request.kind === "change" ? "text-green-800" : ""}>
                      {proposed === undefined ? <span className="text-stone-400">no change</span> : show(f, proposed)}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}

      {request.status === "pending" && groupMissing && (
        <p className={`alert ${triedApprove ? "alert-error" : "alert-warning"}`}>
          This meeting has no group yet. Use Edit, then approve to pick one or add a new one:{" "}
          {request.submitterName ?? request.submitterEmail ?? "the person who sent the request"} will be added as its contact.
        </p>
      )}
      {request.status === "pending" && missingParts.length > 0 && (
        <p className="alert alert-error">
          This request adds a new location, which needs {listParts(missingParts)}. Use Edit, then approve to add{" "}
          {missingParts.length > 1 ? "them" : "it"}.
        </p>
      )}
      {request.status === "pending" && (
        <div className="card flex flex-wrap items-start gap-3">
          <form action={approveAction.bind(null, id)}>
            <button className="btn btn-primary">Approve</button>
          </form>
          {request.kind !== "close" && (
            <Link href={`/requests/${id}/edit`} className="btn">
              Edit, then approve
            </Link>
          )}
          <form action={declineAction.bind(null, id)} className="ml-auto flex gap-2">
            <input name="note" className="input" placeholder="Reason (optional, internal)" />
            <button className="btn btn-danger">Decline</button>
          </form>
        </div>
      )}
    </div>
  );
}

const listParts = (parts: string[]) => (parts.length < 3 ? parts.join(" and ") : `${parts.slice(0, -1).join(", ")} and ${parts.at(-1)}`);
