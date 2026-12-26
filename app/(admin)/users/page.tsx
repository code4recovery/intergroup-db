import type { Metadata } from "next";
import { sql } from "drizzle-orm";
import { requireAdmin } from "@/lib/auth";
import { db, schema } from "@/lib/db";
import { formatDateTime } from "@/lib/format";
import { ROLE_LABELS } from "@/lib/roles";
import { RoleSelect } from "@/components/role-select";
import { ArchiveButton } from "@/components/archive-button";
import { addUserAction, deleteUserAction, restoreUserAction, setRoleAction } from "./actions";

// Admin pages read the session and live data on every request.
export const instant = false;

export const metadata: Metadata = { title: "Users" };

const ERRORS: Record<string, string> = {
  email: "Enter a valid email address.",
  exists: "That person already has an account.",
  self: "You can't change your own account here.",
};

export default async function UsersPage({ searchParams }: PageProps<"/users">) {
  const me = await requireAdmin();
  const { error } = await searchParams;
  // Deleted users last, struck through, so they can be restored.
  const users = db.select().from(schema.users).orderBy(sql`${schema.users.deletedAt} is not null`, schema.users.email).all();

  return (
    <div className="space-y-4">
      <h1>Users</h1>
      <p className="text-sm text-stone-600">People who can sign in. They get a sign-in link by email; there are no passwords.</p>
      <p className="text-sm text-stone-600">
        Admins manage users and edit everything. Editors edit everything but users. Outreach members see groups, log visits and add contacts.
      </p>
      {typeof error === "string" && ERRORS[error] && <p className="alert alert-error">{ERRORS[error]}</p>}
      <div className="card overflow-x-auto p-0">
        <table className="table">
          <thead>
            <tr>
              <th>Email</th>
              <th>Name</th>
              <th>Role</th>
              <th>Last sign-in</th>
              <th />
            </tr>
          </thead>
          <tbody>
            {users.map((u) =>
              u.deletedAt ? (
                <tr key={u.id} className="text-stone-500">
                  {/* Users deleted before soft delete may still carry a removed-<id>- prefix (when their email was reused). */}
                  <td className="line-through">{u.email.replace(/^removed-\d+-/, "")}</td>
                  <td className="line-through">{u.name}</td>
                  <td className="line-through">{ROLE_LABELS[u.role]}</td>
                  <td>Deleted {formatDateTime(u.deletedAt)}</td>
                  <td className="whitespace-nowrap text-right">
                    <form action={restoreUserAction.bind(null, u.id)}>
                      <button className="btn">Restore</button>
                    </form>
                  </td>
                </tr>
              ) : (
                <tr key={u.id}>
                  <td>{u.email}</td>
                  <td>{u.name}</td>
                  <td>
                    <RoleSelect
                      key={u.role}
                      action={setRoleAction.bind(null, u.id)}
                      role={u.role}
                      disabled={u.id === me.id}
                      label={`Role for ${u.email}`}
                    />
                  </td>
                  <td className="text-stone-600">{formatDateTime(u.lastLoginAt) || "never"}</td>
                  <td className="whitespace-nowrap text-right">
                    {u.id !== me.id && (
                      <form action={deleteUserAction.bind(null, u.id)}>
                        <ArchiveButton label="Delete" pendingLabel="Deleting…" icon="delete" />
                      </form>
                    )}
                  </td>
                </tr>
              ),
            )}
          </tbody>
        </table>
      </div>
      <form action={addUserAction} className="card flex flex-wrap items-end gap-3">
        <div className="flex-1">
          <label className="label" htmlFor="email">Email</label>
          <input id="email" name="email" type="email" className="input" required />
        </div>
        <div className="flex-1">
          <label className="label" htmlFor="name">Name</label>
          <input id="name" name="name" className="input" />
        </div>
        <div>
          <label className="label" htmlFor="role">Role</label>
          <select id="role" name="role" className="input">
            <option value="editor">Editor</option>
            <option value="outreach">Outreach</option>
            <option value="admin">Admin</option>
          </select>
        </div>
        <button className="btn btn-primary">Add user</button>
      </form>
    </div>
  );
}
