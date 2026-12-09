"use client";

export type Attendance = "in_person" | "hybrid" | "online";

/**
 * "In person" and "Online" checkboxes; both checked is a hybrid meeting. The form sends the
 * combination as one `attendance` value. A meeting is always at least one of them, so unchecking
 * the only checked box switches to the other.
 */
export function AttendanceCheckboxes({ value, onChange }: { value: Attendance; onChange: (value: Attendance) => void }) {
  const inPerson = value !== "online";
  const online = value !== "in_person";
  const set = (nextInPerson: boolean, nextOnline: boolean) =>
    onChange(nextInPerson && nextOnline ? "hybrid" : nextOnline ? "online" : "in_person");
  return (
    <div className="flex flex-wrap gap-4">
      <input type="hidden" name="attendance" value={value} />
      <label className="flex items-center gap-2 text-sm">
        <input type="checkbox" checked={inPerson} onChange={(e) => set(e.target.checked, e.target.checked ? online : true)} />
        In person
      </label>
      <label className="flex items-center gap-2 text-sm">
        <input type="checkbox" checked={online} onChange={(e) => set(e.target.checked ? inPerson : true, e.target.checked)} />
        Online
      </label>
    </div>
  );
}
