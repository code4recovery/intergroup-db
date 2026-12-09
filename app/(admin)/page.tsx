import Link from "next/link";
import { eq, isNull, sql } from "drizzle-orm";
import { requireUser } from "@/lib/auth";
import { db, schema } from "@/lib/db";
import { HistoryList } from "@/components/history-list";

// Admin pages read the session and live data on every request.
export const instant = false;

export default async function Dashboard() {
  await requireUser();
  const count = (table: typeof schema.meetings | typeof schema.groups | typeof schema.locations) =>
    db.select({ n: sql<number>`count(*)` }).from(table).get()!.n;
  const active = db.select({ n: sql<number>`count(*)` }).from(schema.meetings).where(isNull(schema.meetings.archivedAt)).get()!.n;
  const pending = db.select({ n: sql<number>`count(*)` }).from(schema.requests).where(eq(schema.requests.status, "pending")).get()!.n;

  const stats = [
    { label: "Active meetings", value: active, href: "/meetings" },
    { label: "Groups", value: count(schema.groups), href: "/groups" },
    { label: "Locations", value: count(schema.locations), href: "/locations" },
    { label: "Pending requests", value: pending, href: "/requests" },
  ];

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <h1>Dashboard</h1>
        <Link href="/meetings/new" className="btn btn-primary">
          Add meeting
        </Link>
      </div>
      <div className="grid grid-cols-2 gap-4 md:grid-cols-4">
        {stats.map((s) => (
          <Link key={s.label} href={s.href} className="card hover:border-stone-300">
            <div className="text-3xl font-semibold tabular-nums">{s.value}</div>
            <div className="text-sm text-stone-600">{s.label}</div>
          </Link>
        ))}
      </div>
      <section className="card">
        <h2 className="mb-2">Recent changes</h2>
        <HistoryList limit={15} showEntity hideBulkChanges />
      </section>
    </div>
  );
}
