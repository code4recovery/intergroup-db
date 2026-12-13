"use client";

import { useEffect, useRef, useState } from "react";
import { useFormStatus } from "react-dom";

const icons = {
  /** A box with a lid. */
  archive: (
    <svg aria-hidden="true" viewBox="0 0 24 24" className="size-4" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round">
      <rect x="3" y="4" width="18" height="4" rx="1" />
      <path d="M5 8v11a1 1 0 0 0 1 1h12a1 1 0 0 0 1-1V8" />
      <path d="M10 12h4" />
    </svg>
  ),
  /** A trash can. */
  delete: (
    <svg aria-hidden="true" viewBox="0 0 24 24" className="size-4" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round">
      <path d="M4 7h16" />
      <path d="M9 7V4h6v3" />
      <path d="M6 7l1 13h10l1-13" />
    </svg>
  ),
};

/**
 * Archive (or delete) button for a form: the first click asks "Are you sure?" (in red), the second submits.
 * Clicking anywhere else, moving focus away, or pressing Escape cancels. Pass `formAction` when the
 * form's own action is something else (such as Save).
 */
export function ArchiveButton({
  label = "Archive meeting",
  pendingLabel = "Archiving…",
  icon = "archive",
  formAction,
}: {
  label?: string;
  pendingLabel?: string;
  icon?: keyof typeof icons;
  formAction?: (formData: FormData) => void | Promise<void>;
}) {
  const [confirming, setConfirming] = useState(false);
  const { pending: formPending } = useFormStatus();
  // With its own formAction the form has another submit button, so a pending form may not be ours.
  const pending = formPending && !formAction;
  const button = useRef<HTMLButtonElement>(null);

  // Safari doesn't focus a clicked button, so blur alone can't tell us about clicks elsewhere.
  useEffect(() => {
    if (!confirming) return;
    const cancel = (e: PointerEvent) => !button.current?.contains(e.target as Node) && setConfirming(false);
    document.addEventListener("pointerdown", cancel);
    return () => document.removeEventListener("pointerdown", cancel);
  }, [confirming]);

  return (
    <button
      ref={button}
      className={confirming ? "btn border-danger bg-danger text-white hover:border-danger-hover hover:bg-danger-hover dark:hover:bg-danger-hover" : "btn"}
      disabled={formPending}
      formAction={formAction}
      onClick={(e) => {
        if (!confirming) {
          e.preventDefault();
          setConfirming(true);
        }
      }}
      onBlur={() => setConfirming(false)}
      onKeyDown={(e) => e.key === "Escape" && setConfirming(false)}
    >
      {icons[icon]}
      {pending ? pendingLabel : confirming ? "Are you sure?" : label}
    </button>
  );
}
