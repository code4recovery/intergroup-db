export const DAYS = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];

export function dayName(day: number | null | undefined) {
  return day == null ? "By appointment" : DAYS[day];
}

/** "19:30" -> "7:30 PM" */
export function formatTime(time: string | null | undefined) {
  if (!time) return "";
  const [h, m] = time.split(":").map(Number);
  const suffix = h >= 12 ? "PM" : "AM";
  const hour = h % 12 === 0 ? 12 : h % 12;
  return `${hour}:${String(m).padStart(2, "0")} ${suffix}`;
}

export function formatDateTime(value: string | null | undefined) {
  if (!value) return "";
  const d = new Date(value.replace(" ", "T") + (value.endsWith("Z") ? "" : "Z"));
  return d.toLocaleString("en-US", { timeZone: "America/Los_Angeles", dateStyle: "medium", timeStyle: "short" });
}

export function nowSql() {
  return new Date().toISOString().replace("T", " ").slice(0, 19);
}

/** A full URL in this app, from APP_URL (http://localhost:3000 when it isn't set). */
export function appUrl(path = "") {
  return `${(process.env.APP_URL ?? "http://localhost:3000").replace(/\/$/, "")}${path}`;
}

/** The public New / Updated Meeting Form, filled in with this meeting. */
export function feedbackUrl(slug: string) {
  return appUrl(`/submit?slug=${encodeURIComponent(slug)}`);
}

/** The meeting's page in the TSML UI demo (/demo), which links meetings as #/slug. */
export function demoMeetingUrl(slug: string) {
  return `/demo#/${encodeURIComponent(slug)}`;
}
