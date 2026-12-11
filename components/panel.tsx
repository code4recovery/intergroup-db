import type { ReactNode } from "react";

/**
 * A card with a heading in a strip across its top and, optionally, a footer strip along its bottom,
 * each ruled off edge to edge from the content. `actions` (say, a button) sit at the heading's right;
 * `bodyClassName` replaces the body's padding, e.g. "" for a table that runs edge to edge. `count`,
 * if given, follows the title in gray: "Meetings (12)". `compact` is for side panels: a smaller heading
 * in a slimmer strip.
 */
export function Panel({
  title,
  count,
  children,
  footer,
  actions,
  id,
  className = "",
  bodyClassName = "p-5",
  compact = false,
}: {
  title: ReactNode;
  count?: number;
  children: ReactNode;
  footer?: ReactNode;
  actions?: ReactNode;
  id?: string;
  className?: string;
  bodyClassName?: string;
  compact?: boolean;
}) {
  return (
    <section id={id} className={`card p-0 ${className}`}>
      <div className={`flex items-center justify-between gap-3 border-b border-stone-200 px-5 ${compact ? "py-3" : "py-4"}`}>
        <h2 className={`${compact ? "text-base" : "text-lg"} font-bold`}>
          {title}
          {count !== undefined && <span className="font-normal text-stone-500"> ({count})</span>}
        </h2>
        {/* Negative margin so a button doesn't make the strip taller than a plain heading. */}
        {actions && <div className="-my-1.5 flex gap-2">{actions}</div>}
      </div>
      <div className={bodyClassName}>{children}</div>
      {footer && <div className="border-t border-stone-200 px-5 py-3 text-xs text-stone-500">{footer}</div>}
    </section>
  );
}
