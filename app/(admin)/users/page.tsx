import type { Metadata } from "next";
import { not, like } from "drizzle-orm";
import { requireAdmin } from "@/lib/auth";
import { db, schema } from "@/lib/db";
import { formatDateTime } from "@/lib/format";
import { addUserAction, removeUserAction, setRoleAction } from "./actions";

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
  const users = db.select().from(schema.users).where(not(like(schema.users.email, "removed-%"))).orderBy(schema.users.email).all();

  return (
    <div className="max-w-3xl space-y-4">
      <h1>Users</h1>
      <p className="text-sm text-stone-600">People who can sign in. They get a sign-in link by email; there are no passwords.</p>
      {typeof error === "string" && ERRORS[error] && <p className="rounded-md bg-red-50 p-2 text-sm text-red-800">{ERRORS[error]}</p>}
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
            {users.map((u) => (
              <tr key={u.id}>
                <td>{u.email}</td>
                <td>{u.name}</td>
                <td>{u.role}</td>
                <td className="text-stone-600">{formatDateTime(u.lastLoginAt) || "never"}</td>
                <td className="whitespace-nowrap text-right">
                  {u.id !== me.id && (
                    <div className="flex justify-end gap-2">
                      <form action={setRoleAction.bind(null, u.id, u.role === "admin" ? "editor" : "admin")}>
                        <button className="btn">{u.role === "admin" ? "Make editor" : "Make admin"}</button>
                      </form>
                      <form action={removeUserAction.bind(null, u.id)}>
                        <button className="btn btn-danger">Remove</button>
                      </form>
                    </div>
                  )}
                </td>
              </tr>
            ))}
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
            <option value="admin">Admin</option>
          </select>
        </div>
        <button className="btn btn-primary">Add user</button>
      </form>
    </div>
  );
}
