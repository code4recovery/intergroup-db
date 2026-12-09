"use client";

import { useEffect, useId, useRef, useState } from "react";
import { searchAreaGroupsAction } from "@/app/(admin)/groups/actions";
import type { AreaSuggestion } from "@/lib/area";
import { SERVICE_NUMBER_DIGITS } from "@/lib/normalize";

const isDigits = (value: string) => /^\d+$/.test(value);
const pad = (value: string) => (isDigits(value) ? value.padStart(SERVICE_NUMBER_DIGITS, "0") : value);
const place = (group: AreaSuggestion) => [group.city, group.serviceNumber].filter(Boolean).join(" · ");

/**
 * The GSO / Area service number. Type a number, or search the Area's groups by name or city and
 * pick one to fill in its number. Digits are zero-padded to nine when you leave the field.
 */
export function ServiceNumberField({
  defaultValue,
  defaultMatch,
  error,
}: {
  defaultValue: string;
  defaultMatch: AreaSuggestion | null;
  error?: string;
}) {
  const id = "areaId";
  const listId = useId();
  const [value, setValue] = useState(defaultValue);
  const [match, setMatch] = useState(defaultMatch);
  const [results, setResults] = useState<AreaSuggestion[]>([]);
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(-1);
  const latest = useRef("");

  // Search as you type (after a short pause), dropping answers to older queries.
  useEffect(() => {
    const query = value.trim();
    latest.current = query;
    if (query.length < 2 || query === match?.serviceNumber) return;
    const timer = setTimeout(async () => {
      const found = await searchAreaGroupsAction(query);
      if (latest.current !== query) return;
      setResults(found);
      setActive(-1);
      setOpen(found.length > 0);
      // A complete number that matches a group links it without picking it from the list.
      const exact = found.find((group) => group.serviceNumber === pad(query));
      if (exact) setMatch(exact);
    }, 200);
    return () => clearTimeout(timer);
  }, [value, match]);

  const pick = (group: AreaSuggestion) => {
    setValue(group.serviceNumber);
    setMatch(group);
    setOpen(false);
  };

  const linked = match && match.serviceNumber === pad(value.trim()) ? match : null;
  const fullNumber = isDigits(value.trim()) && value.trim().length === SERVICE_NUMBER_DIGITS;

  return (
    <div>
      <label className="label" htmlFor={id}>
        GSO / Area service number
      </label>
      <div className="relative">
        <input
          id={id}
          name="areaId"
          className="input"
          value={value}
          autoComplete="off"
          role="combobox"
          aria-autocomplete="list"
          aria-expanded={open}
          aria-controls={listId}
          aria-activedescendant={open && active >= 0 ? `${listId}-${active}` : undefined}
          aria-describedby={`${id}-note`}
          onChange={(e) => {
            setValue(e.currentTarget.value);
            if (e.currentTarget.value.trim().length < 2) setOpen(false);
          }}
          onFocus={() => results.length > 0 && value.trim() !== linked?.serviceNumber && setOpen(true)}
          onBlur={() => {
            setOpen(false);
            setValue((v) => pad(v.trim()));
          }}
          onKeyDown={(e) => {
            if (!open) {
              if (e.key === "ArrowDown" && results.length) setOpen(true);
              return;
            }
            if (e.key === "ArrowDown" || e.key === "ArrowUp") {
              e.preventDefault();
              const step = e.key === "ArrowDown" ? 1 : -1;
              setActive((i) => (i + step + results.length) % results.length);
            } else if (e.key === "Enter" && active >= 0) {
              e.preventDefault();
              pick(results[active]);
            } else if (e.key === "Escape") {
              e.preventDefault();
              setOpen(false);
            }
          }}
        />
        {open && (
          <ul
            id={listId}
            role="listbox"
            aria-label="Area groups"
            className="absolute z-20 mt-1 max-h-72 w-full overflow-auto rounded-md border border-stone-200 bg-surface py-1 shadow-lg"
          >
            {results.map((group, i) => (
              <li
                key={group.serviceNumber}
                id={`${listId}-${i}`}
                role="option"
                aria-selected={i === active}
                className={`cursor-pointer px-2.5 py-1.5 ${i === active ? "bg-stone-100" : ""}`}
                // mousedown, not click, so the input's blur doesn't close the list first.
                onMouseDown={(e) => {
                  e.preventDefault();
                  pick(group);
                }}
                onMouseMove={() => setActive(i)}
              >
                <div className="font-medium">{group.name}</div>
                <div className="text-sm text-stone-600 tabular-nums">{place(group)}</div>
              </li>
            ))}
          </ul>
        )}
      </div>
      {error ? (
        <p className="error" id={`${id}-note`}>
          {error}
        </p>
      ) : (
        <p className="hint" id={`${id}-note`}>
          {linked ? (
            <>
              <span className="font-medium text-stone-900">{linked.name}</span>
              {linked.city && <>, {linked.city}</>}
            </>
          ) : fullNumber ? (
            "Not found among the Area's active groups in districts 04, 40 and 17."
          ) : (
            "Search by group name or city, or type the number. Links this group to its Area Database record."
          )}
        </p>
      )}
    </div>
  );
}
