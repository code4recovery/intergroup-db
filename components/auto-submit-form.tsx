"use client";

import Form from "next/form";
import { useRouter } from "next/navigation";
import type { ComponentProps } from "react";

/**
 * A GET filter form that applies itself when a dropdown or checkbox changes; Enter in a text field
 * submits as usual. Empty fields are left out of the URL (`?day=3`, not `?q=&day=3&region=`).
 */
export function AutoSubmitForm({ action, ...props }: Omit<ComponentProps<typeof Form>, "action"> & { action: string }) {
  const router = useRouter();
  return (
    <Form
      {...props}
      action={action}
      onChange={(e) => {
        const target = e.target as HTMLElement;
        if (target instanceof HTMLSelectElement || (target instanceof HTMLInputElement && target.type === "checkbox")) {
          e.currentTarget.requestSubmit();
        }
      }}
      onSubmit={(e) => {
        // Navigate ourselves (next/form steps aside when the default is prevented) to drop empty fields.
        e.preventDefault();
        const query = new URLSearchParams();
        for (const [key, value] of new FormData(e.currentTarget)) {
          if (typeof value === "string" && value.trim() !== "") query.append(key, value.trim());
        }
        const qs = query.toString();
        router.push(qs ? `${action}?${qs}` : action);
      }}
    />
  );
}
