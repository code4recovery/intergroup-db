"use client";

import { useId, useMemo, useState } from "react";
import { matchesSearch, searchWords } from "@/lib/search";

const MAX_RESULTS = 8;

/**
 * The meeting's group: type to search the saved groups (any word of the name, so "satu" finds
 * "Saturday Nite Live") and pick one, or type a new group's name.
 */
export function GroupNameField({
  groups,
  defaultValue,
  required = false,
  error,
}: {
  groups: string[];
  defaultValue: string;
  required?: boolean;
  error?: string;
}) {
  const id = "groupName";
  const listId = useId();
  const [value, setValue] = useState(defaultValue);
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(-1);

  const indexed = useMemo(() => groups.map((name) => ({ name, words: searchWords(name) })), [groups]);
  const query = value.trim();
  const results = query
    ? indexed
        .filter((g) => matchesSearch(g.words, query) && g.name !== query)
        .slice(0, MAX_RESULTS)
        .map((g) => g.name)
    : [];
  const showing = open && results.length > 0;

  const pick = (name: string) => {
    setValue(name);
    setOpen(false);
  };

  return (
    <div>
      <label className="label" htmlFor={id}>
        Group
      </label>
      <div className="relative">
        <input
          id={id}
          name="groupName"
          className="input"
          value={value}
          autoComplete="off"
          required={required}
          aria-invalid={error ? true : undefined}
          role="combobox"
          aria-autocomplete="list"
          aria-expanded={showing}
          aria-controls={listId}
          aria-activedescendant={showing && active >= 0 ? `${listId}-${active}` : undefined}
          aria-describedby={`${id}-note`}
          onChange={(e) => {
            setValue(e.currentTarget.value);
            setActive(-1);
            setOpen(true);
          }}
          onFocus={() => setOpen(true)}
          onBlur={() => setOpen(false)}
          onKeyDown={(e) => {
            if (!showing) {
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
        {showing && (
          <ul
            id={listId}
            role="listbox"
            aria-label="Groups"
            className="absolute z-20 mt-1 max-h-72 w-full overflow-auto rounded-md border border-stone-200 bg-surface py-1 shadow-lg"
          >
            {results.map((name, i) => (
              <li
                key={name}
                id={`${listId}-${i}`}
                role="option"
                aria-selected={i === active}
                className={`cursor-pointer px-2.5 py-1.5 ${i === active ? "bg-stone-100" : ""}`}
                // mousedown, not click, so the input's blur doesn't close the list first.
                onMouseDown={(e) => {
                  e.preventDefault();
                  pick(name);
                }}
                onMouseMove={() => setActive(i)}
              >
                {name}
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
          Pick an existing group or type a new name.
        </p>
      )}
    </div>
  );
}
