"use client";

import { ROLES, ROLE_LABELS, type Role } from "@/lib/roles";

/** A user's role as a dropdown that saves as soon as it changes. Disabled for the signed-in admin's own row. */
export function RoleSelect({
  action,
  role,
  disabled,
  label,
}: {
  action: (form: FormData) => Promise<void>;
  role: Role;
  disabled?: boolean;
  label: string;
}) {
  return (
    <form action={action}>
      <select
        name="role"
        defaultValue={role}
        disabled={disabled}
        aria-label={label}
        title={disabled ? "You can't change your own role" : undefined}
        onChange={(e) => e.currentTarget.form?.requestSubmit()}
        className="input w-auto py-1 disabled:cursor-not-allowed disabled:opacity-60"
      >
        {ROLES.map((r) => (
          <option key={r} value={r}>
            {ROLE_LABELS[r]}
          </option>
        ))}
      </select>
    </form>
  );
}
