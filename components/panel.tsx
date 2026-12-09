import type { ReactNode } from "react";

/**
 * A card with a heading in a strip across its top and, optionally, a footer strip along its bottom,
 * each ruled off edge to edge from the content.
 */
export function Panel({
  title,
  children,
  footer,
  className = "",
}: {
  title: ReactNode;
  children: ReactNode;
  footer?: ReactNode;
  className?: string;
}) {
  return (
    <section className={`card p-0 ${className}`}>
      <h2 className="border-b border-stone-200 px-5 py-3 text-base font-bold">{title}</h2>
      <div className="p-5">{children}</div>
      {footer && <div className="border-t border-stone-200 px-5 py-3 text-xs text-stone-500">{footer}</div>}
    </section>
  );
}
