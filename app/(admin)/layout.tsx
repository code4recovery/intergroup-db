import { Suspense } from "react";
import { eq, sql } from "drizzle-orm";
import { getUser } from "@/lib/auth";
import { pdfUrl } from "@/lib/format";
import { db, schema } from "@/lib/db";
import { AccountMenu } from "@/components/account-menu";
import { AdminHeader } from "@/components/admin-header";
import { signOutAction } from "./actions";

async function PendingCount() {
  const user = await getUser();
  if (!user) return null;
  const n = db
    .select({ n: sql<number>`count(*)` })
    .from(schema.requests)
    .where(eq(schema.requests.status, "pending"))
    .get()!.n;
  return n ? <span className="ml-1.5 rounded-full bg-primary-soft px-1.5 text-xs font-semibold text-on-primary-soft">{n}</span> : null;
}

async function UserMenu() {
  const user = await getUser();
  if (!user) return null;
  return <AccountMenu label={user.name ?? user.email} isAdmin={user.role === "admin"} signOut={signOutAction} />;
}

export default function AdminLayout({ children }: LayoutProps<"/">) {
  const nav = [
    { href: "/meetings", label: "Meetings" },
    { href: "/groups", label: "Groups" },
    { href: "/locations", label: "Locations" },
    {
      href: "/requests",
      label: "Requests",
      badge: (
        <Suspense>
          <PendingCount />
        </Suspense>
      ),
    },
    { href: "/history", label: "History" },
    { href: pdfUrl(), label: "PDF", external: true },
  ];
  return (
    <>
      <AdminHeader
        nav={nav}
        account={
          <Suspense>
            <UserMenu />
          </Suspense>
        }
      />
      <main className="mx-auto w-full max-w-6xl flex-1 px-4 py-6">{children}</main>
    </>
  );
}
