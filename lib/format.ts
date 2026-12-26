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

/** The intergroup's time zone: times are stored in UTC and shown (and published) in this zone. */
export const TIME_ZONE = process.env.TIMEZONE ?? "America/Los_Angeles";

/** Milliseconds since 1970 for a stored "YYYY-MM-DD HH:MM:SS" time, which is UTC. */
const utcMs = (value: string) => Date.parse(value.replace(" ", "T") + (value.endsWith("Z") ? "" : "Z"));

/** The wall-clock time in `timeZone` at `ms`, as "YYYY-MM-DD HH:MM:SS". */
function wallClock(ms: number, timeZone: string) {
  const parts = Object.fromEntries(
    new Intl.DateTimeFormat("en-CA", {
      timeZone,
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
      hour: "2-digit",
      minute: "2-digit",
      second: "2-digit",
      hourCycle: "h23",
    })
      .formatToParts(new Date(ms))
      .map((p) => [p.type, p.value]),
  );
  return `${parts.year}-${parts.month}-${parts.day} ${parts.hour}:${parts.minute}:${parts.second}`;
}

/** A stored UTC time in local time: "2021-12-17 08:00:00" → "2021-12-17 00:00:00" in California. */
export function utcToLocal(value: string, timeZone = TIME_ZONE) {
  return wallClock(utcMs(value), timeZone);
}

/** A local time in UTC, for storing: "2021-12-17 00:00:00" in California → "2021-12-17 08:00:00". */
export function localToUtc(value: string, timeZone = TIME_ZONE) {
  const asUtc = utcMs(value);
  // How far the zone is from UTC around then (it changes with daylight saving time).
  const offset = utcMs(wallClock(asUtc, timeZone)) - asUtc;
  return new Date(asUtc - offset).toISOString().replace("T", " ").slice(0, 19);
}

export function formatDateTime(value: string | null | undefined) {
  if (!value) return "";
  return new Date(utcMs(value)).toLocaleString("en-US", { timeZone: TIME_ZONE, dateStyle: "medium", timeStyle: "short" });
}

export function nowSql() {
  return new Date().toISOString().replace("T", " ").slice(0, 19);
}

/** Today's date in the intergroup's time zone, as "YYYY-MM-DD". */
export function today() {
  return utcToLocal(nowSql()).slice(0, 10);
}

/** A calendar date: "2026-12-05" → "Dec 5, 2026". */
export function formatDate(value: string) {
  return new Date(`${value}T00:00:00Z`).toLocaleDateString("en-US", { timeZone: "UTC", dateStyle: "medium" });
}

/** A group or location is archived when it has meetings and none of them is still active. */
export function isArchived(meetings: number, activeMeetings: number) {
  return meetings > 0 && activeMeetings === 0;
}

/** A full URL in this app, from APP_URL (http://localhost:3000 when it isn't set). */
export function appUrl(path = "") {
  return `${(process.env.APP_URL ?? "http://localhost:3000").replace(/\/$/, "")}${path}`;
}

/** The public New / Updated Meeting Form, filled in with this meeting. */
export function feedbackUrl(slug: string) {
  return appUrl(`/submit?slug=${encodeURIComponent(slug)}`);
}

/** The live feed as a printable PDF meeting list, from Code for Recovery's PDF service. */
export function pdfUrl() {
  return `https://pdf.code4recovery.org/?json=${encodeURIComponent(appUrl("/meetings.json"))}&width=5.5&height=8.5&numbering=12`;
}

/** The meeting's page in the TSML UI demo (/demo), which links meetings as #/slug. */
export function demoMeetingUrl(slug: string) {
  return `/demo#/${encodeURIComponent(slug)}`;
}
