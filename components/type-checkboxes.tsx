"use client";

import { useState } from "react";
import { MAX_TYPES, MEETING_TYPES, TYPE_SECTIONS, exclusivePartner, typeLimit } from "@/lib/meeting-types";

/**
 * Meeting type checkboxes, grouped by section and sorted by name. Each section shows only the
 * types some meeting uses (plus any checked here). With `showAllToggle`, "Show all" reveals the
 * rest ("Show in-use" collapses it again); hidden boxes stay in the form, so nothing checked is lost.
 *
 * Open/Closed and Men/Women are exclusive (checking one unchecks the other), and a meeting can
 * have at most MAX_TYPES types, or as many as it started with if that's more.
 */
export function TypeCheckboxes({
  defaultChecked,
  inUse,
  omitSections = [],
  showAllToggle = true,
  error,
}: {
  defaultChecked: string[];
  inUse: string[];
  /** Section labels to leave out, e.g. "Status" on the public form. */
  omitSections?: string[];
  showAllToggle?: boolean;
  error?: string;
}) {
  const used = new Set(inUse);
  const [checked, setChecked] = useState(() => new Set(defaultChecked));
  const [expanded, setExpanded] = useState<Set<string>>(() => new Set());
  const [limit] = useState(() => typeLimit(defaultChecked));
  const atLimit = checked.size >= limit;

  const toggleChecked = (code: string, on: boolean) =>
    setChecked((prev) => {
      const next = new Set(prev);
      if (on) {
        const partner = exclusivePartner(code);
        if (partner) next.delete(partner);
        if (next.size >= limit) return prev;
        next.add(code);
      } else {
        next.delete(code);
      }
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
        const isExpanded = showAllToggle && expanded.has(section.label);
        const visible = codes.filter((c) => isExpanded || used.has(c) || checked.has(c));
        if (!visible.length && !showAllToggle) return null;
        const hiddenCount = codes.length - visible.length;
        return (
          <fieldset key={section.label}>
            <legend className="mb-1 flex items-baseline gap-2">
              <span className="text-xs font-semibold uppercase tracking-wide text-stone-500">{section.label}</span>
              {showAllToggle && (hiddenCount > 0 || isExpanded) && (
                <button type="button" className="link cursor-pointer text-xs" onClick={() => toggleExpanded(section.label)}>
                  {isExpanded ? "Show in-use" : "Show all"}
                </button>
              )}
            </legend>
            <div className="grid grid-cols-2 gap-x-4 gap-y-1 sm:grid-cols-3">
              {codes.map((code) => {
                const isChecked = checked.has(code);
                const partner = exclusivePartner(code);
                // At the limit, only a box that swaps with its checked partner can still be checked.
                const disabled = !isChecked && atLimit && !(partner && checked.has(partner));
                return (
                  <label
                    key={code}
                    className={`flex items-center gap-2 text-sm ${visible.includes(code) ? "" : "hidden"} ${disabled ? "text-stone-400" : ""}`}
                  >
                    <input
                      type="checkbox"
                      name="types"
                      value={code}
                      checked={isChecked}
                      disabled={disabled}
                      onChange={(e) => toggleChecked(code, e.target.checked)}
                    />
                    {MEETING_TYPES[code]}
                  </label>
                );
              })}
            </div>
          </fieldset>
        );
      })}
      {error ? (
        <p className="error">{error}</p>
      ) : (
        <p className="text-sm text-stone-500">
          {atLimit
            ? `That’s the most types a meeting can have${limit > MAX_TYPES ? "" : ` (${MAX_TYPES})`}. Uncheck one to choose another.`
            : `Choose up to ${limit} types.`}
        </p>
      )}
    </div>
  );
}
