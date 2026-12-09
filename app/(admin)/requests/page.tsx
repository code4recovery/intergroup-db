import type { Metadata } from "next";
import Link from "next/link";
import { desc, eq } from "drizzle-orm";
import { requireUser } from "@/lib/auth";
import { db, schema } from "@/lib/db";
import { formatDateTime } from "@/lib/format";
import { pageOf, pageOfIds } from "@/lib/paging";
import { InfiniteRows } from "@/components/infinite-rows";
import { ExternalLinkIcon } from "@/components/external-link-icon";

// Admin pages read the session and live data on every request.
export const instant = false;

export const metadata: Metadata = { title: "Requests" };

const KIND = { new: "New meeting", change: "Change", close: "Closed" };
const STATUSES = ["pending", "approved", "declined"] as const;

type Status = (typeof STATUSES)[number];

/** Requests with this status (all when null): oldest first while pending, newest first after. */
function findRequests(status: Status | null) {
  return db
    .select({ request: schema.requests, meeting: schema.meetings })
    .from(schema.requests)
    .leftJoin(schema.meetings, eq(schema.meetings.id, schema.requests.meetingId))
    .where(status ? eq(schema.requests.status, status) : undefined)
    .orderBy(status === "pending" ? schema.requests.id : desc(schema.requests.id))
    .all();
}

function RequestRow({ row: { request, meeting } }: { row: ReturnType<typeof findRequests>[number] }) {
  return (
    <tr>
      <td>
        <Link className="link" href={`/requests/${request.id}`}>
          #{request.id}
        </Link>
      </td>
      <td>{KIND[request.kind]}</td>
      <td>
        <Link className="link row-link font-semibold" href={`/requests/${request.id}`}>
          {request.data.name ?? meeting?.name ?? "—"}
        </Link>
      </td>
      <td className="text-stone-600">
        {request.submitterName} {request.submitterEmail && <span className="text-xs">&lt;{request.submitterEmail}&gt;</span>}
      </td>
      <td className="whitespace-nowrap text-stone-600">{formatDateTime(request.createdAt)}</td>
    </tr>
  );
}

export default async function RequestsPage({ searchParams }: PageProps<"/requests">) {
  await requireUser();
  const params = await searchParams;
  const status = STATUSES.find((s) => s === params.status) ?? "pending";
  const rows = findRequests(status);

  const ids = rows.map((row) => row.request.id);
  async function loadMore(offset: number) {
    "use server";
    await requireUser();
    return pageOfIds(ids, offset, findRequests(null), (row) => row.request.id, (row) => <RequestRow key={row.request.id} row={row} />);
  }
  const first = pageOf(rows, 0, (row) => <RequestRow key={row.request.id} row={row} />);

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <h1>Requests</h1>
        <a href="/submit" className="btn" target="_blank" rel="noopener noreferrer">
          Open the public form
          <ExternalLinkIcon />
          <span className="sr-only">(opens in a new window)</span>
        </a>
      </div>
      {params.done && <p className="rounded-md bg-green-50 p-2 text-sm text-green-900">Request #{params.done} is done.</p>}
      <nav className="segmented" aria-label="Request status">
        {STATUSES.map((s) => (
          <Link
            key={s}
            href={`/requests?status=${s}`}
            className={`btn ${s === status ? "btn-primary" : ""}`}
            aria-current={s === status ? "page" : undefined}
          >
            {s[0].toUpperCase() + s.slice(1)}
          </Link>
        ))}
      </nav>
      {rows.length === 0 ? (
        <p className="text-sm text-stone-500">No {status} requests.</p>
      ) : (
        <div className="card overflow-x-auto p-0">
          <table className="table">
            <thead>
              <tr>
                <th>#</th>
                <th>Type</th>
                <th>Meeting</th>
                <th>From</th>
                <th>Received</th>
              </tr>
            </thead>
            <InfiniteRows key={status} next={first.next} loadMore={loadMore} colSpan={5}>
              {first.rows}
            </InfiniteRows>
          </table>
        </div>
      )}
    </div>
  );
}
