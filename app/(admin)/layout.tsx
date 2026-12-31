import { Suspense } from "react";
import { eq, sql } from "drizzle-orm";
import { getUser } from "@/lib/auth";
import { canEdit } from "@/lib/roles";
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
  if (!n) return null;
  return (
    <span className="rounded-full bg-primary-soft px-1.5 text-xs font-semibold text-on-primary-soft">
      {n}
      <span className="sr-only"> pending</span>
    </span>
  );
}

async function UserMenu() {
  const user = await getUser();
  if (!user) return null;
  return <AccountMenu label={user.name ?? user.email} isAdmin={user.role === "admin"} signOut={signOutAction} />;
}

/** The header, with the pages this person can use: outreach members only have Groups. */
async function Header() {
  const user = await getUser();
  const editorNav = [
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
  ];
  const nav = user && canEdit(user) ? editorNav : [{ href: "/groups", label: "Groups" }];
  return (
    <AdminHeader
      nav={[...nav, { href: pdfUrl(), label: "PDF", external: true }]}
      account={
        <Suspense>
          <UserMenu />
        </Suspense>
      }
    />
  );
}

export default function AdminLayout({ children }: LayoutProps<"/">) {
  return (
    <>
      <Suspense fallback={<AdminHeader nav={[]} account={null} />}>
        <Header />
      </Suspense>
      <main className="mx-auto w-full max-w-6xl flex-1 px-4 py-6">{children}</main>
    </>
  );
}
