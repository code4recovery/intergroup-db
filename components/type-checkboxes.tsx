"use client";

import { useState } from "react";
import { MEETING_TYPES, TYPE_SECTIONS } from "@/lib/meeting-types";

/**
 * Meeting type checkboxes, grouped by section and sorted by name. Each section shows only the
 * types some meeting uses (plus any checked here) until "Show all" is clicked ("Show in-use" collapses it again). Hidden boxes stay
 * in the form, so nothing checked is lost when a section is collapsed.
 */
export function TypeCheckboxes({
  defaultChecked,
  inUse,
  omitSections = [],
  error,
}: {
  defaultChecked: string[];
  inUse: string[];
  /** Section labels to leave out, e.g. "Status" on the public form. */
  omitSections?: string[];
  error?: string;
}) {
  const used = new Set(inUse);
  const [checked, setChecked] = useState(() => new Set(defaultChecked));
  const [expanded, setExpanded] = useState<Set<string>>(() => new Set());

  const toggleChecked = (code: string, on: boolean) =>
    setChecked((prev) => {
      const next = new Set(prev);
      if (on) next.add(code);
      else next.delete(code);
      return next;
    });

  const toggleExpanded = (label: string) =>
    setExpanded((prev) => {
      const next = new Set(prev);
      if (next.has(label)) next.delete(label);
      else next.add(label);
      return next;
    });

  return (
    <div className="space-y-6">
      {TYPE_SECTIONS.filter((s) => !omitSections.includes(s.label)).map((section) => {
        const codes = [...section.codes].sort((a, b) => MEETING_TYPES[a].localeCompare(MEETING_TYPES[b]));
        const isExpanded = expanded.has(section.label);
        const hiddenCount = codes.filter((c) => !used.has(c) && !checked.has(c)).length;
        return (
          <fieldset key={section.label}>
            <legend className="mb-1 flex items-baseline gap-2">
              <span className="text-xs font-semibold uppercase tracking-wide text-stone-500">{section.label}</span>
              {(hiddenCount > 0 || isExpanded) && (
                <button type="button" className="link cursor-pointer text-xs" onClick={() => toggleExpanded(section.label)}>
                  {isExpanded ? "Show in-use" : "Show all"}
                </button>
              )}
            </legend>
            <div className="grid grid-cols-2 gap-x-4 gap-y-1 sm:grid-cols-3">
              {codes.map((code) => (
                <label
                  key={code}
                  className={`flex items-center gap-2 text-sm ${isExpanded || used.has(code) || checked.has(code) ? "" : "hidden"}`}
                >
                  <input
                    type="checkbox"
                    name="types"
                    value={code}
                    defaultChecked={checked.has(code)}
                    onChange={(e) => toggleChecked(code, e.target.checked)}
                  />
                  {MEETING_TYPES[code]}
                </label>
              ))}
            </div>
          </fieldset>
        );
      })}
      {error && <p className="error">{error}</p>}
    </div>
  );
}
