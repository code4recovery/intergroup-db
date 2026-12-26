/** What each role can do. Safe to import from client components. */
export const ROLES = ["admin", "editor", "outreach"] as const;
export type Role = (typeof ROLES)[number];

export const ROLE_LABELS: Record<Role, string> = { admin: "Admin", editor: "Editor", outreach: "Outreach" };

export const isRole = (value: unknown): value is Role => ROLES.includes(value as Role);

/** Admins and editors change meetings, groups, locations and contacts, and review requests. Outreach can't. */
export const canEdit = (user: { role: Role }) => user.role === "admin" || user.role === "editor";

/** Outreach members change or remove only the visits they logged; admins and editors, anyone's. */
export const canChangeVisit = (user: { id: number; role: Role }, visit: { userId: number }) => canEdit(user) || visit.userId === user.id;
