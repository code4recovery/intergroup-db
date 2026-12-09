/** A search field (name "q") with a magnifying-glass icon. Put it in an AutoSubmitForm: Enter searches. */
export function SearchInput({ defaultValue, placeholder, id = "q", label }: { defaultValue: string; placeholder: string; id?: string; label?: string }) {
  return (
    <div className="relative">
      <svg
        aria-hidden="true"
        viewBox="0 0 20 20"
        fill="none"
        stroke="currentColor"
        strokeWidth={1.75}
        strokeLinecap="round"
        className="pointer-events-none absolute top-1/2 left-2.5 size-4.5 -translate-y-1/2 text-stone-400"
      >
        <circle cx="8.5" cy="8.5" r="5.5" />
        <path d="m13 13 4 4" />
      </svg>
      <input
        id={id}
        name="q"
        type="search"
        defaultValue={defaultValue}
        className="input pl-9"
        placeholder={placeholder}
        aria-label={label}
      />
    </div>
  );
}
