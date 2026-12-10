"use client";

/** A user's role as a dropdown that saves as soon as it changes. Disabled for the signed-in admin's own row. */
export function RoleSelect({
  action,
  role,
  disabled,
  label,
}: {
  action: (form: FormData) => Promise<void>;
  role: "admin" | "editor";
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
        <option value="admin">Admin</option>
        <option value="editor">Editor</option>
      </select>
    </form>
  );
}
